const N = 60
const ring = new Float32Array(N)
let at = 0, count = 0
/** Frame timing of the full-rate frames only. Exposed on window for measurements. */
export const stats = {
  calls: 0, triangles: 0,
  sample(ms: number, awake: boolean) { if (awake && ms < 200) { ring[at++ % N] = ms; count++ } },
  get full() { return count >= N },
  median() { return [...ring].sort((a, b) => a - b)[N / 2] },
  reset() { count = 0 },
}
declare global { interface Window { __twin?: typeof stats } }
if (typeof window !== 'undefined') window.__twin = stats
