import { en } from './i18n'
import { mobile } from './device'
import type { Snapshot } from './simulation'

export function monitor(stress: number) {
  const panel = document.createElement('pre')
  panel.id = 'metrics'
  panel.style.cssText =
    'position:fixed;top:35%;left:2%;pointer-events:none;color:#bdfbce;background:#082128ed;padding:12px;border:1px solid #769985;border-radius:10px;font:13px/1.65 monospace'
  document.body.append(panel)
  panel.hidden = !stress
  const frames: number[] = []
  let duration = 0,
    sim = 0,
    render = 0
  function reset() {
    frames.length = 0
    duration = sim = render = 0
  }
  function toggle() {
    panel.hidden = !panel.hidden
    reset()
  }
  function sample(
    dt: number,
    logic: number,
    drawing: number,
    s: Snapshot,
    info: { calls: number; triangles: number },
    gap?: number,
  ) {
    if (panel.hidden || dt <= 0) return
    duration += dt
    frames.push(dt)
    sim += logic
    render += drawing
    if (duration < 700) return
    const n = frames.length
    const p95 = frames.sort((a, b) => a - b)[Math.ceil(n * 0.95) - 1]
    panel.textContent = [
      (en
        ? stress
          ? 'Test · ' + stress + ' enemies'
          : 'Game stats'
        : stress
          ? '压力测试 · ' + stress + ' 敌人'
          : '运行性能') + (mobile ? '' : en ? '    P Hide' : '    P 收起'),
      ...(gap === undefined ? [] : [(en ? 'Host updates · gap ' : '房主同步间隔 ') + gap + ' ms']),
      ((1000 * n) / duration).toFixed(1) + ' FPS   P95 ' + p95.toFixed(1) + ' ms',
      (en ? 'Game ' : '模拟 ') +
        (sim / n).toFixed(2) +
        (en ? ' ms   Draw ' : ' ms   绘制 ') +
        (render / n).toFixed(2) +
        ' ms',
      (en ? 'Items ' : '实体 ') +
        s.entities +
        (en ? '   Enemies ' : '   敌人 ') +
        s.mobs.filter((m) => m.type !== '鹿').length +
        (en ? '   Built ' : '   建筑 ') +
        s.builds.length,
      (en ? 'Shots ' : '投射物 ') +
        (s.p.bolts.length + s.p.spines.length + s.p.fireballs.length) +
        (en ? '   Team ' : '   伙伴 ') +
        s.helpers.length,
      (en ? 'Draws ' : '绘制调用 ') +
        info.calls +
        (en ? '   Triangles ' : '   三角形 ') +
        (info.triangles / 1000).toFixed(1) +
        'k',
    ].join('\n')
    reset()
  }
  return {
    toggle,
    sample,
    clearText: () => {
      panel.textContent = ''
    },
  }
}
