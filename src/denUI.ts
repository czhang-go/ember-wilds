import {mobile} from './device'
import { en, tr } from './i18n'
import { meter, perfectZone } from './den'
import type { Game, Snapshot } from './simulation'

export function denUI(game: Game) {
  const exit = document.createElement('button')
  exit.id = 'den-exit'
  exit.hidden = true
  exit.textContent = en ? 'Leave' : '离开副本'
  exit.onclick = () => game.gateAction('leave')
  const pad = document.createElement('section')
  pad.id = 'capture'
  pad.hidden = true
  pad.innerHTML =
    '<strong></strong><div class="timing"><i></i><b></b></div><button id="throw"></button><button id="feed"></button>'
  const note = pad.querySelector('strong')!,
    pointer = pad.querySelector('b')!
  pad.querySelector('i')!.style.width = perfectZone * 200 + '%'
  const toss = pad.querySelector<HTMLButtonElement>('#throw')!,
    feed = pad.querySelector<HTMLButtonElement>('#feed')!
  toss.textContent = mobile?(en?'Throw':'投星球'):en ? 'Throw · Space' : '投星球 · 空格'
  let shown = 0
  toss.onclick = () => game.gateAction('throw', shown)
  feed.onclick = () => game.gateAction('feed')
  document.body.append(exit, pad)
  return (s: Snapshot) => {
    const v = s.visit
    exit.hidden = !v?.den || s.over
    exit.disabled = !!v?.ball
    pad.hidden = !v?.species || s.over
    document.body.classList.toggle('in-den', !exit.hidden)
    document.body.classList.toggle('catching', !pad.hidden)
    if (!v?.species || v.ready === undefined) return
    shown = v.age
    const b = v.ball
    pointer.style.left = 100 * (b ? b.mark : meter(shown - v.ready)) + '%'
    const escaped = b && !b.won && shown - b.at > 1.54
    const hint = escaped
      ? en
        ? 'It jumped out!'
        : '挣脱了！'
      : b
        ? b.perfect
          ? en
            ? 'Perfect!'
            : '完美投球！'
          : en
            ? 'Hold on…'
            : '摇晃中…'
        : v.fed
          ? en
            ? 'Fed · Better odds'
            : '已喂肉 · 捕获率提高'
          : v.misses
            ? en
              ? 'Feed meat to help'
              : '挣脱了 · 可喂肉提高成功率'
            : en
              ? 'Aim for gold'
              : '对准金色区域投球'
    const msg = tr(v.species) + ' · ' + hint
    if (note.textContent !== msg) note.textContent = msg
    toss.disabled = !!b
    feed.hidden = !v.misses
    feed.disabled = !!b || !!v.fed || !s.bag[3]
    const label = (en ? 'Feed 1 · Have ' : '喂 1 肉 · 持有 ') + s.bag[3]
    if (feed.textContent !== label) feed.textContent = label
  }
}
