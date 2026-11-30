/* Time and easing. Every motion in an explainer is a pure function of t built from these. */
/** x limited to [a, b] (default 0..1) */
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** 0..1 progress of t through [a, b] */
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a || 1e-9));
/** 0..1 progress of t through [a, a + d] */
export const frac = (t: number, a: number, d: number) => clamp((t - a) / (d || 1e-9));
/** a + (b - a) * s */
export const lerp = (a: number, b: number, s: number) => a + (b - a) * s;
/** cubic ease in and out on 0..1 (not clamped: ease(x) clamps x first) */
export const inOut = (x: number) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
export const ease = (x: number) => inOut(clamp(x));
export const out3 = (x: number) => 1 - Math.pow(1 - x, 3);
export const smooth = (x: number) => x * x * (3 - 2 * x);
/** cubic-bezier(x1,y1,x2,y2) solved numerically */
export function bez(x1: number, y1: number, x2: number, y2: number) {
  return (x: number) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let lo = 0, hi = 1, s = x;
    for (let i = 0; i < 24; i++) { s = (lo + hi) / 2; const bx = 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s; if (bx < x) lo = s; else hi = s; }
    return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
  };
}
/** the house ease, cubic-bezier(.45, 0, .25, 1) */
export const EASE = bez(.45, 0, .25, 1);
/** a trapezoid speed profile (accelerate, cruise, decelerate) integrated to 0..1 */
export const trap = (x: number, f = .12) => { const vm = 1 / (1 - f); return x <= 0 ? 0 : x >= 1 ? 1 : x < f ? .5 * vm * x * x / f : x < 1 - f ? vm * (x - f / 2) : 1 - .5 * vm * (1 - x) * (1 - x) / f; };
/** deterministic pseudo-random sequence (never Math.random in a frame) */
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** a running integral of rate(t) on a fixed grid, for anything whose speed changes over time (rotors, flows):
 *  returns phase(t) = integral of rate from 0 to t, exact for the same t on every frame */
export function integrator(rate: (t: number) => number, until: number, dt = 1 / 600) {
  const n = Math.ceil((until + 1) / dt), T = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) T[i] = T[i - 1] + rate((i - .5) * dt) * dt;
  return (t: number) => { const x = clamp(t / dt, 0, n - 1), i = Math.floor(x), f = x - i; return T[i] + (T[i + 1] - T[i]) * f; };
}
