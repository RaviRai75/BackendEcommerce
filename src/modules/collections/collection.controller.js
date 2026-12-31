import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendPublicCached } from "../../utils/publicCache.js";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../utils/response.js";
import { collectionService } from "./collection.service.js";

export const listCollections = asyncHandler(async (req, res) => {
  sendPublicCached(req, res, await collectionService.listPublic(), {
    cacheControl: "public, max-age=60, stale-while-revalidate=300",
  });
});

export const getCollection = asyncHandler(async (req, res) => {
  sendPublicCached(req, res, await collectionService.getPublicBySlug(req.params.slug), {
    cacheControl: "public, max-age=60, stale-while-revalidate=300",
  });
});

export const listAdminCollections = asyncHandler(async (req, res) => {
  const result = await collectionService.listAdmin(req.query);
  sendPaginated(res, result.collections, result, {
    filters: {
      status: req.query.status ?? null,
      q: req.query.q ?? null,
    },
  });
});

export const getAdminCollection = asyncHandler(async (req, res) => {
  sendSuccess(res, await collectionService.getAdminById(req.params.id));
});

export const createCollection = asyncHandler(async (req, res) => {
  sendCreated(
    res,
    await collectionService.create(req.body, req.user, req.serviceContext),
  );
});

export const updateCollection = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await collectionService.update(
      req.params.id,
      req.body,
      req.user,
      req.serviceContext,
    ),
  );
});

export const setCollectionStatus = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await collectionService.setStatus(
      req.params.id,
      req.body.status,
      req.user,
      req.serviceContext,
    ),
  );
});
