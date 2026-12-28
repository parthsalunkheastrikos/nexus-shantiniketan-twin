import { describe, expect, it } from 'vitest'
import { apiUrl, socketUrl } from '../server/urls'

describe('backend addresses', () => {
  it('stays on the page host when nothing is configured', () => {
    expect(apiUrl('/kpis', '')).toBe('/api/kpis')
    expect(socketUrl('', 'http://127.0.0.1:4180/staff?role=guard')).toBe('ws://127.0.0.1:4180/ws')
    expect(socketUrl('', 'https://twin.example:8443/')).toBe('wss://twin.example:8443/ws')
  })
  it('goes to the configured backend, with or without a trailing slash', () => {
    for (const base of ['https://api.example:8443', 'https://api.example:8443/']) {
      expect(apiUrl('/kpis?x=1', base)).toBe('https://api.example:8443/api/kpis?x=1')
      expect(socketUrl(base, 'https://twin.example:8443/')).toBe('wss://api.example:8443/ws')
    }
  })
})
