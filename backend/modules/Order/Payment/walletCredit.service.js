import { Prisma } from "@prisma/client";
import { createAuditLog } from "../../../utils/auditLog.js";

const applyWalletEntries = async (tx, { entries, payment }) => {
  const results = [];

  for (const entry of entries) {
    const { userId, amount, type, action } = entry;

    const value = new Prisma.Decimal(amount);

    if (value.lessThanOrEqualTo(0)) {
      throw new Error("Wallet amount must be greater than zero");
    }

    if (!["CREDIT", "DEBIT"].includes(type)) {
      throw new Error("Invalid wallet entry type");
    }

    const wallet = await tx.wallet.findUnique({
      where: { userId },
    });

    if (!wallet) {
      throw new Error(`Wallet not found for user ${userId}`);
    }

    let updatedWallet;

    if (type === "DEBIT") {
      // Check and deduct balance atomically.
      const updateResult = await tx.wallet.updateMany({
        where: {
          userId,
          currentBalance: { gte: value },
        },
        data: {
          currentBalance: { decrement: value },
        },
      });

      if (updateResult.count === 0) {
        throw new Error(`INSUFFICIENT_BALANCE:${userId}`);
      }

      updatedWallet = await tx.wallet.findUnique({
        where: { userId },
      });
    } else {
      updatedWallet = await tx.wallet.update({
        where: { userId },
        data: {
          totalBalance: { increment: value },
          currentBalance: { increment: value },
        },
      });
    }

    await createAuditLog(tx, {
      userId,
      action,
      entityType: "Wallet",
      entityId: wallet.id,
      oldValue: {
        totalBalance: wallet.totalBalance.toString(),
        currentBalance: wallet.currentBalance.toString(),
      },
      newValue: {
        totalBalance: updatedWallet.totalBalance.toString(),
        currentBalance: updatedWallet.currentBalance.toString(),
        amount: value.toString(),
        entryType: type,
        sourceTransactionId: payment.transactionId,
      },
    });

    results.push({
      userId,
      type,
      amount: value.toString(),
      wallet: updatedWallet,
    });
  }

  return results;
};

export default applyWalletEntries;
