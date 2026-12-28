import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, UnsignedByteType } from 'three'

/** All shop and room names in one single-channel texture, so every sign in a level is one draw call. */
export interface Glyphs { /** width / height of the drawn text box */ aspect: number; uv: [number, number, number, number] }

const FONT = 74, PAD = 9, ROW = 98, WIDTH = 4096
const LATIN = `600 ${FONT}px "Anek Latin Variable"`, KANNADA = `600 ${FONT * 0.92}px "Anek Kannada Variable"`

export class SignAtlas {
  readonly texture: CanvasTexture
  private map = new Map<string, Glyphs>()
  private canvas = document.createElement('canvas')
  private ctx: CanvasRenderingContext2D

  constructor(latin: string[], kannada: string[]) {
    this.ctx = this.canvas.getContext('2d')!
    const jobs = [...new Set(latin)].map((t) => ({ t, font: LATIN })).concat([...new Set(kannada)].map((t) => ({ t, font: KANNADA })))
    const sized = jobs.map((j) => { this.ctx.font = j.font; return { ...j, w: Math.min(WIDTH, Math.ceil(this.ctx.measureText(j.t).width) + PAD * 2) } }).sort((a, b) => b.w - a.w)
    // Shelf packing: rows of equal height, first row with room wins.
    const rows: number[] = []
    const placed = sized.map((j) => {
      let r = rows.findIndex((x) => x + j.w <= WIDTH)
      if (r < 0) { rows.push(0); r = rows.length - 1 }
      const x = rows[r]
      rows[r] += j.w
      return { ...j, x, y: r * ROW }
    })
    const height = 2 ** Math.ceil(Math.log2(rows.length * ROW))
    this.canvas.width = WIDTH
    this.canvas.height = height
    const c = this.ctx
    c.fillStyle = '#000'
    c.fillRect(0, 0, WIDTH, height)
    c.fillStyle = '#fff'
    c.textBaseline = 'middle'
    for (const j of placed) {
      c.font = j.font
      c.fillText(j.t, j.x + PAD, j.y + ROW / 2 + 5)
      this.map.set(j.t, { aspect: j.w / ROW, uv: [j.x / WIDTH, 1 - (j.y + ROW) / height, (j.x + j.w) / WIDTH, 1 - j.y / height] })
    }
    this.texture = new CanvasTexture(this.canvas)
    this.texture.format = RedFormat
    this.texture.type = UnsignedByteType
    this.texture.minFilter = LinearMipmapLinearFilter
    this.texture.magFilter = LinearFilter
    this.texture.anisotropy = 8
    this.texture.generateMipmaps = true
  }
  get(text: string) { return this.map.get(text) }
  aspect = (text: string) => this.map.get(text)?.aspect ?? text.length * 0.55
  /** Text height as a share of the atlas row; lets callers size letters rather than boxes. */
  static readonly BOX = ROW / FONT
}

export async function loadFonts() {
  await Promise.all([
    document.fonts.load(LATIN, 'Nexus'), document.fonts.load(KANNADA, 'ನೆಕ್ಸಸ್'),
    document.fonts.load('400 16px "Anek Latin Variable"', 'Nexus'),
  ])
}
