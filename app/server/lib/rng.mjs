// Seeded randomness. Every subsystem gets its own named stream, so an operator action in one
// subsystem does not change the noise of another.

function hash(text) {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  return h >>> 0
}

/** @typedef {{ next: () => number, gauss: () => number, int: (n: number) => number, pick: <T>(list: T[]) => T }} Rng */

/** mulberry32 stream. @param {number} seed @param {string} name @returns {Rng} */
export function stream(seed, name) {
  let a = hash(`${seed}:${name}`)
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (n) => Math.floor(next() * n)
  return {
    next,
    int,
    pick: (list) => list[int(list.length)],
    gauss: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
  }
}

/**
 * Smooth noise (Ornstein-Uhlenbeck): mean 0, given standard deviation and correlation time.
 * The update is exact for any step length, so values never jump.
 * @param {Rng} rng @param {number} sigma @param {number} tauSec
 */
export function smoothNoise(rng, sigma, tauSec) {
  let x = 0
  return {
    get value() {
      return x
    },
    step(dt) {
      const keep = Math.exp(-dt / tauSec)
      x = x * keep + sigma * Math.sqrt(1 - keep * keep) * rng.gauss()
      return x
    },
  }
}

/** First-order lag towards a target. */
export const lag = (value, target, dt, tauSec) => target + (value - target) * Math.exp(-dt / tauSec)

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export const round = (v, digits = 0) => {
  const f = 10 ** digits
  return Math.round(v * f) / f
}
