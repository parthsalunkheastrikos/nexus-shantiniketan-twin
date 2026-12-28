/** Sun over Bengaluru (13 N) in late December. x east, y up, z south. Good enough for light and shade, not for astronomy. */
export function sunAt(hour: number): { dir: [number, number, number]; day: number; dusk: number } {
  const lat = (12.99 * Math.PI) / 180, dec = (-23.4 * Math.PI) / 180, h = ((hour - 12.3) * 15 * Math.PI) / 180
  const up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h)
  const east = -Math.cos(dec) * Math.sin(h), south = -(Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(h))
  const day = Math.min(1, Math.max(0, (up + 0.02) / 0.3)), dusk = Math.max(0, 1 - Math.abs(up - 0.03) / 0.22)
  // Below the horizon the "sun" becomes a faint moon so that shapes keep a lit side.
  return up > 0.05 ? { dir: [east, up, south], day, dusk } : { dir: [0.35, 0.75, 0.55], day, dusk }
}
