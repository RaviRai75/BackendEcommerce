import { Router } from "express";
import { requireAdmin, requireAuth } from "../../middleware/auth.js";
import { searchLimiter } from "../../middleware/rateLimiters.js";
import { validate } from "../../middleware/validate.js";
import {
  addPincode,
  getServiceability,
  getShippingSettings,
  searchPincodes,
  updateShippingSettings,
} from "./shipping.controller.js";
import {
  addPincodeSchema,
  searchPincodesQuerySchema,
  serviceabilityQuerySchema,
  updateShippingSettingsSchema,
} from "./shipping.validator.js";

export const shippingRoutes = Router();

// PUBLIC
shippingRoutes.get(
  "/shipping/serviceability",
  searchLimiter,
  validate({ query: serviceabilityQuerySchema }),
  getServiceability,
);

// ADMIN
shippingRoutes.get(
  "/admin/shipping/settings",
  requireAuth,
  requireAdmin,
  getShippingSettings,
);

shippingRoutes.patch(
  "/admin/shipping/settings",
  requireAuth,
  requireAdmin,
  validate({ body: updateShippingSettingsSchema }),
  updateShippingSettings,
);

shippingRoutes.post(
  "/admin/shipping/pincodes",
  requireAuth,
  requireAdmin,
  validate({ body: addPincodeSchema }),
  addPincode,
);

shippingRoutes.get(
  "/admin/shipping/pincodes",
  requireAuth,
  requireAdmin,
  validate({ query: searchPincodesQuerySchema }),
  searchPincodes,
);
