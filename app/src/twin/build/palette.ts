import type { AreaKind, Category } from '../../data/types'

/** Model colours. Sampled or suggested in docs/research/visual-spec.md section 8, lightened where the model needs air. */
export const C = {
  plaster: '#f1ece4', cutLine: '#7d6b78', concrete: '#cdc8bf', concreteDark: '#a7a29a', timber: '#74482f',
  black: '#17151a', blackStone: '#2b272c', steel: '#b9bcc0', darkSteel: '#33363a', granite: '#aaa69f', graniteDark: '#4d494a',
  lime: '#b5d13c', green: '#5f8047', leaf: '#6f9150', hamleys: '#9e1b20', white: '#fbf9f5', cove: '#ffe2b0', screen: '#8fb7c9',
  asphalt: '#8f8d8f', deck: '#8d8b91', yellow: '#e0b43a', water: '#7fc4cf', door: '#8c8088', wood: '#b48a68', brand: '#5a0a5c',
  glass: '#dfeaea', redPipe: '#b4322b', rubber: '#221f23',
} as const

export const CATEGORY: Record<Category, { floor: string; label: string }> = {
  fashion: { floor: '#ead3cb', label: 'Fashion' },
  beauty: { floor: '#ecd0dc', label: 'Beauty' },
  jewellery: { floor: '#ebe0bd', label: 'Jewellery' },
  electronics: { floor: '#c9d8e2', label: 'Electronics' },
  food: { floor: '#ecd2b8', label: 'Food and drink' },
  anchor: { floor: '#e2d9cb', label: 'Anchor store' },
  entertainment: { floor: '#bfd8d3', label: 'Entertainment' },
  home: { floor: '#d0dcc0', label: 'Home' },
  services: { floor: '#d9d5da', label: 'Services' },
  kids: { floor: '#f0e08d', label: 'Kids' },
}

/** Procedural floor patterns drawn by the floor shader. */
export const FIN = { plain: 0, granite: 1, plank: 2, chequer: 3, polished: 4, hex: 5, epoxy: 6, tile: 7, marble: 8, turf: 9, water: 10, carpet: 11 } as const

export const AREA_FLOOR: Record<AreaKind, { color: string; fin: number }> = {
  passage: { color: '#cfcdcb', fin: FIN.granite },
  bridge: { color: '#cfcdcb', fin: FIN.granite },
  lobby: { color: '#d8d5d1', fin: FIN.granite },
  seating: { color: '#d9c8b2', fin: FIN.plank },
  steps: { color: '#8f8b88', fin: FIN.plain },
  toilet: { color: '#cfdde0', fin: FIN.tile },
  service: { color: '#d2cdcb', fin: FIN.plain },
  liftCore: { color: '#a39aa2', fin: FIN.plain },
  stair: { color: '#b9b0b4', fin: FIN.plain },
  escalator: { color: '#c9c4c0', fin: FIN.plain },
  atriumVoid: { color: '#ffffff', fin: FIN.plain },
  parking: { color: '#97959b', fin: FIN.epoxy },
  ramp: { color: '#8d8b91', fin: FIN.epoxy },
  outdoor: { color: '#d5d1cb', fin: FIN.granite },
  auditorium: { color: '#8d6f7b', fin: FIN.carpet },
  pool: { color: '#7fc4cf', fin: FIN.water },
  garden: { color: '#8fac6b', fin: FIN.turf },
  office: { color: '#d5d8d4', fin: FIN.plain },
}
