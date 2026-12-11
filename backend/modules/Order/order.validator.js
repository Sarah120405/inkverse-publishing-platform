import Joi from "joi";

const offlineFields = ["vendorId", "advanceAmount", "shippingAddress"];

const OrderSchema = Joi.object({
  books: Joi.array()
    .items(
      Joi.object({
        bookId: Joi.string().required(),
        quantity: Joi.number().integer().min(1).default(1),
      }),
    )
    .min(1)
    .required(),
  savePaymentMethod: Joi.boolean().default(false),
  paymentMethodId: Joi.string()
    .pattern(/^pm_[A-Za-z0-9]+$/)
    .optional(),
  vendorId: Joi.string().optional(),

  advanceAmount: Joi.number().positive().optional(),

  shippingAddress: Joi.string().trim().min(5).optional(),
}).custom((value, helpers) => {
  if (value.paymentMethodId && value.savePaymentMethod) {
    return helpers.error("any.invalid", {
      message:
        "Cannot use an existing payment method and save a new one simultaneously",
    });
  }

  const hasOfflineDetails = offlineFields.some(
    (field) => value[field] !== undefined,
  );

  if (hasOfflineDetails) {
    const missingFields = offlineFields.filter(
      (field) => value[field] === undefined,
    );

    if (missingFields.length > 0) {
      return helpers.error("any.custom", {
        message: `Missing offline order fields: ${missingFields.join(", ")}`,
      });
    }

    if (value.paymentMethodId || value.savePaymentMethod) {
      return helpers.error("any.custom", {
        message: "Payment method options are not applicable to offline orders",
      });
    }
  }

  return value;
}, "Payment method validation");

/* const OrderSchema = Joi.object({
    quantity: Joi.number().min(1).optional(),
    shippingAddress: Joi.string().optional(),
    paymentMethod: Joi.string().required(),
    paymentStatus: Joi.string().optional(),
    vendorId: Joi.string().optional(),
    copies: Joi.number().min(1).optional(),
    advanceAmount: Joi.number().min(0).optional()
}) */

export { OrderSchema };
