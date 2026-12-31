import { createLogger } from "../../utils/logger.js";
import { mediaService } from "../../services/media/media.service.js";
import { Exchange, ExchangeStatus } from "../exchanges/exchange.model.js";
import { Order } from "./order.model.js";

const log = createLogger("packing-media-cleanup");
const CLEANUP_GRACE_AFTER_TERMINAL_EXCHANGE_MS = 7 * 24 * 60 * 60 * 1000;
const TERMINAL_EXCHANGE_STATUSES = [
  ExchangeStatus.COMPLETED,
  ExchangeStatus.REJECTED,
  ExchangeStatus.QC_FAILED,
];

/**
 * Deletes packing confirmation photos from Cloudinary once an order's return &
 * exchange window has closed plus 7 days, deferring whenever an open or
 * recently closed return/exchange exists on that order.
 */
export async function cleanupExpiredPackingMedia({
  now = new Date(),
  limit = 50,
} = {}) {
  const boundedLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const candidates = await Order.find({
    "packingMedia.0": { $exists: true },
    packingMediaDeleteAfter: { $lte: now },
    packingMediaCleanedAt: { $exists: false },
  })
    .sort({ packingMediaDeleteAfter: 1, _id: 1 })
    .limit(boundedLimit)
    .select("_id orderNumber packingMedia packingMediaDeleteAfter")
    .lean();

  const summary = { examined: candidates.length, cleaned: 0, deferred: 0 };

  for (const order of candidates) {
    const openExchange = await Exchange.exists({
      order: order._id,
      status: { $nin: TERMINAL_EXCHANGE_STATUSES },
    });
    if (openExchange) {
      summary.deferred += 1;
      continue;
    }

    const latestExchange = await Exchange.findOne({ order: order._id })
      .sort({ updatedAt: -1 })
      .select("updatedAt")
      .lean();
    if (latestExchange?.updatedAt) {
      const graceEnd = new Date(
        new Date(latestExchange.updatedAt).getTime() +
          CLEANUP_GRACE_AFTER_TERMINAL_EXCHANGE_MS,
      );
      if (graceEnd.getTime() > now.getTime()) {
        await Order.updateOne(
          { _id: order._id, packingMediaCleanedAt: { $exists: false } },
          { $set: { packingMediaDeleteAfter: graceEnd } },
        );
        summary.deferred += 1;
        continue;
      }
    }

    const assetIds = (order.packingMedia ?? [])
      .map((item) => item?.assetId?.toString())
      .filter(Boolean);

    const claimed = await Order.findOneAndUpdate(
      {
        _id: order._id,
        "packingMedia.0": { $exists: true },
        packingMediaCleanedAt: { $exists: false },
      },
      {
        $set: {
          packingMedia: [],
          packingMediaCleanedAt: now,
        },
      },
      { new: false },
    );
    if (!claimed) continue;

    if (assetIds.length > 0) {
      await mediaService.deleteUnreferencedAssets(assetIds);
    }
    summary.cleaned += 1;
    log.info(
      { orderNumber: order.orderNumber, assetsRemoved: assetIds.length },
      "expired packing media cleaned up after return/exchange window",
    );
  }

  return summary;
}
