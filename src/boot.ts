import { initLanguage, en } from './i18n'
import { mobile, protectGameViewport } from './device'
if (mobile) protectGameViewport()
initLanguage()
const boot = document.getElementById('boot')!
const meter = boot.querySelector('progress')!
const note = boot.querySelector('span')!
const amount = boot.querySelector('output')!
boot.querySelector('h1')!.textContent = en ? 'Ember Wilds' : '余烬荒野'
meter.setAttribute('aria-label', en ? 'Loading' : '加载')
function step(value: number, zh: string, english: string) {
  meter.value = value
  note.textContent = en ? english : zh
  amount.textContent = value + '%'
}
async function start() {
  try {
    step(5, '加载游戏', 'Loading game')
    const game = await import('./main')
    step(18, '准备地图', 'Getting the map ready')
    await game.begin(step)
    step(100, '准备好了', 'Ready')
    requestAnimationFrame(() => boot.remove())
  } catch (error) {
    console.error(error)
    note.textContent = en
      ? 'Could not start. Check your browser and connection.'
      : '启动失败，请检查网络和浏览器的 3D 支持。'
    const retry = boot.querySelector('button')!
    retry.textContent = en ? 'Try again' : '重试'
    retry.hidden = false
    retry.onclick = () => location.reload()
  }
}
void start()
