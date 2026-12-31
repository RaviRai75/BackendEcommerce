import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { createPublicCache } from "../../src/utils/publicCache.js";
import { useTestDatabase } from "../helpers/database.js";

useTestDatabase();

describe("createPublicCache", () => {
  it("caches values within TTL, coalesces concurrent loaders, and skips caching after invalidation", async () => {
    vi.useFakeTimers();
    try {
      const cache = createPublicCache({ enabled: true, maxEntries: 3 });
      let calls = 0;

      const loader = async () => {
        calls += 1;
        return { count: calls };
      };

      // Concurrent callers share one loader call.
      const [first, second] = await Promise.all([
        cache.getOrLoad("settings:public", 10_000, loader),
        cache.getOrLoad("settings:public", 10_000, loader),
      ]);
      expect(first).toEqual({ count: 1 });
      expect(second).toEqual({ count: 1 });
      expect(calls).toBe(1);

      // Cached hit within TTL.
      expect(await cache.getOrLoad("settings:public", 10_000, loader)).toEqual({
        count: 1,
      });
      expect(calls).toBe(1);

      // Expiry reloads cleanly.
      vi.advanceTimersByTime(10_001);
      expect(await cache.getOrLoad("settings:public", 10_000, loader)).toEqual({
        count: 2,
      });
      expect(calls).toBe(2);

      // Prefix invalidation clears target namespace immediately.
      cache.invalidatePrefix("settings:");
      expect(await cache.getOrLoad("settings:public", 10_000, loader)).toEqual({
        count: 3,
      });
      expect(calls).toBe(3);

      // Bounded LRU eviction honors maxEntries.
      await cache.getOrLoad("k:1", 10_000, async () => 1);
      await cache.getOrLoad("k:2", 10_000, async () => 2);
      await cache.getOrLoad("k:3", 10_000, async () => 3);
      expect(cache.size()).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("prevents stale write-back when invalidated while a loader is in flight", async () => {
    const cache = createPublicCache({ enabled: true, maxEntries: 10 });
    let resolveInflight;
    const inflight = new Promise((resolve) => {
      resolveInflight = resolve;
    });

    const loadPromise = cache.getOrLoad(
      "products:list:all",
      10_000,
      () => inflight,
    );
    cache.invalidatePrefix("products:");
    resolveInflight("stale-snapshot");
    expect(await loadPromise).toBe("stale-snapshot");

    // Must not keep the invalidated snapshot cached.
    expect(
      await cache.getOrLoad(
        "products:list:all",
        10_000,
        async () => "fresh-snapshot",
      ),
    ).toBe("fresh-snapshot");
  });
});

describe("public HTTP cache headers & ETag revalidation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns Cache-Control + ETag and honors If-None-Match 304 on public storefront reads", async () => {
    for (const [path, expectedHeader] of [
      ["/api/settings", "public, max-age=60, stale-while-revalidate=300"],
      ["/api/categories", "public, max-age=60, stale-while-revalidate=300"],
      ["/api/collections", "public, max-age=60, stale-while-revalidate=300"],
      ["/api/products", "public, max-age=15, stale-while-revalidate=30"],
      ["/api/products/facets", "public, max-age=30, stale-while-revalidate=60"],
      ["/api/gallery/photos", "public, max-age=60, stale-while-revalidate=300"],
      ["/api/size-guides", "public, max-age=120, stale-while-revalidate=300"],
      ["/api/reviews/featured", "public, max-age=60, stale-while-revalidate=120"],
    ]) {
      const first = await request(app).get(path);
      expect(first.status, path).toBe(200);
      expect(first.headers["cache-control"], path).toBe(expectedHeader);
      expect(first.headers.etag, path).toBeTruthy();

      const revalidated = await request(app)
        .get(path)
        .set("If-None-Match", first.headers.etag);
      expect(revalidated.status, `${path} 304`).toBe(304);
      expect(revalidated.headers.etag, `${path} 304 etag`).toBe(
        first.headers.etag,
      );
    }
  });
});
