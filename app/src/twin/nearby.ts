export const MAX_NEAR = 10
/** Shoppers close to the walker, handed from the crowd to the detailed model each frame. `ready` once that model is loaded. */
export const nearby: { ready: boolean; list: { x: number; y: number; n: number; turn: number }[] } = { ready: false, list: [] }
