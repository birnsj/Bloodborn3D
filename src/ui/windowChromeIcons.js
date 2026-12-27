/**
 * The floating window caption icons, as data: `WindowChromeButtons` renders them with React and
 * the Dockview title bars (plain DOM) as markup. Attribute names are the React ones.
 */
const stroke = (width, extra = {}) => ({
  fill: 'none', stroke: 'currentColor', strokeWidth: width, ...extra,
});

const box = (x, y, size, rx, width) => ['rect', {
  x, y, width: size, height: size, rx, ...stroke(width),
}];

export const WINDOW_CHROME_ICONS = Object.freeze({
  minimize: [['path', { d: 'M1 5h8', ...stroke('1.25', { strokeLinecap: 'round' }) }]],
  maximize: [box('1.5', '1.5', '7', '0.75', '1.25')],
  restore: [box('3', '1.25', '5.5', '0.6', '1.15'), box('1.25', '3', '5.5', '0.6', '1.15')],
  close: [['path', { d: 'M2.2 2.2l5.6 5.6M7.8 2.2L2.2 7.8', ...stroke('1.25', { strokeLinecap: 'round' }) }]],
});

const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export function windowChromeIconMarkup(name) {
  const shapes = WINDOW_CHROME_ICONS[name].map(([tag, attrs]) => {
    const list = Object.entries(attrs).map(([key, value]) => `${kebab(key)}="${value}"`);
    return `<${tag} ${list.join(' ')}/>`;
  });
  return `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">${shapes.join('')}</svg>`;
}
