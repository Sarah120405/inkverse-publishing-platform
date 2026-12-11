import { Prisma } from "@prisma/client";
import prisma from "../../../config/db.config.js";
import { createAuditLog } from "../../../utils/auditLog.js";
import response from "../../../utils/response.js";
import { randomUUID } from "crypto";

export default async function createOfflineOrder(book, userId, offlineDetails) {
  try {
    const { vendorId, copies, advanceAmount, shippingAddress } =
      offlineDetails || {};

    if (!shippingAddress) {
      return response(400, false, "Shipping Address is required");
    }

    if (!vendorId || !copies || !advanceAmount || !shippingAddress) {
      return response(400, false, "Missing offline order details", null, null);
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return response(404, false, "User not found", null, null);
    }
    let data = {},
      totalAmount = null;

    const result = await prisma.$transaction(async (tx) => {
      if (user.role !== "Author") {
        throw new Error("UNAUTHORIZED");
      }

      if (book.authorId !== userId) {
        throw new Error("NOT_YOUR_BOOK");
      }
      const vendor = await tx.vendorProfile.findUnique({
        where: { userId: vendorId },
      });
      if (!vendor) {
        throw new Error("VENDOR_NOT_FOUND");
      }
      totalAmount = new Prisma.Decimal(vendor.perPageCost)
        .mul(book.pages)
        .mul(copies);
      data.quantity = new Prisma.Decimal(copies);
      data.totalPrice = totalAmount;
      const advance = new Prisma.Decimal(advanceAmount.toString());
      console.log("Advance Amount:", advance);
      const remainingAmount = totalAmount.minus(advance);
      if (
        advance.lessThan(totalAmount.mul(0.1)) ||
        advance.greaterThan(totalAmount.mul(0.5))
      ) {
        throw new Error("ADVANCE_AMOUNT_INVALID");
      }
      const authorWallet = await tx.wallet.findUnique({
        where: { userId: userId },
      });

      if (!authorWallet || authorWallet.currentBalance.lessThan(totalAmount)) {
        throw new Error("INSUFFICIENT_BALANCE");
      }

      const printingOrder = await tx.printingOrder.create({
        data: {
          authorId: book.authorId,
          vendorId: vendorId,
          bookId: book.id,
          copies: copies,
          pages: book.pages,
          shippingAddress: shippingAddress,
          quotationAmount: totalAmount,
          advanceAmount: advance,
          remainingAmount: remainingAmount,
          printStatus: "Pending",
          deliveryStatus: "Pending",
        },
      });
      if (!printingOrder) {
        throw new Error("Printing Order creation failed");
      }
      await createAuditLog(tx, {
        userId,
        action: "PRINTING_ORDER_CREATED",
        entityType: "PrintingOrder",
        entityId: printingOrder.id,
        oldValue: Prisma.JsonNull,
        newValue: {
          quotationAmount: printingOrder.quotationAmount.toString(),
          advanceAmount: printingOrder.advanceAmount.toString(),
          remainingAmount: printingOrder.remainingAmount.toString(),
          printStatus: printingOrder.printStatus,
          deliveryStatus: printingOrder.deliveryStatus,
        },
      });

      const transaction = await tx.transaction.create({
        data: {
          userId: userId,
          transactionId: `TXN-${randomUUID()}`,
          printingOrderId: printingOrder.id,
          amount: advance,
          paymentMethod: "Wallet Transfer",
          paymentStatus: "Pending",
        },
      });

      return { printingOrder, transaction };
    });

    return response(200, true, "Offline order created successfully", {
      printingOrder: result.printingOrder,
      transaction: result.transaction,
    });
  } catch (error) {
    console.error("Offline order error:", error);

    return response(500, false, "Offline order unsuccessful", null, error);
  }
}
