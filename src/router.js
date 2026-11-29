// The SPA owns its path routes and the existing #config= share hash.
// Vercel rewrites deep links, with /g/:id retaining its preview endpoint.
import { useSyncExternalStore } from 'react';

const ROUTE_EVENT = 'pm-route-change';

export const parseRoute = (pathname) => {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  if (path === '/') return { name: 'home', params: {} };
  const page = path.slice(1);
  if (['explore', 'create', 'my-games', 'profile', 'pricing', 'about'].includes(page)) {
    return { name: page, params: {} };
  }
  const game = path.match(/^\/g\/([A-Za-z0-9-]{6,64})$/);
  if (game) return { name: 'game', params: { id: game[1] } };
  return { name: 'not-found', params: {} };
};

// Navigation always lands on a URL WITHOUT a hash: routes are only ever shown
// while no game is running, and a stale `#config=` must not ride along.
export const navigate = (path, { replace = false } = {}) => {
  try {
    const url = path + window.location.search;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
  } catch { /* history quirks must never break the app */ }
  window.dispatchEvent(new Event(ROUTE_EVENT));
};

const subscribe = (onChange) => {
  window.addEventListener('popstate', onChange);
  window.addEventListener(ROUTE_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(ROUTE_EVENT, onChange);
  };
};

const getPathname = () => window.location.pathname;

// Snapshot is the pathname STRING (stable identity); parsing happens per render.
export const useRoute = () => parseRoute(useSyncExternalStore(subscribe, getPathname));
