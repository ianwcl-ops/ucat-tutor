// Line icons shared by the student and parent screens.
const P = {
  VR: '<path d="M3 5.5C5 4.5 8 4.5 12 6.5c4-2 7-2 9-1V19c-2-1-5-1-9 1-4-2-7-2-9-1z"/><path d="M12 6.5V20"/>',
  DM: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  QR: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  SJ: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5a3 3 0 0 1 0 6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
  gem: '<path d="M6.5 4h11L21 9l-9 11L3 9z"/><path d="M3 9h18M9.5 4 12 9l2.5-5M12 20 9 9M12 20l3-11"/>',
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 2 1.5 3 2.5 3-1-3 0-6 0-8z"/>',
  home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  revisit: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5.5a3 3 0 0 0 3 4.5M16 6h2.5a3 3 0 0 1-3 4.5M12 13v3M9 20h6M10 16h4l.5 4h-5z"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  chart: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/>',
};
export const icon = (name, size = 22, sw = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;

// A glossy 3D-style trophy for hero cards.
export const trophy = (size = 150) => `
<svg width="${size}" height="${size}" viewBox="0 0 160 160" aria-hidden="true">
  <defs>
    <linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF3B0"/><stop offset=".35" stop-color="#FCD34D"/><stop offset=".75" stop-color="#F59E0B"/><stop offset="1" stop-color="#D97706"/></linearGradient>
    <linearGradient id="tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8B5E3C"/><stop offset="1" stop-color="#4A2F1E"/></linearGradient>
    <radialGradient id="tglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFE7F7" stop-opacity=".95"/><stop offset="1" stop-color="#FFE7F7" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="84" cy="74" r="62" fill="url(#tglow)"/>
  <path d="M46 34c-22 0-26 30 6 40" fill="none" stroke="url(#tg)" stroke-width="9" stroke-linecap="round"/>
  <path d="M114 34c22 0 26 30-6 40" fill="none" stroke="url(#tg)" stroke-width="9" stroke-linecap="round"/>
  <path d="M44 26h72v22c0 26-16 42-36 42S44 74 44 48z" fill="url(#tg)"/>
  <ellipse cx="80" cy="27" rx="36" ry="7" fill="#FFF7CC"/>
  <path d="M60 36c0 22 6 36 14 42" stroke="#FFFBEA" stroke-width="5" stroke-linecap="round" opacity=".7" fill="none"/>
  <path d="M72 88h16l4 18H68z" fill="url(#tg)"/>
  <rect x="56" y="104" width="48" height="12" rx="4" fill="url(#tg)"/>
  <path d="M50 116h60l6 24H44z" fill="url(#tb)"/>
  <rect x="44" y="136" width="72" height="8" rx="3" fill="#3B2416"/>
</svg>`;
