// Signalling only. The host stamps the sender's actual seat, never a supplied ID.
// Guests opt in first, so older clients never receive text instead of a snapshot.
export type VoiceOp = 'join' | 'leave' | 'offer' | 'answer' | 'retry'
export type VoiceHandler = (from: number, op: VoiceOp, data: string, online: boolean) => void
export const prefix = '["voice",'
export function voiceBus(write: (seat: number, data: string) => void) {
  const members = new Map<number, boolean>()
  let self = 1
  let handler: VoiceHandler | undefined
  function deliver(to: number, from: number, op: VoiceOp, data = '', online = true) {
    if (to === 1) handler?.(from, op, data, online)
    else write(to, JSON.stringify(['voice', from, op, data, online]))
  }
  function leave(id: number) {
    if (!members.delete(id)) return
    for (const other of members.keys()) deliver(other, id, 'leave')
  }
  function route(from: number, to: number, op: VoiceOp, data: string, online: boolean) {
    if (op === 'leave') return leave(from)
    if (op === 'join') {
      if (members.has(from)) return
      members.set(from, online)
      for (const [other, canUseStun] of members)
        if (other !== from) {
          deliver(from, other, 'join', '', online && canUseStun)
          deliver(other, from, 'join', '', online && canUseStun)
        }
    } else if (from !== to && members.has(from) && members.has(to)) deliver(to, from, op, data)
  }
  function send(to: number, op: VoiceOp, data = '') {
    if (self === 1) route(1, to, op, data, true)
    else write(1, JSON.stringify(['voice', to, op, data]))
  }
  function stop() {
    if (handler) send(1, 'leave')
    handler = undefined
  }
  return {
    start(seat: number, receive: VoiceHandler) {
      self = seat
      handler = receive
      send(1, 'join')
    },
    send,
    stop,
    leave,
    reset() {
      handler = undefined
      self = 1
      members.clear()
    },
    receive(from: number, text: string, online: boolean) {
      if (text.length > 16384) return
      try {
        const [tag, id, op, data, stun] = JSON.parse(text)
        if (tag !== 'voice' || !Number.isInteger(id) || id < 1 || id > 5 || typeof data !== 'string')
          return
        if (!['join', 'leave', 'retry', 'offer', 'answer'].includes(op)) return
        if (op === 'offer' || op === 'answer') {
          const media = data.match(/^m=.*$/gm)
          if (media?.length !== 1 || !media[0].startsWith('m=audio ')) return
        } else if (data) return
        if (from === 1) {
          if (id !== self) handler?.(id, op, data, stun === true)
        } else route(from, id, op, data, online)
      } catch {
        /* Invalid voice messages must never interrupt gameplay. */
      }
    },
  }
}
export type VoiceBus = ReturnType<typeof voiceBus>
