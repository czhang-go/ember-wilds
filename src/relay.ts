// Shared allowlist for the public response and the WebRTC client.
export function relayServers(body: unknown): RTCIceServer[] {
  const input = (body as { iceServers?: unknown })?.iceServers
  if (!Array.isArray(input)) return []
  const result: RTCIceServer[] = []
  for (const s of input) {
    if (
      typeof s?.username !== 'string' ||
      !s.username ||
      typeof s.credential !== 'string' ||
      !s.credential
    )
      continue
    const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(
      (u: unknown) =>
        typeof u === 'string' &&
        /^turns?:turn\.cloudflare\.com:(80|443|3478|5349)(\?transport=(udp|tcp))?$/.test(u),
    )
    if (urls.length) result.push({ urls, username: s.username, credential: s.credential })
  }
  return result
}
