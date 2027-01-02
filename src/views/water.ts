import { quality } from '../quality'
import { landWidth, landDepth } from '../terrain'
import { mobile } from '../device'
import * as T from 'three'

// A lower-resolution mirrored camera supplies the reflected banks, trees and actors.
// Keep this pass off the main shadow map. Water colour comes from the same atlas as the map.
export class WaterView {
  private lastReflection = -1
  private mirror = new T.OrthographicCamera()
  private target = new T.WebGLRenderTarget(mobile ? 320 : 640, mobile ? 200 : 400, {
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })
  private reflections = { value: true }
  private time = { value: 0 }
  private surface: T.Mesh
  private up = new T.Vector3()
  private sky = new T.Color(0x91c6d7)
  constructor(scene: T.Scene, texture: T.Texture, mask: T.Texture) {
    const mat = new T.ShaderMaterial({
      uniforms: {
        bed: { value: texture },
        size: { value: new T.Vector2(landWidth, landDepth) },
        depthField: { value: mask },
        reflection: { value: this.target.texture },
        clock: this.time,
        reflections: this.reflections,
      },
      vertexShader: `
   varying vec2 mapUV;
   varying vec2 screenUV;
   void main(){
     mapUV=uv;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     screenUV=vec2(.5)+gl_Position.xy*vec2(.5,-.5);
   }`,
      fragmentShader: `
   varying vec2 mapUV;
   varying vec2 screenUV;
   uniform sampler2D bed,depthField,reflection;
   uniform float clock;
   uniform bool reflections;
   uniform vec2 size;
   float hash(vec2 p){
     vec3 p3=fract(p.xyx*.1031);
     p3+=dot(p3,p3.yzx+33.33);
     return fract((p3.x+p3.y)*p3.z);
   }
   float ripple(vec2 p){
     vec2 i=floor(p),f=fract(p);
     f=f*f*(3.-2.*f);
     return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   void main(){
    float depth=texture2D(depthField,mapUV).r;
    if(depth<.002) discard;
    vec2 p=(mapUV-.5)*size;
    float river=1.-smoothstep(180.,245.,abs(p.x+420.));
    float t=clock;
    p.y+=t*river*19.;
    float swell=ripple(p*vec2(.016,.034)+t*.24);
    float a=ripple(p*vec2(.046,.149)+swell*2.+vec2(t*.37,t*.61))-.5;
    float b=ripple(p*vec2(.074,.274)-vec2(t*.54,t*.3)+swell)-.5;
    float fine=ripple(p*vec2(.16,.45)+swell*4.+t*.8)-.5;
    float fresnel=.045+.31*smoothstep(0.,.75,depth);
    vec2 distortion=vec2(b*.006,a*.010+b*.004+fine*.003);
    vec3 reflected=reflections ? texture2D(reflection,screenUV+distortion).rgb : vec3(.32,.59,.72);
    vec3 water=texture2D(bed,mapUV).rgb*vec3(.86,.88,.94);
    vec3 outgoing=mix(water,reflected*vec3(.20,.45,.55),fresnel);
    float shimmer=smoothstep(.51,1.03,a+b*.94+fine*.86);
    float edge=1.-smoothstep(.006,.065,depth);
    outgoing+=vec3(.85,.98,1.)*(shimmer*.31+.062*(a+b)+.024*(swell-.5)+edge*(.19+.08*sin(swell*4.+clock*2.)));
    gl_FragColor=vec4(max(outgoing,vec3(.003)),1.);
    #include <colorspace_fragment>
   }`,
    })
    this.surface = new T.Mesh(new T.PlaneGeometry(landWidth, landDepth), mat)
    this.surface.rotation.x = -Math.PI / 2
    this.surface.position.y = 0.3
    scene.add(this.surface)
  }
  reflect(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.OrthographicCamera,
    ground: T.Object3D,
    t: number,
  ) {
    this.time.value = t
    this.reflections.value = quality.reflections > 0
    if (!quality.reflections || t - this.lastReflection < 1 / quality.reflections) return
    this.lastReflection = t
    const cam = this.mirror
    cam.copy(camera)
    cam.layers.set(1)
    cam.position.y *= -1
    camera.getWorldDirection(this.up)
    this.up.y *= -1
    cam.lookAt(this.up.multiplyScalar(1000).add(cam.position))
    const old = scene.background
    const shadows = renderer.shadowMap.autoUpdate
    scene.background = this.sky
    this.surface.visible = ground.visible = false
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(this.target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = shadows
    this.surface.visible = ground.visible = true
    scene.background = old
  }
}
