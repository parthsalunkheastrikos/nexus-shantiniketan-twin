/** Where the backend is. Empty values mean "the same host as the page" (local demo and dev proxy). */
const API: string = import.meta.env.VITE_API_URL ?? ''
const SOCKET: string = import.meta.env.VITE_SOCKET_URL ?? ''

export const apiUrl = (path: string, base = API) => `${base.replace(/\/+$/, '')}/api${path}`

export function socketUrl(base = SOCKET, page = location.href) {
  const url = new URL('/ws', base || page)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}
