import { relayServers } from './relay'
let cached: RTCIceServer[] = []
let refreshAt = 0
let pending: Promise<RTCIceServer[]> | undefined
export function cloudRelay() {
  if (Date.now() < refreshAt) return Promise.resolve(cached)
  return (pending ??= load().finally(() => {
    pending = undefined
  }))
}
async function load() {
  try {
    const r = await fetch('/api/turn', {
      method: 'POST',
      headers: { 'X-Ember-Game': '1' },
      mode: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    })
    if (r.ok) {
      const servers = relayServers(await r.json())
      if (servers.length) {
        cached = servers
        refreshAt = Date.now() + 50 * 60000
        return cached
      }
    }
  } catch {
    /* Static builds and offline games keep the original ICE configuration. */
  }
  cached = []
  refreshAt = Date.now() + 30000
  return cached
}
export async function route(pc: RTCPeerConnection) {
  const stats = await pc.getStats()
  let selected
  stats.forEach((s) => {
    if (s.type === 'transport' && s.selectedCandidatePairId)
      selected = stats.get(s.selectedCandidatePairId)
  })
  if (!selected)
    stats.forEach((s) => {
      if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') selected = s
    })
  const pair = selected as { localCandidateId: string; remoteCandidateId: string } | undefined
  if (!pair) return
  const endpoints = [stats.get(pair.localCandidateId), stats.get(pair.remoteCandidateId)]
  const types = endpoints.map((x) => x?.candidateType)
  if (types.includes('relay')) return 'relay'
  if (types.every(Boolean)) {
    const address = endpoints[1]?.address ?? endpoints[1]?.ip
    if (typeof address === 'string' && address.includes(':')) return 'v6'
    if (types.includes('srflx')) return 'mapped'
    if (typeof address === 'string' && address.includes('.'))
      return address.endsWith('.local') ? 'direct' : 'v4'
    return 'direct'
  }
}
