import { Prisma } from "@prisma/client";
import prisma from "../../../config/db.config.js";
import { createAuditLog } from "../../../utils/auditLog.js";
import applyWalletEntries from "./walletCredit.service.js";

const fulfillSuccessfulPayment = async (paymentIntent) => {
  // 1. Verify successful payment and metadata.
  if (paymentIntent?.status !== "succeeded") {
    throw new Error("Payment has not succeeded");
  }

  const { transactionId, userId } = paymentIntent.metadata ?? {};

  if (!transactionId || !userId) {
    throw new Error("Invalid payment metadata");
  }

  // 2. Retrieve the Inkverse transaction and its orders.
  const payment = await prisma.transaction.findUnique({
    where: { transactionId },
    include: {
      checkoutOrders: {
        include: {
          orderBook: true,
        },
      },
    },
  });

  if (!payment) {
    throw new Error("Transaction not found");
  }

  // 3. Verify payment ownership and association.
  if (
    payment.userId !== userId ||
    payment.stripePaymentIntentId !== paymentIntent.id ||
    payment.paymentMethod !== "Stripe" ||
    payment.currency?.toLowerCase() !== "inr"
  ) {
    throw new Error("Payment verification failed");
  }

  // 4. Handle an already fulfilled payment.
  if (payment.paymentStatus === "Paid") {
    return {
      alreadyProcessed: true,
      transactionId: payment.transactionId,
    };
  }

  if (payment.paymentStatus !== "Pending") {
    throw new Error("Payment is not pending");
  }

  const orders = payment.checkoutOrders;

  if (!orders || orders.length === 0) {
    throw new Error("No purchase orders found");
  }

  // 5. Validate stored order details and calculate expected amount.
  let expectedAmount = new Prisma.Decimal(0);

  for (const order of orders) {
    if (
      order.userId !== userId ||
      order.paymentStatus !== "Pending" ||
      !order.orderBook ||
      !Number.isSafeInteger(order.quantity) ||
      order.quantity <= 0 ||
      order.totalPrice.lessThanOrEqualTo(0)
    ) {
      throw new Error("Invalid purchase order");
    }

    expectedAmount = expectedAmount.plus(order.totalPrice);
  }

  // 6. Verify the actual Stripe payment amount.
  const expectedPaise = expectedAmount.mul(100);

  if (
    !expectedPaise.isInteger() ||
    !Number.isSafeInteger(expectedPaise.toNumber()) ||
    paymentIntent.currency !== "inr" ||
    paymentIntent.amount !== expectedPaise.toNumber() ||
    paymentIntent.amount_received !== expectedPaise.toNumber() ||
    payment.currency?.toLowerCase() !== "inr" ||
    !payment.amount.equals(expectedAmount)
  ) {
    throw new Error("Payment amount validation failed");
  }

  // 7. Perform all fulfilment operations atomically.
  const result = await prisma.$transaction(async (tx) => {
    // Conditional update prevents duplicate fulfilment.
    const updatedPayment = await tx.transaction.updateMany({
      where: {
        id: payment.id,
        paymentStatus: "Pending",
        stripePaymentIntentId: paymentIntent.id,
      },
      data: {
        paymentStatus: "Paid",
        stripeStatus: paymentIntent.status,
      },
    });

    if (updatedPayment.count !== 1) {
      return { alreadyProcessed: true };
    }

    // Mark all associated purchase orders as Paid.
    const updatedOrders = await tx.purchaseOrder.updateMany({
      where: {
        checkoutTransactionId: payment.id,
        userId,
        paymentStatus: "Pending",
      },
      data: {
        paymentStatus: "Paid",
      },
    });

    if (updatedOrders.count !== orders.length) {
      throw new Error("Failed to update all purchase orders");
    }

    // Create purchase-order audit logs.
    for (const order of orders) {
      await createAuditLog(tx, {
        userId,
        action: "ONLINE_ORDER_CREATED",
        entityType: "PurchaseOrder",
        entityId: order.id,
        oldValue: {
          paymentStatus: "Pending",
        },
        newValue: {
          bookId: order.bookId,
          quantity: order.quantity,
          totalPrice: order.totalPrice.toString(),
          paymentStatus: "Paid",
        },
      });
    }

    // Credit author and admin wallets with author earnings and admin commission.
    const commissionSetting = await tx.setting.findUnique({
      where: { key: "commission_rate" },
    });

    const commissionRate = new Prisma.Decimal(
      commissionSetting?.value ?? "0.1",
    );

    if (commissionRate.lessThan(0) || commissionRate.greaterThan(1)) {
      throw new Error("Invalid commission rate");
    }

    const admin = await tx.user.findFirst({
      where: { role: "Admin" },
      select: { id: true },
    });

    if (!admin) {
      throw new Error("Admin account not found");
    }

    const authorEarnings = new Map();
    let totalCommission = new Prisma.Decimal(0);

    for (const order of orders) {
      const authorId = order.orderBook.authorId;

      const commission = order.totalPrice.mul(commissionRate);
      const authorAmount = order.totalPrice.minus(commission);

      totalCommission = totalCommission.plus(commission);

      const existingAmount =
        authorEarnings.get(authorId) ?? new Prisma.Decimal(0);

      authorEarnings.set(authorId, existingAmount.plus(authorAmount));
    }

    const entries = [];

    for (const [authorId, amount] of authorEarnings) {
      entries.push({
        userId: authorId,
        amount,
        type: "CREDIT",
        action: "AUTHOR_WALLET_CREDITED",
      });
    }

    entries.push({
      userId: admin.id,
      amount: totalCommission,
      type: "CREDIT",
      action: "ADMIN_COMMISSION_CREDITED",
    });

    await applyWalletEntries(tx, {
      entries,
      payment,
    });

    // Remove purchased books from the cart.
    await tx.cart.deleteMany({
      where: {
        userId,
        bookId: {
          in: orders.map((order) => order.bookId),
        },
      },
    });

    const outbox = await tx.outboxEvent.create({
      data: {
        eventKey: `order.completed:${payment.transactionId}`,
        event: "order.completed",
        aggregateType: "Transaction",
        aggregateId: payment.transactionId,
        payload: {
          transactionId: payment.transactionId,
          userId,
          purchaseOrderIds: orders.map((order) => order.id),
        },
      },
    });
    return {
      alreadyProcessed: false,
      outboxEventId: outbox.id,
      transactionId: payment.transactionId,
      userId,
      currency: "INR",
      purchaseOrders: orders.map((order) => ({
        ...order,
        paymentStatus: "Paid",
      })),
      totalAmount: expectedAmount.toString(),
      totalCommission: totalCommission.toString(),
      authorEarnings: Object.fromEntries(
        [...authorEarnings].map(([authorId, amount]) => [
          authorId,
          amount.toString(),
        ]),
      ),
    };
  });

  return result;
};

export default fulfillSuccessfulPayment;
