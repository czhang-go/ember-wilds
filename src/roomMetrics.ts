// Measure on one clock. Jitter is the smoothed change between consecutive RTTs.
export class LinkMetrics {
  private sent = -Infinity
  private received = -Infinity
  private pending = false
  private fps = 0
  private ping = 0
  private jitter?: number
  probe(now: number) {
    if (now - this.sent < (this.pending ? 5000 : 1000)) return
    this.pending = true
    this.sent = now
    return JSON.stringify(['probe', now])
  }
  reply(stamp: unknown, fps: unknown, now: number) {
    if (
      !this.pending ||
      stamp !== this.sent ||
      typeof fps !== 'number' ||
      !Number.isInteger(fps) ||
      fps < 0 ||
      fps > 1000
    )
      return
    this.pending = false
    const ping = now - this.sent
    const change = Math.abs(ping - this.ping)
    this.jitter =
      now - this.received > 3500
        ? undefined
        : this.jitter === undefined
          ? change
          : this.jitter * 0.8 + change * 0.2
    this.ping = ping
    this.received = now
    this.fps = fps
  }
  read(now: number) {
    if (now - this.received > 3500) return
    return {
      fps: this.fps,
      ping: Math.round(this.ping),
      jitter: this.jitter === undefined ? undefined : Math.round(this.jitter),
    }
  }
}
