import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendPublicCached } from "../../utils/publicCache.js";
import { sendSuccess } from "../../utils/response.js";
import { settingsService } from "./settings.service.js";

export const getSettings = asyncHandler(async (req, res) => {
  sendPublicCached(req, res, await settingsService.getPublic(), {
    cacheControl: "public, max-age=60, stale-while-revalidate=300",
  });
});

export const getAdminSettings = asyncHandler(async (_req, res) => {
  sendSuccess(res, await settingsService.getAdmin());
});

export const updateSettings = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await settingsService.update(req.body, req.user, req.serviceContext),
  );
});
