/**
 * Customer and admin sessions are independent in one browser.
 *
 * The admin signs in at /auth/admin/login and gets its own cookie pair, which
 * refreshes and logs out through /auth/admin/*. The customer pair is never
 * touched by admin actions and the other way round.
 */
import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../../../src/app.js";
import { resetAllRateLimits } from "../../../src/middleware/rateLimiters.js";
import {
  ADMIN_CSRF_COOKIE_NAME,
  ADMIN_REFRESH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from "../../../src/config/cookies.js";
import { useTestDatabase } from "../../helpers/database.js";
import {
  VALID_PASSWORD,
  parseCookies,
  postWithSession,
  promoteToAdmin,
  registerUser,
} from "../../helpers/auth.js";

useTestDatabase();

afterEach(() => {
  resetAllRateLimits();
});

const ORIGIN = "http://localhost:5173";

async function adminLogin() {
  const account = await registerUser(app);
  await promoteToAdmin(account.registration.email);
  const response = await request(app)
    .post("/api/auth/admin/login")
    .set("Origin", ORIGIN)
    .send({ email: account.registration.email, password: VALID_PASSWORD });
  const cookies = parseCookies(response);
  return {
    response,
    refreshToken: cookies[ADMIN_REFRESH_COOKIE_NAME]?.value,
    csrfToken: cookies[ADMIN_CSRF_COOKIE_NAME]?.value,
    cookies,
  };
}

/** Posts with an explicit cookie header (both pairs, as a browser would send). */
function postWithCookies(path, cookies, csrfHeader) {
  const call = request(app)
    .post(path)
    .set("Origin", ORIGIN)
    .set(
      "Cookie",
      Object.entries(cookies)
        .filter(([, value]) => value)
        .map(([name, value]) => `${name}=${value}`)
        .join("; "),
    );
  if (csrfHeader) call.set("X-CSRF-Token", csrfHeader);
  return call;
}

describe("independent admin and customer sessions", () => {
  it("admin login sets the admin cookie pair, not the customer pair", async () => {
    const admin = await adminLogin();

    expect(admin.response.status).toBe(200);
    expect(admin.refreshToken).toBeTypeOf("string");
    expect(admin.csrfToken).toBeTypeOf("string");
    expect(admin.cookies[REFRESH_COOKIE_NAME]).toBeUndefined();
    expect(admin.cookies[CSRF_COOKIE_NAME]).toBeUndefined();
  });

  it("refreshes both sessions side by side in one browser", async () => {
    const customer = await registerUser(app);
    const admin = await adminLogin();
    const jar = {
      [REFRESH_COOKIE_NAME]: customer.refreshToken,
      [CSRF_COOKIE_NAME]: customer.csrfToken,
      [ADMIN_REFRESH_COOKIE_NAME]: admin.refreshToken,
      [ADMIN_CSRF_COOKIE_NAME]: admin.csrfToken,
    };

    const customerRefresh = await postWithCookies(
      "/api/auth/refresh",
      jar,
      customer.csrfToken,
    );
    const adminRefresh = await postWithCookies(
      "/api/auth/admin/refresh",
      jar,
      admin.csrfToken,
    );

    expect(customerRefresh.status).toBe(200);
    expect(customerRefresh.body.data.user.role).toBe("USER");
    expect(adminRefresh.status).toBe(200);
    expect(adminRefresh.body.data.user.role).toBe("ADMIN");
    // Each refresh rotates only its own cookie.
    expect(parseCookies(customerRefresh)[ADMIN_REFRESH_COOKIE_NAME]).toBeUndefined();
    expect(parseCookies(adminRefresh)[REFRESH_COOKIE_NAME]).toBeUndefined();
  });

  it("the customer refresh endpoint refuses an admin session", async () => {
    const admin = await adminLogin();

    const response = await postWithSession(app, "/api/auth/refresh", {
      refreshToken: admin.refreshToken,
      csrfToken: admin.csrfToken,
    });

    expect(response.status).toBe(401);
  });

  it("the admin refresh endpoint refuses a customer session", async () => {
    const customer = await registerUser(app);

    const response = await postWithCookies(
      "/api/auth/admin/refresh",
      {
        [ADMIN_REFRESH_COOKIE_NAME]: customer.refreshToken,
        [ADMIN_CSRF_COOKIE_NAME]: customer.csrfToken,
      },
      customer.csrfToken,
    );

    expect(response.status).toBe(401);
  });

  it("admin refresh checks the admin CSRF cookie, not the customer one", async () => {
    const customer = await registerUser(app);
    const admin = await adminLogin();

    // Echoing the customer token while the admin CSRF cookie is present fails.
    const response = await postWithCookies(
      "/api/auth/admin/refresh",
      {
        [CSRF_COOKIE_NAME]: customer.csrfToken,
        [ADMIN_REFRESH_COOKIE_NAME]: admin.refreshToken,
        [ADMIN_CSRF_COOKIE_NAME]: admin.csrfToken,
      },
      customer.csrfToken,
    );

    expect(response.status).toBe(403);
  });

  it("admin logout keeps the customer session working", async () => {
    const customer = await registerUser(app);
    const admin = await adminLogin();
    const jar = {
      [REFRESH_COOKIE_NAME]: customer.refreshToken,
      [CSRF_COOKIE_NAME]: customer.csrfToken,
      [ADMIN_REFRESH_COOKIE_NAME]: admin.refreshToken,
      [ADMIN_CSRF_COOKIE_NAME]: admin.csrfToken,
    };

    const logout = await postWithCookies(
      "/api/auth/admin/logout",
      jar,
      admin.csrfToken,
    );
    expect(logout.status).toBe(200);
    const cleared = parseCookies(logout);
    expect(Object.keys(cleared)).toEqual(
      expect.arrayContaining([ADMIN_REFRESH_COOKIE_NAME, ADMIN_CSRF_COOKIE_NAME]),
    );
    expect(cleared[REFRESH_COOKIE_NAME]).toBeUndefined();

    const adminAgain = await postWithCookies(
      "/api/auth/admin/refresh",
      jar,
      admin.csrfToken,
    );
    expect(adminAgain.status).toBe(401);

    const customerStill = await postWithCookies(
      "/api/auth/refresh",
      jar,
      customer.csrfToken,
    );
    expect(customerStill.status).toBe(200);
  });

  it("customer logout keeps the admin session working", async () => {
    const customer = await registerUser(app);
    const admin = await adminLogin();
    const jar = {
      [REFRESH_COOKIE_NAME]: customer.refreshToken,
      [CSRF_COOKIE_NAME]: customer.csrfToken,
      [ADMIN_REFRESH_COOKIE_NAME]: admin.refreshToken,
      [ADMIN_CSRF_COOKIE_NAME]: admin.csrfToken,
    };

    const logout = await postWithCookies(
      "/api/auth/logout",
      jar,
      customer.csrfToken,
    );
    expect(logout.status).toBe(200);
    expect(parseCookies(logout)[ADMIN_REFRESH_COOKIE_NAME]).toBeUndefined();

    const adminStill = await postWithCookies(
      "/api/auth/admin/refresh",
      jar,
      admin.csrfToken,
    );
    expect(adminStill.status).toBe(200);
  });
});
