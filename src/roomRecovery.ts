import type { Peer } from 'peerjs'

// Recover only the directory socket. Destroying the Peer would close every
// already-admitted player's DataChannel along with it.
export function keepListing(peer: Peer, changed: (retrying: boolean) => void, lost: () => void) {
  const delays = [750, 1500, 3000, 6000]
  let stopped = false,
    attempt = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(timer)
    peer.off('open', opened)
    peer.off('disconnected', disconnected)
    peer.off('close', failed)
    peer.disconnect()
  }
  function failed() {
    if (stopped) return
    stop()
    lost()
  }
  function opened() {
    if (stopped) return
    clearTimeout(timer)
    attempt = 0
    changed(false)
  }
  function disconnected() {
    if (stopped) return
    clearTimeout(timer)
    if (peer.destroyed || attempt >= delays.length) return failed()
    if (!attempt) changed(true)
    timer = setTimeout(() => {
      if (stopped) return
      if (peer.open) return opened()
      try {
        // A silent socket must not leave the lobby in 'reconnecting' forever.
        timer = setTimeout(() => peer.disconnect(), 8000)
        peer.reconnect()
      } catch {
        disconnected()
      }
    }, delays[attempt++])
  }
  peer.on('open', opened)
  peer.on('disconnected', disconnected)
  peer.on('close', failed)
  if (peer.disconnected) disconnected()
  return stop
}

export type JoinStage =
  'service' | 'connecting' | 'path' | 'reverse' | 'retry' | 'admitting' | 'identity' | 'sync'
export async function retryJoin<T>(
  signal: AbortSignal,
  stage: (s: JoinStage) => void,
  join: () => Promise<T>,
) {
  if (signal.aborted) throw Error('cancel')
  try {
    return await join()
  } catch (error) {
    if (signal.aborted) throw Error('cancel')
    if (!(error instanceof Error) || !['service', 'timeout', 'path', 'missing'].includes(error.message))
      throw error
  }
  // Retry only before a hero was sent. Once admitted, the slot belongs to
  // this channel and a second connection could create a duplicate player.
  stage('retry')
  await new Promise<void>((resolve, reject) => {
    function abort() {
      clearTimeout(timer)
      reject(Error('cancel'))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, 1500)
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
  })
  return join()
}
