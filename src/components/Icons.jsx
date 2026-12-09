/* Minimal SVG icons — colorless, stroke-based, currentColor aware */

const s = { verticalAlign: 'middle' };

export const IconShare = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <circle cx="15" cy="4" r="2.5" />
    <circle cx="5" cy="10" r="2.5" />
    <circle cx="15" cy="16" r="2.5" />
    <line x1="7.5" y1="11.5" x2="12.5" y2="14.5" />
    <line x1="12.5" y1="5.5" x2="7.5" y2="8.5" />
  </svg>
);

export const IconExport = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M17 12v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="14 7 10 3 6 7" />
    <line x1="10" y1="3" x2="10" y2="12" />
  </svg>
);

export const IconImport = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M17 12v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="6 9 10 13 14 9" />
    <line x1="10" y1="13" x2="10" y2="3" />
  </svg>
);

export const IconReset = () => (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <polyline points="1 4 1 10 7 10" />
    <path d="M3.51 15a8 8 0 1 0 1.24-10.12L1 4" />
  </svg>
);

export const IconHome = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M3 9l7-7 7 7" />
    <path d="M5 8v8a1 1 0 0 0 1 1h3v-4h2v4h3a1 1 0 0 0 1-1V8" />
  </svg>
);

export const IconFullscreen = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M3 8V3h5" />
    <path d="M17 12v5h-5" />
  </svg>
);

export const IconFullscreenExit = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M8 3v5H3" />
    <path d="M12 17v-5h5" />
  </svg>
);

export const IconMenu = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <line x1="2" y1="5" x2="18" y2="5" />
    <line x1="2" y1="10" x2="18" y2="10" />
    <line x1="2" y1="15" x2="18" y2="15" />
  </svg>
);

export const IconSave = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M17 10v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6" />
    <polyline points="7 3 10 6 13 3" />
    <line x1="10" y1="6" x2="10" y2="14" />
  </svg>
);

export const IconPlay = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <polygon points="6,3 17,10 6,17" fill="currentColor" stroke="none" />
  </svg>
);

export const IconGlobe = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <circle cx="10" cy="10" r="8" />
    <path d="M2 10h16 M10 2c-2.76 0-5 3.58-5 8s2.24 8 5 8 5-3.58 5-8-2.24-8-5-8z" />
  </svg>
);

export const IconLock = () => (
  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <rect x="5" y="9" width="10" height="9" rx="2" ry="2" />
    <path d="M7 9V6a3 3 0 0 1 6 0v3" />
  </svg>
);

export const IconEdit = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M13.5 3.5l3 3L7 16H4v-3l9.5-9.5z" />
    <path d="M11.5 5.5l3 3" />
  </svg>
);

export const IconRemix = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={s}>
    <path d="M12 2l1.5 3.5L17 7l-3.5 1.5L12 12l-1.5-3.5L7 7l3.5-1.5L12 2z" />
    <path d="M5 13l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z" />
  </svg>
);


export const IconCompass = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="m15.8 8.2-2 5.6-5.6 2 2-5.6z" />
  </svg>
);

export const IconGamepad = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 6h8c3 0 4.5 2 5 5l1 4c.5 3-1.5 4.5-4 2.5l-2-2H8l-2 2C3.5 19.5 1.5 18 2 15l1-4c.5-3 2-5 5-5Z" /><path d="M8 9v5m-2.5-2.5h5m6-1h.1m2 2h.1" />
  </svg>
);

export const IconProfile = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="7" r="3.5" /><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2" />
  </svg>
);

export const IconPlus = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconFlask = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-8V3M8 15h8" />
  </svg>
);

export const IconSearch = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 4 4" />
  </svg>
);

export const IconCheck = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12 4 4 10-10" />
  </svg>
);
