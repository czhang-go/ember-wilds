import type { IceReport, JoinMode } from './ice'
import { desktopHost } from './device'
import { worlds, readSave, type Save } from './saves'
import { normalizeCode, roomLink } from './roomCode'
import type { Game } from './simulation'
import type { Room } from './room'
import { playerTag } from './playerName'
import { roster, heroes, type Hero } from './heroes'
import { en, tr } from './i18n'
import './lobby.css'

const t = (zh: string, eng: string) => (en ? eng : zh)
function pathName(path?: string) {
  if (path === 'relay') return t('中继', 'Relay')
  if (path === 'v6') return 'IPv6 ' + t('直连', 'direct')
  if (path === 'v4') return 'IPv4 ' + t('直连', 'direct')
  if (path === 'mapped') return t('映射地址直连', 'Mapped direct')
  return path ? t('直连', 'Direct') : ''
}
function diagnostics(r: IceReport) {
  const types = (set: Set<string>) =>
    [
      set.has('host') ? t('设备地址', 'Host') : '',
      set.has('mdns') ? 'mDNS (.local)' : '',
      set.has('IPv4') ? 'IPv4' : '',
      set.has('IPv6') ? 'IPv6' : '',
      set.has('srflx') ? t('映射地址', 'Mapped') : '',
      set.has('relay') ? t('中继', 'Relay') : '',
    ]
      .filter(Boolean)
      .join(' / ') || '—'
  return [
    r.mode === 'public'
      ? t('仅公网直连', 'Public only')
      : r.mode === 'lan'
        ? t('同网优先', 'Same Wi-Fi')
        : t('自动连接', 'Auto'),
    t('本机地址类型 ', 'This device · ') + types(r.local),
    t('对方地址类型 ', 'Other device · ') + types(r.remote),
    r.sameIPv4 === undefined
      ? t('公网 IPv4 无法比较', 'Public IPv4 unknown')
      : r.sameIPv4
        ? t('公网 IPv4 相同', 'Same public IPv4')
        : t('公网 IPv4 不同', 'Different public IPv4'),
    t('数据通道 ', 'Game link · ') +
      (r.open
        ? t('已连通', 'Open')
        : r.answered
          ? t('已收到回应，未连通', 'Peer found, not open')
          : t('等待连接', 'Waiting')),
    r.queued ? t('已暂存提前到达的地址 ', 'Early addresses buffered · ') + r.queued : '',
  ]
    .filter(Boolean)
    .join('\n')
}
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
      : t('普通房 2–4 人 · 电脑专用房最多 8 人', '2–4 players · Up to 8 with a host PC'),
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
  const reports: IceReport[] = []
  const summary = () => reports.map(diagnostics).join('\n\n')
  function codeError(e: unknown) {
    if (!current()) return
    const reason = e instanceof Error ? e.message : 'service'
    if (reason === 'cancel') return
    reset()
    const input = dlg.querySelector<HTMLInputElement>('#room-input')
    if (input && lastCode) input.value = lastCode
    if (reports.length) {
      const log = el('small', summary())
      log.className = 'ice-log'
      input?.closest('.join-code-row')?.after(log)
      const last = reports.at(-1)!
      const select = dlg.querySelector<HTMLSelectElement>('#join-mode')
      if (select) select.value = reports[0].mode
      if (last.mode === 'public' && !last.open && last.sameIPv4)
        log.textContent +=
          '\n' +
          t(
            '共享公网地址，路由器可能不支持 NAT 回环。请改用同一 Wi-Fi 优先。',
            'Same public IP. The router may block loopback. Try same Wi-Fi first.',
          )
      else if (
        last.mode === 'public' &&
        [last.local, last.remote].some((s) => !s.has('IPv4') && !s.has('IPv6'))
      )
        log.textContent +=
          '\n' + t('未发现双方可用的公网地址，请改用自动连接。', 'Missing public address. Try Auto.')
      else if (reports.some((r) => r.answered && !r.open))
        log.textContent +=
          '\n' +
          t(
            '同一 Wi-Fi 下请检查电脑浏览器的本地网络权限，并确认路由器允许设备互访。',
            'On the same Wi-Fi, check local network access on the PC and whether devices can reach each other.',
          )
      log.scrollIntoView({ block: 'center' })
    }
    const errors: Record<string, string> = {
      duplicate: t(
        '这个角色已在线。刚断线请稍等几秒再加入。',
        'Already in the game. Wait a few seconds and try again.',
      ),
      save: t('存档无法载入，请检查版本。', 'Can’t load this save.'),
      secure: t(
        '专用房需要 HTTPS，请用电脑复制的房间链接打开。',
        'Open the HTTPS room link from the host.',
      ),
      path: t(
        '房主已回应，但网络未连通。请两台设备使用同一非访客 Wi-Fi，或切换手机网络。',
        'Host found. Try the same home Wi-Fi or switch phone networks.',
      ),
      storage: t('无法保存角色身份，请允许网站存储数据。', 'Allow site storage to keep your hero.'),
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
      if (desktopHost) {
        const limit = el('select')
        limit.id = 'capacity'
        limit.setAttribute('aria-label', t('专用房人数上限', 'Host player limit'))
        for (const n of [4, 6, 8])
          el(
            'option',
            t('专用房 · 最多 ' + n + ' 人', 'Host only · Up to ' + n + ' players'),
            limit,
          ).value = String(n)
        limit.value = '8'
        async function host(file?: Save) {
          if (!current()) return
          busyCode()
          try {
            await room.makeCode(true, Number(limit.value), file)
            if (current()) created()
          } catch (e) {
            codeError(e)
          }
        }
        button('dedicated', t('创建专用房间', 'Host only'), () => void host())
        el(
          'small',
          t(
            '本机只负责运行世界。每天自动保存，玩家用原浏览器和当前房间码找回角色。',
            'This PC runs the world. Saves each game day. Rejoin with the same browser and the current code.',
          ),
        )
        const saved = el('details')
        el('summary', t('继续游戏 · 导入存档', 'Load game or import'), saved)
        const list = el('div', '', saved)
        saved.ontoggle = async () => {
          if (!saved.open) return
          try {
            const all = await worlds()
            list.replaceChildren()
            if (!all.length) el('small', t('本机暂无存档', 'No games saved here'), list)
            for (const file of all) {
              const b = el(
                'button',
                new Date(file.date).toLocaleString() +
                  ' · ' +
                  file.data.capacity +
                  t(' 人', ' players') +
                  ' · ' +
                  Math.floor(file.data.time / 60) +
                  t(' 分钟', ' min'),
                list,
              )
              b.onclick = () => void host(file)
            }
          } catch {
            list.textContent = t('无法读取本地存档', 'Can’t read saves')
          }
        }
        const label = el(
          'label',
          t(
            '只导入自己的备份。再次保存将更新同一世界。',
            'Use your own backup. Saving updates this world.',
          ),
          saved,
        )
        const file = el('input', '', label)
        file.type = 'file'
        file.accept = '.json'
        file.onchange = async () => {
          const f = file.files?.[0]
          if (!f) return
          try {
            if (f.size > 8000000) throw Error()
            await host(readSave(await f.text()))
          } catch {
            msg.textContent = t('存档损坏或版本不匹配', 'Bad save or wrong version')
          }
        }
      }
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
      const pref = el('label')
      pref.append(t('加入方式', 'Connection'))
      const mode = el('select', '', pref)
      mode.id = 'join-mode'
      el('option', t('自动连接', 'Auto'), mode).value = 'auto'
      el(
        'option',
        t('同一 Wi-Fi 优先，失败后自动尝试外网', 'Same Wi-Fi first, then online'),
        mode,
      ).value = 'lan'
      el('option', t('仅尝试公网直连（不用中继）', 'Public direct only (no relay)'), mode).value =
        'public'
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
        const log = el('small')
        log.className = 'ice-log'
        progress.setAttribute('role', 'status')
        try {
          await room.joinCode(
            code,
            selected,
            (phase) => {
              progress.textContent = {
                service: t('连接房间码服务…', 'Reaching room service…'),
                connecting: t('正在寻找房主并建立连接…', 'Connecting to the host…'),
                reverse: t('正在尝试双向连接…', 'Trying both ways…'),
                path: t('房主已回应，正在测试连接…', 'Host found. Checking the link…'),
                retry: t('首次连接未成功，正在自动重试一次…', 'Trying again…'),
                identity: t('正在验证本机的角色身份…', 'Checking your hero…'),
                admitting: t('已连上，等待房主确认…', 'Waiting for the host…'),
                sync: t('已入队，正在同步地图…', 'Loading the map…'),
              }[phase]
            },
            mode.value as JoinMode,
            (report) => {
              if (!reports.includes(report)) reports.push(report)
              log.textContent = summary()
            },
          )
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
    el('small', t('房间码', 'Room code') + (room.dedicated ? '' : ' · ' + party.length + '/4'), panel)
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
      party.length >= game.raw().capacity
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
    const url = roomLink(location.href, code)
    const share = button('copy-room-link', t('复制加入链接', 'Copy join link'), async () => {
      try {
        await navigator.clipboard.writeText(url)
        share.textContent = t('已复制加入链接', 'Link copied')
      } catch {
        const input = el('input', '', panel)
        input.readOnly = true
        input.value = url
        input.select()
        share.disabled = true
      }
    })
    panel.append(share)
    if (room.dedicated) return
    const log = el('small')
    log.id = 'incoming-ice'
    log.className = 'ice-log'
    showIncoming(room)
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
    const tools = el('div')
    tools.className = 'host-tools'
    if (!game.raw().over) {
      const save = el('button', t('立即存档', 'Save now'), tools)
      save.id = 'save-world'
      save.onclick = async () => {
        save.disabled = true
        msg.textContent = (await room.save())
          ? t('已保存在本机', 'Saved on this PC')
          : t('保存失败，请导出备份', 'Save failed. Export a copy.')
        save.disabled = false
      }
      el('button', t('导出备份', 'Export'), tools).onclick = () => {
        const data = room.backup()
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
        a.download = 'ember-' + data.date + '.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
      }
      const pause = el('button', room.paused ? t('继续', 'Resume') : t('暂停', 'Pause'), tools)
      pause.onclick = () => {
        room.pause()
        pause.textContent = room.paused ? t('继续', 'Resume') : t('暂停', 'Pause')
      }
    }
    showMetrics(room, game, performance.now(), 0, 0)
    const stop = button('leave', t('关闭专用房间', 'Close room'), () => {
      stop.textContent = t('再次点击确认结束所有人的游戏', 'Tap again to end the game for everyone')
      stop.onclick = async () => {
        stop.disabled = true
        if (!game.raw().over && !(await room.save())) {
          msg.textContent = t('保存失败，请先导出备份。', 'Save failed. Export a copy first.')
          stop.textContent = t('不保存，直接关闭', 'Close without saving')
          stop.disabled = false
          stop.onclick = exit
        } else exit()
      }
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
  if (room.guestPath) el('small', pathName(room.guestPath), info)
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

export function showIncoming(room: Room) {
  const log = document.getElementById('incoming-ice')
  if (!log) return
  log.textContent = room.latest
    ? t('最近一次加入请求', 'Last join request') + ' · ' + diagnostics(room.latest)
    : t('等待加入请求…', 'Waiting for a player…')
}
export function showMetrics(room: Room, game: Game, now: number, step: number, hz: number) {
  const panel = document.getElementById('server-stats')
  if (!panel) return
  const s = game.raw()
  const status = s.over
    ? t('游戏结束', 'Game over')
    : room.paused
      ? t('主机已暂停', 'Paused by host')
      : !s.party.length
        ? t('等待玩家 · 已暂停', 'Waiting · Paused')
        : t('第 ' + s.day + ' 天', 'Day ' + s.day)
  panel.replaceChildren()
  const title = document.createElement('b')
  title.textContent =
    status +
    ' · ' +
    s.party.length +
    '/' +
    s.capacity +
    ' · ' +
    t('营火 ', 'Fire ') +
    Math.ceil(Math.max(0, s.base.hp)) +
    '/' +
    s.base.max
  const cost = document.createElement('p')
  cost.textContent =
    t('房主模拟 ', 'Host ') + hz + ' Hz · ' + t('每帧平均计算 ', 'Avg. step ') + step.toFixed(2) + ' ms'
  const { savedAt, saveFailed, upload } = room.status
  const line = document.createElement('p')
  line.textContent =
    t('游戏上传 ', 'Game upload ') +
    upload.toFixed(2) +
    ' Mbps · ' +
    (saveFailed
      ? t('存档失败', 'Save failed')
      : savedAt
        ? t('已存档 ', 'Saved ') + new Date(savedAt).toLocaleTimeString()
        : t('尚未存档', 'Not saved yet'))
  panel.append(title, cost, line)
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
    const path = room.path(player.seat)
    row([
      playerTag(player) + (path ? ' · ' + pathName(path) : ''),
      String(m?.fps ?? '—'),
      String(m?.ping ?? '—'),
      String(m?.jitter ?? '—'),
    ])
  }
  panel.append(table)
  if (room.latest) {
    const log = document.createElement('small')
    log.className = 'ice-log'
    log.textContent = t('最近一次加入请求', 'Last join request') + ' · ' + diagnostics(room.latest)
    panel.append(log)
  }
}
