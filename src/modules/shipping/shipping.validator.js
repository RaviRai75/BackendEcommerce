import { z } from "zod";
import { pincodeSchema, strictObject } from "../../validators/common.js";

const shortLabel = z.string().trim().min(1).max(80);

export const serviceabilityQuerySchema = strictObject({
  pincode: pincodeSchema,
});

const paise = z.coerce.number().int().min(0).max(1_000_000_000);

const paymentMethodSettingsSchema = strictObject({
  enabled: z.boolean(),
  surchargePaise: paise,
});

export const updateShippingSettingsSchema = strictObject({
  deliveryScope: z.enum(["ALL_INDIA", "STATES"]).optional(),
  allowedStates: z.array(shortLabel).max(40).optional(),
  restrictedPincodes: z.array(pincodeSchema).max(500).optional(),
  flatDeliveryPaise: paise.optional(),
  freeDeliveryThresholdPaise: paise.nullable().optional(),
  cod: paymentMethodSettingsSchema.optional(),
  prepaid: paymentMethodSettingsSchema.optional(),
}).superRefine((value, ctx) => {
  if (
    value.deliveryScope === "STATES" &&
    Array.isArray(value.allowedStates) &&
    value.allowedStates.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["allowedStates"],
      message: "Select at least one state when limiting delivery by state.",
    });
  }
  if (
    value.cod &&
    value.prepaid &&
    !value.cod.enabled &&
    !value.prepaid.enabled
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["cod", "enabled"],
      message: "At least one payment method (COD or Prepaid) must be enabled.",
    });
  }
});

export const addPincodeSchema = strictObject({
  pincode: pincodeSchema,
  city: shortLabel,
  district: shortLabel,
  state: shortLabel,
});

export const searchPincodesQuerySchema = strictObject({
  search: z.string().trim().max(80).optional(),
});
