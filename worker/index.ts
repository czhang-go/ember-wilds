import { relayServers } from '../src/relay'
type Env = {
  TURN_KEY_ID?: string
  TURN_KEY_API_TOKEN?: string
  TURN_LIMIT: { limit(input: { key: string }): Promise<{ success: boolean }> }
}
const headers = { 'Cache-Control': 'private, no-store', 'Cross-Origin-Resource-Policy': 'same-origin' }
const reject = (status: number) => new Response(null, { status, headers })
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    if (url.pathname !== '/api/turn') return reject(404)
    if (request.method !== 'POST') return reject(405)
    if (request.headers.get('Origin') !== url.origin || request.headers.get('X-Ember-Game') !== '1')
      return reject(403)
    const { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token } = env
    if (!id || !token) return reject(503)
    try {
      const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
      if (!(await env.TURN_LIMIT.limit({ key: ip })).success) return reject(429)
      const response = await fetch(
        'https://rtc.live.cloudflare.com/v1/turn/keys/' +
          encodeURIComponent(id) +
          '/credentials/generate-ice-servers',
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(4000),
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttl: 7200 }),
        },
      )
      if (!response.ok) return reject(502)
      const iceServers = relayServers(await response.json())
      if (!iceServers.length) return reject(502)
      return Response.json({ iceServers }, { headers })
    } catch {
      return reject(502)
    }
  },
}
