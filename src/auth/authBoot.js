// Supabase's implicit-flow callback and PlayMint game links both use the hash.
// Consume the callback before mounting App, then restore the original route.
import { parseRoute } from '../router';
import { getSupabase, isAuthConfigured } from './supabaseClient';

const CALLBACK_PATH = '/auth/callback/complete';
const CALLBACK_TIMEOUT_MS = 6000;
const RETURN_KEY = 'PM_AUTH_RETURN';
const RETURN_TTL_MS = 15 * 60 * 1000;
const AUTH_PARAM_KEYS = ['access_token', 'error', 'error_code', 'error_description'];

let bootIntent = null;

const hashParams = (url) => new URLSearchParams(url.hash.slice(1));
const isAuthHash = (params) => AUTH_PARAM_KEYS.some((key) => params.has(key));
const isCallbackPath = (url) => url.pathname === CALLBACK_PATH;

export const hasAuthCallbackParams = () => {
  const url = new URL(window.location.href);
  return isCallbackPath(url) || isAuthHash(hashParams(url));
};

export const getBootAuthIntent = () => bootIntent;
export const clearBootAuthIntent = () => { bootIntent = null; };

const safeReturnPath = (path) => {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null;
  try {
    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin || parseRoute(url.pathname).name === 'not-found') return null;
    if (isAuthHash(hashParams(url))) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
};

// One callback path per deployment. The query survives email confirmations
// opened in another tab or device. A game's hash stays in same-tab storage.
export const getAuthRedirectUrl = () => {
  const { origin, pathname, search } = window.location;
  const callback = new URL(CALLBACK_PATH, origin);
  callback.searchParams.set('returnTo', safeReturnPath(pathname + search) || '/');
  return callback.href;
};

export const rememberReturnPath = () => {
  try {
    const { pathname, search, hash } = window.location;
    sessionStorage.setItem(RETURN_KEY, JSON.stringify({ path: pathname + search + hash, at: Date.now() }));
  } catch { /* The callback URL still carries the original page. */ }
};

const takeReturnPath = () => {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(RETURN_KEY);
    const saved = JSON.parse(raw);
    if (Date.now() - (saved?.at || 0) > RETURN_TTL_MS) return null;
    return safeReturnPath(saved?.path);
  } catch {
    return null;
  }
};

const readSession = async () => {
  if (!isAuthConfigured()) return;
  const supabase = await getSupabase();
  // getSession waits for the SDK to consume the callback and persist the session.
  return supabase?.auth.getSession();
};

export const consumeAuthCallback = async () => {
  const url = new URL(window.location.href);
  const dedicated = isCallbackPath(url);
  const fragment = hashParams(url);
  const params = isAuthHash(fragment) ? fragment : url.searchParams;
  bootIntent = {
    type: fragment.has('access_token') ? fragment.get('type') : null,
    errorCode: params.get('error_code') || params.get('error') || null,
    errorDescription: params.get('error_description') || null,
  };

  // Earlier confirmation links can still land directly on an app page.
  const requested = safeReturnPath(dedicated ? url.searchParams.get('returnTo') : url.pathname + url.search) || '/';
  const remembered = takeReturnPath();
  const back = remembered && (!dedicated || remembered.split('#')[0] === requested) ? remembered : requested;

  let timer;
  try {
    const timeout = new Promise((resolve) => { timer = setTimeout(resolve, CALLBACK_TIMEOUT_MS); });
    const result = await Promise.race([readSession(), timeout]);
    if (!result?.data?.session) bootIntent.type = null;
  } finally {
    clearTimeout(timer);
    // Restore the app route even if the auth chunk or network is slow.
    window.history.replaceState(null, '', back);
  }
};
