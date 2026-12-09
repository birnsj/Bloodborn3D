/** Small glyphs for the Video Editor tools and transport (16px grid, currentColor). */
function G({ children, size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

const stroke = { stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' };

const TOOL_ICONS = {
  // Arrow
  select: (p) => <G {...p}><path d="M4 2.5 12 8.2 8.2 9l2 4-1.6.8-2-4L4 12.5Z" fill="currentColor" /></G>,
  // Arrow with a rail to the right
  trackForward: (p) => <G {...p}><path d="M2.5 3 8.5 7.5 5.5 8.2 7 11.5 5.8 12 4.3 8.7 2.5 10.5Z" fill="currentColor" /><path d="M10 5h4M12 3l2 2-2 2M10 11h4M12 9l2 2-2 2" {...stroke} /></G>,
  // Bracket with arrow
  ripple: (p) => <G {...p}><path d="M9.5 3v10M9.5 3h-3M9.5 13h-3" {...stroke} /><path d="M3 8h4M5 6 7 8 5 10" {...stroke} /></G>,
  // Two brackets back to back
  roll: (p) => <G {...p}><path d="M7 3v10M7 3H4M7 13H4M9 3v10M9 3h3M9 13h3" {...stroke} /></G>,
  // Razor blade
  razor: (p) => <G {...p}><path d="m3 12 8-8 2 2-8 8Z" fill="currentColor" /><path d="M2.5 13.5 4 12" {...stroke} /></G>,
  // Window sliding over a clip
  slip: (p) => <G {...p}><rect x="2.5" y="5" width="11" height="6" rx="1" {...stroke} /><path d="M6 5v6M10 5v6M7 8h2" {...stroke} /></G>,
  slide: (p) => <G {...p}><path d="M2 5v6M14 5v6" {...stroke} /><rect x="5" y="5" width="6" height="6" rx="1" fill="currentColor" /></G>,
  // Hand
  hand: (p) => <G {...p}><path d="M5 8V4.2a.9.9 0 0 1 1.8 0V7m0-3.3a.9.9 0 0 1 1.8 0V7m0-2.4a.9.9 0 0 1 1.8 0V8m0-1.6a.9.9 0 0 1 1.8 0V10c0 2.2-1.4 3.5-3.5 3.5-1.6 0-2.4-.7-3.2-1.9L3.4 9.2a.9.9 0 0 1 1.5-1L5 9" {...stroke} /></G>,
  // Magnifier
  zoom: (p) => <G {...p}><circle cx="7" cy="7" r="4" {...stroke} /><path d="m10 10 3.5 3.5M5.2 7h3.6M7 5.2v3.6" {...stroke} /></G>,
};

const TRANSPORT_ICONS = {
  toStart: (p) => <G {...p}><path d="M4 3v10M13 3 6.5 8 13 13Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></G>,
  stepBack: (p) => <G {...p}><path d="M11 3 5 8l6 5Z" fill="currentColor" /></G>,
  play: (p) => <G {...p}><path d="M5 3v10l8-5Z" fill="currentColor" /></G>,
  pause: (p) => <G {...p}><path d="M5 3h2.2v10H5ZM8.8 3H11v10H8.8Z" fill="currentColor" /></G>,
  stop: (p) => <G {...p}><rect x="4.5" y="4.5" width="7" height="7" rx="0.5" fill="currentColor" /></G>,
  stepForward: (p) => <G {...p}><path d="M5 3l6 5-6 5Z" fill="currentColor" /></G>,
  toEnd: (p) => <G {...p}><path d="M12 3v10M3 3l6.5 5L3 13Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></G>,
  magnet: (p) => <G {...p}><path d="M3.5 13V7a4.5 4.5 0 0 1 9 0v6h-3V7a1.5 1.5 0 0 0-3 0v6Z" {...stroke} /></G>,
  zoomIn: (p) => <G {...p}><circle cx="7" cy="7" r="4" {...stroke} /><path d="m10 10 3.5 3.5M5.2 7h3.6M7 5.2v3.6" {...stroke} /></G>,
  zoomOut: (p) => <G {...p}><circle cx="7" cy="7" r="4" {...stroke} /><path d="m10 10 3.5 3.5M5.2 7h3.6" {...stroke} /></G>,
  fit: (p) => <G {...p}><path d="M2.5 8h11M5 5.5 2.5 8 5 10.5M11 5.5 13.5 8 11 10.5" {...stroke} /></G>,
  cut: (p) => <G {...p}><path d="M8 2v12" {...stroke} strokeDasharray="2 2" /><path d="M3 5h3M3 11h3M10 5h3M10 11h3" {...stroke} /></G>,
};

/** One glyph by name: a tool id (select, razor, ...) or a transport name (play, magnet, ...). */
export function VeIcon({ name, ...rest }) {
  const draw = TOOL_ICONS[name] || TRANSPORT_ICONS[name];
  return draw ? draw(rest) : null;
}
