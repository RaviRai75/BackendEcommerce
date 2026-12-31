import crypto from "node:crypto";
import { env } from "../config/env.js";
import { sendPaginated, sendSuccess } from "./response.js";

/**
 * Bounded in-memory TTL + stampede-coalescing cache for public storefront reads.
 *
 * Disabled automatically when `NODE_ENV === "test"` unless explicitly enabled,
 * so isolated integration tests can drop collections between cases without stale
 * process memory carrying over.
 */
export function createPublicCache({
  enabled = env.NODE_ENV !== "test",
  maxEntries = 500,
} = {}) {
  const entries = new Map();
  const inflight = new Map();
  let epoch = 0;

  function pruneExpired(now) {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= now) entries.delete(key);
    }
  }

  async function getOrLoad(key, ttlMs, loader) {
    if (!enabled || ttlMs <= 0) {
      return loader();
    }

    const now = Date.now();
    const cached = entries.get(key);
    if (cached && cached.expiresAt > now) {
      // Refresh insertion order for simple LRU eviction.
      entries.delete(key);
      entries.set(key, cached);
      return cached.value;
    }
    if (cached) entries.delete(key);

    const existing = inflight.get(key);
    if (existing) return existing;

    const loadEpoch = epoch;
    const promise = (async () => {
      try {
        const value = await loader();
        // Do not write back stale data if an invalidation ran while loading.
        if (epoch === loadEpoch) {
          if (entries.size >= maxEntries) {
            pruneExpired(Date.now());
            while (entries.size >= maxEntries) {
              const oldestKey = entries.keys().next().value;
              if (oldestKey === undefined) break;
              entries.delete(oldestKey);
            }
          }
          entries.set(key, { value, expiresAt: Date.now() + ttlMs });
        }
        return value;
      } finally {
        inflight.delete(key);
      }
    })();

    inflight.set(key, promise);
    return promise;
  }

  function invalidatePrefix(prefix) {
    epoch += 1;
    for (const key of entries.keys()) {
      if (key.startsWith(prefix)) entries.delete(key);
    }
    for (const key of inflight.keys()) {
      if (key.startsWith(prefix)) inflight.delete(key);
    }
  }

  function invalidatePrefixes(prefixes = []) {
    if (prefixes.length === 0) return;
    epoch += 1;
    for (const key of entries.keys()) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) {
        entries.delete(key);
      }
    }
    for (const key of inflight.keys()) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) {
        inflight.delete(key);
      }
    }
  }

  function clear() {
    epoch += 1;
    entries.clear();
    inflight.clear();
  }

  return {
    getOrLoad,
    invalidatePrefix,
    invalidatePrefixes,
    clear,
    size: () => entries.size,
  };
}

export const publicCache = createPublicCache();

export function invalidateSettingsCache() {
  publicCache.invalidatePrefix("settings:");
}

export function invalidateCategoryCache() {
  publicCache.invalidatePrefixes([
    "categories:",
    "products:",
    "facets:",
    "seo:",
  ]);
}

export function invalidateCollectionCache() {
  publicCache.invalidatePrefixes([
    "collections:",
    "products:",
    "facets:",
    "seo:",
  ]);
}

export function invalidateCatalogueCache() {
  publicCache.invalidatePrefixes(["products:", "facets:", "seo:"]);
}

export function invalidateSizeGuideCache() {
  publicCache.invalidatePrefixes(["size-guides:", "products:", "seo:"]);
}

export function invalidateGalleryCache() {
  publicCache.invalidatePrefix("gallery:");
}

export function invalidateReviewCache() {
  publicCache.invalidatePrefixes(["reviews:", "products:"]);
}

export function invalidateContentCache() {
  publicCache.invalidatePrefixes(["content:", "seo:"]);
}

function stableHash(value) {
  const hash = crypto
    .createHash("sha1")
    .update(JSON.stringify(value))
    .digest("base64url")
    .slice(0, 16);
  return `W/"${hash}"`;
}

function etagMatches(header, etag) {
  if (!header || !etag) return false;
  const bareTarget = etag.replace(/^W\//, "");
  return header.split(",").some((candidate) => {
    const value = candidate.trim();
    return (
      value === "*" ||
      value === etag ||
      value.replace(/^W\//, "") === bareTarget
    );
  });
}

/**
 * Sets `Cache-Control` and `ETag` on public JSON responses and returns
 * `304 Not Modified` when `If-None-Match` matches.
 */
export function sendPublicCached(
  req,
  res,
  data,
  { cacheControl = "public, max-age=60, stale-while-revalidate=300", etag } = {},
) {
  const resolvedEtag = etag ?? stableHash(data ?? null);
  res.set("Cache-Control", cacheControl);
  res.set("ETag", resolvedEtag);
  if (etagMatches(req.get("if-none-match"), resolvedEtag)) {
    return res.status(304).end();
  }
  return sendSuccess(res, data);
}

/**
 * Paginated variant of `sendPublicCached`, computing ETag over `{ items, meta }`.
 */
export function sendPublicPaginated(
  req,
  res,
  items,
  { page, limit, total },
  extraMeta = {},
  { cacheControl = "public, max-age=15, stale-while-revalidate=30" } = {},
) {
  const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;
  const meta = {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
    ...extraMeta,
  };
  const etag = stableHash({ items, meta });
  res.set("Cache-Control", cacheControl);
  res.set("ETag", etag);
  if (etagMatches(req.get("if-none-match"), etag)) {
    return res.status(304).end();
  }
  return sendPaginated(res, items, { page, limit, total }, extraMeta);
}
