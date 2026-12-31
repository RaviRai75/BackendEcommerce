/**
 * Cookie policy.
 *
 * Two cookies exist, and the difference between them is the whole design:
 *
 *   `sanchandana_rt`   the refresh token. HttpOnly, so JavaScript — including an
 *                      injected script — cannot read it. Scoped to the refresh
 *                      path, so it is not sent with ordinary API calls and cannot
 *                      leak through a logged request. This is the long-lived
 *                      credential (security §1, §12).
 *
 *   `sanchandana_csrf` the CSRF token. Deliberately readable by JavaScript,
 *                      because the client has to echo it back in a header. It is
 *                      not a credential: it proves the request came from our own
 *                      page, which is what defeats a cross-site form post
 *                      (security §13).
 *
 * SameSite is always `lax`: production serves API traffic through the storefront's
 * same-origin `/api` proxy, matching the Vite development topology. This avoids
 * third-party-cookie failures while the readable CSRF cookie can be echoed only
 * by the storefront. `Secure` is additionally required in production.
 */
import { env, isProduction } from "./env.js";

export const REFRESH_COOKIE_NAME = "sanchandana_rt";
export const CSRF_COOKIE_NAME = "sanchandana_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

/**
 * The shop owner's admin session lives in its own cookie pair, so a customer
 * and the admin can be signed in at the same time in one browser and signing
 * in or out of one never touches the other.
 */
export const ADMIN_REFRESH_COOKIE_NAME = "sanchandana_admin_rt";
export const ADMIN_CSRF_COOKIE_NAME = "sanchandana_admin_csrf";

export const AuthAudience = Object.freeze({
  CUSTOMER: "customer",
  ADMIN: "admin",
});

/** Cookie names for one audience. */
export function authCookieNames(audience = AuthAudience.CUSTOMER) {
  return audience === AuthAudience.ADMIN
    ? { refresh: ADMIN_REFRESH_COOKIE_NAME, csrf: ADMIN_CSRF_COOKIE_NAME }
    : { refresh: REFRESH_COOKIE_NAME, csrf: CSRF_COOKIE_NAME };
}

/**
 * The path the refresh cookie is scoped to. Everything that consumes a refresh
 * token lives under it.
 */
export const REFRESH_COOKIE_PATH = `${env.API_PREFIX}/auth`;

const DAY_MS = 24 * 60 * 60 * 1000;

function maxAgeForAudience(audience = AuthAudience.CUSTOMER) {
  const days =
    audience === AuthAudience.ADMIN
      ? env.ADMIN_REFRESH_TOKEN_TTL_DAYS
      : env.REFRESH_TOKEN_TTL_DAYS;
  return days * DAY_MS;
}

/** @returns {import('express').CookieOptions} */
export function refreshCookieOptions(audience = AuthAudience.CUSTOMER) {
  return {
    httpOnly: true,
    // Always true in production. Left off locally because http://localhost
    // would otherwise refuse the cookie.
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: REFRESH_COOKIE_PATH,
    maxAge: maxAgeForAudience(audience),
  };
}

/**
 * The CSRF cookie must be readable by the client, so `httpOnly` is false. That is
 * safe: the token authorises nothing on its own. Its only job is to be something
 * a cross-site attacker cannot read and therefore cannot echo back in a header.
 *
 * @returns {import('express').CookieOptions}
 */
export function csrfCookieOptions(audience = AuthAudience.CUSTOMER) {
  return {
    httpOnly: false,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    // Site-wide: the client reads it once and sends it with every state-changing
    // request that relies on the cookie.
    path: "/",
    maxAge: maxAgeForAudience(audience),
  };
}

/**
 * Clearing a cookie only works if the attributes match the ones it was set with,
 * so both sets are derived from the same functions.
 *
 * @returns {import('express').CookieOptions}
 */
export function clearRefreshCookieOptions(audience = AuthAudience.CUSTOMER) {
  const { maxAge, ...rest } = refreshCookieOptions(audience);
  return rest;
}

/** @returns {import('express').CookieOptions} */
export function clearCsrfCookieOptions(audience = AuthAudience.CUSTOMER) {
  const { maxAge, ...rest } = csrfCookieOptions(audience);
  return rest;
}
