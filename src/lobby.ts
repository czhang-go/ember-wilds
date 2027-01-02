import { normalizeCode } from './roomCode'
import type { Game } from './simulation'
import type { Room } from './room'
import { playerTag } from './playerName'
import { roster, heroes, type Hero } from './heroes'
import { en, tr } from './i18n'
import './lobby.css'

const t = (zh: string, eng: string) => (en ? eng : zh)
export const partyLabel = () => t('好友联机', 'Play with friends')
export function lobby(
  room: Room,
  game: Game,
  initial: boolean,
  selected: Hero,
  invite: string,
  created: () => void,
  back: () => void,
  exit: () => void,
) {
  const dlg = document.querySelector('dialog')!
  const info = dlg.querySelector<HTMLElement>('#info')!
  const box = dlg.querySelector<HTMLElement>('#items')!
  const msg = dlg.querySelector<HTMLElement>('#msg')!
  box.replaceChildren()
  dlg.scrollTop = 0
  msg.textContent = ''
  msg.setAttribute('role', 'status')
  const { party, p } = game.read()
  dlg.querySelector('h2')!.textContent = partyLabel()
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', parent: HTMLElement = box) => {
    const node = document.createElement(tag)
    node.textContent = text
    parent.append(node)
    return node
  }
  function button(id: string, text: string, fn: () => void) {
    const b = el('button', text)
    b.id = id
    b.onclick = fn
    return b
  }
  info.replaceChildren()
  const heading = el(
    'b',
    room.connected
      ? party
          .map(
            (o) => playerTag(o) + ' ' + tr(heroes[o.hero].name) + (p === o ? t('（你）', ' (you)') : ''),
          )
          .join('   ·   ')
      : t('2–4 人合作守营', '2–4 players · Protect the fire'),
    info,
  )
  el(
    'small',
    t(
      '共守营火，各自拥有背包。阵亡失去个人全部金币，60 秒后回营复活。联机时菜单不会暂停，房主请保持网页在前台。',
      'Guard one fire. Each player has a bag. If you fall, you lose all your gold and return to camp in 60 seconds. Menus won’t pause play. Keep the host tab open and on screen.',
    ),
    info,
  )
  const warn = () =>
    el(
      'small',
      t(
        '链接和回码含网络地址，只与信任的朋友私下交换。每位朋友需要新链接，3 分钟内使用。',
        'Links and codes can show your network address. Share only with friends you trust. Use a new link for each friend within 3 minutes.',
      ),
    )
  const reset = () => {
    room.cancel()
    lobby(room, game, initial, selected, invite, created, back, exit)
  }
  function field(id: string, label: string, value = '', readOnly = false) {
    const text = el('label', label)
    const input = el('textarea', '', text)
    input.rows = 2
    input.id = id
    input.value = value
    input.readOnly = readOnly
    input.spellcheck = false
    input.autocapitalize = 'off'
    input.maxLength = 24000
    input.onfocus = () => input.select()
    if (readOnly)
      button('copy', t('复制', 'Copy'), async () => {
        input.focus()
        input.select()
        let ok = false
        try {
          await navigator.clipboard.writeText(value)
          ok = true
        } catch {
          try {
            ok = document.execCommand('copy')
          } catch {
            /* manual copy */
          }
        }
        msg.textContent = ok
          ? t('已复制', 'Copied!')
          : t('请长按选中文字，手动复制。', 'Select the text and copy it.')
      })
    return input
  }
  function waiting() {
    msg.textContent = ''
    box.replaceChildren()
    dlg.scrollTop = 0
    el('b', t('正在准备连接…', 'Getting ready…'))
  }
  function fail() {
    reset()
    msg.textContent = t(
      '连接失败。检查链接是否完整，或请房主重新邀请。也可以试试同一 Wi-Fi。',
      'Can’t connect. Check the link or ask for a new one. Try the same Wi-Fi.',
    )
  }
  function current() {
    return dlg.open && info.firstChild === heading && dlg.dataset.page === 'lobby'
  }
  if (!window.RTCPeerConnection || !window.CompressionStream || !window.DecompressionStream) {
    el('small', t('这个浏览器不支持直连，请更新浏览器。', 'Update your browser to play with friends.'))
    button('back', tr('返回'), back)
    return
  }
  if (initial) {
    const label = el('label', t('我的主角', 'My hero'))
    const select = el('select', '', label)
    for (const id of roster)
      el('option', tr(heroes[id].name) + ' · ' + tr(heroes[id].role), select).value = id
    select.value = selected
    select.onchange = () => (selected = select.value as Hero)
  }
  function hostForm() {
    const label = el(
      'label',
      t(
        '跨网络尝试直连 · 使用 STUN 和备用 TURN 中继',
        'Try other networks · Use STUN and TURN if needed',
      ),
    )
    const online = el('input', '', label)
    label.prepend(online)
    online.type = 'checkbox'
    online.checked = true
    online.id = 'online'
    button('invite', t('创建邀请链接', 'Make a link'), async () => {
      if (initial) game.chooseHero(selected)
      waiting()
      let url = ''
      try {
        url = await room.invite(online.checked)
      } catch {
        if (current()) fail()
        return
      }
      if (!current() || !room.waiting) return
      box.replaceChildren()
      if (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname))
        el(
          'small',
          t(
            '当前链接只能在这台设备上打开。跨设备请从局域网网址或已部署的网站创建邀请。',
            'This link only opens on this device. Use your Wi-Fi site or the live site to invite another device.',
          ),
        )
      field(
        'offer',
        t(
          '1　把链接发给一位朋友，保持本页打开。',
          '1　Send the link to one friend. Keep this page open.',
        ),
        url,
        true,
      )
      const answer = field(
        'answer',
        t('2　把朋友发回的连接码粘贴在这里。', '2　Paste the code your friend sends back.'),
      )
      const accept = button('accept', t('确认连接', 'Connect'), async () => {
        accept.disabled = true
        msg.textContent = t('正在连接…', 'Connecting…')
        try {
          await room.accept(answer.value)
        } catch {
          msg.textContent = t(
            '回码无效，请粘贴本次邀请对应的完整回码。',
            'Paste the full code for this link.',
          )
          accept.disabled = false
        }
      })
      button('reset', t('取消邀请', 'Cancel link'), reset)
      warn()
    })
  }
  function joinForm() {
    const offer = field('paste', t('收到邀请？在这里粘贴链接', 'Got a link? Paste it here.'), invite)
    el(
      'small',
      t('跨网络邀请会查询公网地址，必要时尝试中继。', 'Online links use STUN and may use a relay.'),
    )
    button('join', t('生成回码', 'Make my code'), async () => {
      waiting()
      let answer = ''
      try {
        answer = await room.reply(offer.value, selected)
      } catch {
        if (current()) fail()
        return
      }
      if (!current() || !room.waiting) return
      box.replaceChildren()
      field(
        'reply',
        t(
          '把回码发给房主。请留在本页，确认后自动进入。',
          'Send this code to the host. Stay here. You’ll join when the host connects.',
        ),
        answer,
        true,
      )
      button('reset', t('取消加入', 'Cancel'), reset)
      warn()
    })
  }
  let lastCode = ''
  function codeError(e: unknown) {
    if (!current()) return
    const reason = e instanceof Error ? e.message : 'service'
    if (reason === 'cancel') return
    reset()
    const input = dlg.querySelector<HTMLInputElement>('#room-input')
    if (input && lastCode) input.value = lastCode
    const errors: Record<string, string> = {
      missing: t('找不到房间，请核对网址和房间码。', 'Room not found. Check the site and code.'),
      full: t('房间已满，等有空位再试。', 'Room full. Try again later.'),
      host: t(
        '已连上房主，但没有收到入场确认。请房主保持游戏在前台。',
        'Host did not reply. Ask them to keep the game on screen.',
      ),
      timeout: t(
        '未能与房主建立连接。请房主保持游戏在前台，尝试同一 Wi-Fi 或切换网络。',
        'No link to host. Keep the host online and try the same Wi-Fi or another network.',
      ),
    }
    msg.textContent =
      errors[reason] ??
      t(
        '暂时连不上房间码服务，请稍后再试或使用邀请链接。',
        'Can’t reach the room service. Try again later or use a link.',
      )
  }
  function busyCode() {
    waiting()
    button('cancel-code', t('取消', 'Cancel'), reset)
  }
  function codeForm() {
    button('make-code', t('创建房间', 'Create room'), async () => {
      if (initial) game.chooseHero(selected)
      busyCode()
      try {
        await room.makeCode()
        if (current()) created()
      } catch (e) {
        codeError(e)
      }
    })
    if (initial) {
      button('dedicated', t('创建专用房间', 'Host only'), async () => {
        busyCode()
        try {
          await room.makeCode(true)
          if (current()) created()
        } catch (e) {
          codeError(e)
        }
      })
      el(
        'small',
        t(
          '这台设备只运行游戏和监控，最多 4 人从其他设备加入。',
          'This device runs the game and shows stats. Up to 4 players can join from other devices.',
        ),
      )
      const row = el('div')
      row.className = 'join-code-row'
      const input = el('input', '', row)
      input.id = 'room-input'
      input.setAttribute('aria-label', t('四位房间码', 'Room code'))
      input.placeholder = t('四位房间码', 'Code')
      input.maxLength = 4
      input.autocomplete = 'off'
      input.autocapitalize = 'characters'
      input.spellcheck = false
      input.enterKeyHint = 'go'
      input.oninput = () => {
        const upper = input.value.toUpperCase()
        if (upper !== input.value) input.value = upper
        msg.textContent = ''
      }
      const join = button('join-code', t('加入游戏', 'Join game'), async () => {
        const code = normalizeCode(input.value)
        if (!code) {
          msg.textContent = t(
            '请输入四位房间码，不含 I、O、0 和 1。',
            'Use 4 letters or numbers. No I, O, 0 or 1.',
          )
          input.focus()
          return
        }
        lastCode = code
        busyCode()
        const progress = box.querySelector('b')!
        progress.setAttribute('role', 'status')
        try {
          await room.joinCode(code, selected, (phase) => {
            progress.textContent = {
              service: t('连接房间码服务…', 'Reaching room service…'),
              connecting: t('正在寻找房主并建立连接…', 'Connecting to the host…'),
              path: t('房主已回应，正在测试连接…', 'Host found. Checking the link…'),
              retry: t('首次连接未成功，正在自动重试一次…', 'Trying again…'),
              admitting: t('已连上，等待房主确认…', 'Waiting for the host…'),
              sync: t('已入队，正在同步地图…', 'Loading the map…'),
            }[phase]
          })
        } catch (e) {
          codeError(e)
        }
      })
      row.append(join)
      input.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          join.click()
        }
      }
    }
    el(
      'small',
      t(
        '房间码使用 PeerJS 公共服务，优先直连，必要时尝试中继。仅与信任的朋友分享。',
        'Codes use PeerJS and may use a relay. Only share with friends you trust.',
      ),
    )
  }
  function showCode(code: string) {
    const panel = el('div')
    panel.className = 'code-card'
    el('small', t('房间码', 'Room code') + ' · ' + party.length + '/4', panel)
    const number = el('output', code, panel)
    number.id = 'room-code'
    const status = el(
      'small',
      room.restoring ? t('正在恢复原房间码…', 'Reconnecting the code…') : '',
      panel,
    )
    status.id = 'code-state'
    status.setAttribute('role', 'status')
    el(
      'small',
      party.length >= 4
        ? t('房间已满', 'Room full')
        : t(
            '朋友打开同一网址，在「好友联机」输入这个码即可加入。',
            'Friends can open this site, tap Play with friends and enter this code.',
          ),
      panel,
    )
    const copy = button('copy-code', t('复制房间码', 'Copy code'), async () => {
      try {
        await navigator.clipboard.writeText(code)
        copy.textContent = t('已复制', 'Copied!')
      } catch {
        const selection = window.getSelection()
        selection?.selectAllChildren(number)
        let ok = false
        try {
          ok = document.execCommand('copy')
        } catch {
          /* code stays selected */
        }
        copy.textContent = ok ? t('已复制', 'Copied!') : t('请长按房间码复制', 'Hold the code to copy')
      }
    })
    panel.append(copy)
    if (room.dedicated) return
    button('stop-code', t('关闭房间码', 'Turn off code'), () => {
      room.unlist()
      reset()
    })
    el(
      'small',
      t(
        '知道房间码的人都能加入。关闭房间码不会让队友掉线。',
        'Anyone with the code can join. Turning it off keeps your team in the game.',
      ),
    )
  }
  if (room.dedicated) {
    dlg.querySelector('h2')!.textContent = t('专用房间', 'Host only')
    info.replaceChildren()
    el(
      'small',
      t(
        '请保持此页在前台，电脑不要休眠。空房自动暂停。数据每秒更新，— 表示暂无数据。',
        'Keep this tab on screen and the computer awake. Empty rooms pause. Stats update each second. — means no data yet.',
      ),
      info,
    )
    if (room.code) showCode(room.code)
    else if (!game.raw().over) {
      const retry = button('restore', t('重新创建房间码', 'Get a new code'), async () => {
        retry.disabled = true
        try {
          await room.makeCode()
          created()
        } catch {
          retry.disabled = false
          msg.textContent = t('恢复失败，请重试', 'Try again')
        }
      })
    }
    el('div').id = 'server-stats'
    showMetrics(room, game, performance.now(), 0, 0)
    const stop = button('leave', t('关闭专用房间', 'Close room'), () => {
      stop.textContent = t('再次点击确认结束所有人的游戏', 'Tap again to end the game for everyone')
      stop.onclick = exit
    })
    return
  }
  if (initial && invite) joinForm()
  if (!room.guest && !invite) {
    if (room.code) showCode(room.code)
    else if (party.length < 4) codeForm()
    if (party.length < 4) {
      const more = el('details')
      more.id = 'manual'
      el('summary', t('使用邀请链接', 'Use a link'), more)
      hostForm()
      if (initial) joinForm()
      warn()
      while (more.nextSibling) more.append(more.nextSibling)
    }
  }
  if (initial && invite) warn()
  if (room.connected) {
    const leave = button(
      'leave',
      room.guest
        ? t('离开队伍', 'Leave game')
        : t('结束联机，继续单人游戏', 'End team play and keep playing alone'),
      () => {
        leave.textContent = t('再点一次确认离开', 'Tap again to leave')
        leave.onclick = exit
      },
    )
  }
  button(
    'back',
    initial
      ? tr('返回')
      : room.code && !room.connected
        ? t('先开始游戏', 'Start playing')
        : tr('继续游戏'),
    back,
  )
}

export function showMetrics(room: Room, game: Game, now: number, step: number, hz: number) {
  const panel = document.getElementById('server-stats')
  if (!panel) return
  const s = game.raw()
  const status = s.over
    ? t('游戏结束', 'Game over')
    : !s.party.length
      ? t('等待玩家 · 已暂停', 'Waiting · Paused')
      : t('第 ' + s.day + ' 天', 'Day ' + s.day)
  panel.replaceChildren()
  const title = document.createElement('b')
  title.textContent =
    status +
    ' · ' +
    s.party.length +
    '/4 · ' +
    t('营火 ', 'Fire ') +
    Math.ceil(Math.max(0, s.base.hp)) +
    '/' +
    s.base.max
  const cost = document.createElement('p')
  cost.textContent =
    t('房主模拟 ', 'Host ') + hz + ' Hz · ' + t('每帧平均计算 ', 'Avg. step ') + step.toFixed(2) + ' ms'
  panel.append(title, cost)
  const table = document.createElement('table')
  function row(values: string[], head = false) {
    const tr = table.insertRow()
    for (const value of values) {
      const cell = document.createElement(head ? 'th' : 'td')
      cell.textContent = value
      tr.append(cell)
    }
  }
  row([t('玩家', 'Player'), 'FPS', 'Ping (ms)', t('抖动 (ms)', 'Jitter (ms)')], true)
  for (const player of s.party) {
    const m = room.metrics(player.seat, now)
    row([playerTag(player), String(m?.fps ?? '—'), String(m?.ping ?? '—'), String(m?.jitter ?? '—')])
  }
  panel.append(table)
}
