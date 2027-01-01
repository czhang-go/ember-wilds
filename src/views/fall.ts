import type * as T from 'three'
import type { Fallen } from '../ecs'
import { clamp } from '../math'

function smooth(t: number) {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

// Use simulation age so pausing and changing the game speed affect the entire fall.
export function fallMotion({ mob, age, duration }: Fallen) {
  const side = Math.sin(mob.home.x * 1.7 + mob.home.y) > 0 ? 1 : -1
  const impact = mob.type === '苔灯蛾' ? 0.82 : duration * 0.29
  const phase = Math.min(1, age / impact)
  const recoil = Math.sin(Math.PI * Math.min(1, phase * 2.5))
  const drop = smooth((phase - 0.16) / 0.84)
  const fold = smooth((phase - 0.08) / 0.65)
  const after = age - impact
  const bounce = after > 0 ? Math.sin(Math.PI * Math.min(1, after / 0.19)) : 0
  const fade = smooth((age / duration - 0.62) / 0.38)
  return { side, phase, after, drop, fold, recoil, bounce, fade }
}
export type FallMotion = ReturnType<typeof fallMotion>

// A screen-door fade keeps parts in the original opaque batches and fades the shadow too.
export const fadeShader: T.Material['onBeforeCompile'] = (shader) => {
  shader.vertexShader =
    'attribute float instanceFade; varying float vFade;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vFade=instanceFade;',
    )
  shader.fragmentShader =
    'varying float vFade;\n' +
    shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#include <alphatest_fragment>
   if(vFade>0.){
     float threshold=fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
     if(threshold<vFade)discard;
   }`,
    )
}
