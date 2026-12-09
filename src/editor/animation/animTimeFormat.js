/** Format seconds as m:ss.cc for the Animation Editor transport. */
export function formatAnimTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const whole = Math.floor(s);
  const frac = Math.floor((s - whole) * 100);
  const m = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${m}:${String(rem).padStart(2, '0')}.${String(frac).padStart(2, '0')}`;
}
