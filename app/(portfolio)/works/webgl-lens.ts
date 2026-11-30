import {
  WebGLRenderer, Scene, OrthographicCamera, Mesh, PlaneGeometry, ShaderMaterial,
  Texture, LinearFilter, SRGBColorSpace, Uniform, Vector2, UnsignedByteType,
} from "three";
import { EffectComposer, RenderPass, EffectPass, Effect } from "postprocessing";

const bend = `
uniform float uDistance;
uniform float uStrength;
void mainUv(inout vec2 uv) {
  float str = uStrength * -0.05;
  uv.x += (uv.x * 2.0 - 1.0) * str * pow(1.0 - uv.y, uDistance);
}`;
const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const fragmentShader = `
uniform sampler2D photo;
uniform vec2 box;
uniform float radius;
varying vec2 vUv;
void main() {
  vec2 corner = abs((vUv - 0.5) * box) - box * 0.5 + radius;
  float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - radius;
  float coverage = clamp(0.5 - edge / max(fwidth(edge), 0.001), 0.0, 1.0);
  vec4 c = texture2D(photo, vUv);
  gl_FragColor = vec4(c.rgb, c.a * coverage);
  #include <colorspace_fragment>
}`;

type Resident = { bitmap: ImageBitmap; texture: Texture; mesh: Mesh<PlaneGeometry, ShaderMaterial>; source: string };
const limit = 30;

export function mountLens(grid: HTMLElement, perf: HTMLOutputElement | null, curve: () => number[], restore: () => void) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2",{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true});
  if (!gl) return;
  const renderer = new WebGLRenderer({canvas,context:gl,alpha:true,antialias:false});
  renderer.setClearColor(0,0);
  renderer.setPixelRatio(devicePixelRatio);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.z = 1;
  const geometry = new PlaneGeometry(1,1);
  const distance = new Uniform(34), strength = new Uniform(1);
  const effect = new Effect("BottomLens",bend,{uniforms:new Map([["uStrength",strength],["uDistance",distance]])});
  const composer = new EffectComposer(renderer,{depthBuffer:false,stencilBuffer:false,multisampling:0,frameBufferType:UnsignedByteType});
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass(new EffectPass(camera,effect));
  canvas.className = "works-lens";
  canvas.setAttribute("aria-hidden","true");
  grid.after(canvas);

  const visible = new Set<HTMLImageElement>();
  const observed = new Set<HTMLImageElement>();
  const resident = new Map<HTMLImageElement, Resident>();
  const rejected = new Set<HTMLImageElement>();
  const decoding = new Map<HTMLImageElement, string>();
  const decoded = new Map<HTMLImageElement, ImageBitmap>();
  const listeners = new AbortController();
  const {signal} = listeners;
  let idle = 0, frame = 0, disposed = false, lost = false, errors = 0;
  let width = 0, height = 0;
  const hovering = new Set<Element>();
  const ratio = devicePixelRatio;
  let last = 0, worst = 0, fps = 0, lastScroll = 0, lastReport = 0;
  let queue: HTMLImageElement[] = [];
  let wanted = new Set<HTMLImageElement>();

  function remove(img: HTMLImageElement) {
    delete img.dataset.painted;
    const item = resident.get(img);
    if (!item) return;
    scene.remove(item.mesh);
    item.mesh.material.dispose(); item.texture.dispose(); item.bitmap.close();
    resident.delete(img);
  }

  function invalidate() {
    if (!disposed && !lost && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(time: number) {
    frame = 0;
    if (lost || disposed) return;
    if (devicePixelRatio !== ratio) { restore(); return; }
    try {
      for (const [img,{mesh}] of resident) {
        const r = img.getBoundingClientRect();
        mesh.visible = r.bottom > 0 && r.top < height && r.width > 0;
        if (!mesh.visible) continue;
        mesh.position.set(r.left + r.width/2 - width/2, height/2 - r.top - r.height/2,0);
        mesh.scale.set(r.width,r.height,1);
        mesh.material.uniforms.box.value.set(r.width,r.height);
      }
      [strength.value,distance.value] = curve();
      composer.render();
      errors = 0;
      canvas.hidden = false;
      for (const [img,item] of resident) {
        if (item.mesh.visible && !img.hasAttribute("data-painted")) img.dataset.painted = "";
      }
    } catch {
      canvas.hidden = true;
      for (const img of resident.keys()) delete img.dataset.painted;
      if (++errors >= 30) { dispose(); return; }
      invalidate(); return;
    }
    if (perf) {
      if (last && time-lastScroll < 140) {
        const dt = time-last;
        if (dt > 0) { worst = Math.max(worst,dt); fps = 1000/dt; }
      }
      if (time-lastReport >= 180 || time-lastScroll > 140 || perf.dataset.textures !== String(resident.size)) {
        perf.textContent = Math.round(fps) + " fps · 最差 " + worst.toFixed(1) + " ms · DPR " + devicePixelRatio + " · " + resident.size + " 纹理";
        perf.dataset.textures = String(resident.size);
        lastReport = time;
      }
      last = time;
    }
    if (hovering.size) invalidate();
  }
  function resize() {
    width = document.documentElement.clientWidth; height = innerHeight;
    camera.left = -width/2; camera.right = width/2; camera.top = height/2; camera.bottom = -height/2;
    camera.updateProjectionMatrix();
    composer.setSize(width,height);
    invalidate();
  }

  function upload(img: HTMLImageElement, bitmap: ImageBitmap) {
    const texture = new Texture(bitmap);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    let material: ShaderMaterial | undefined;
    try {
      renderer.initTexture(texture);
      material = new ShaderMaterial({vertexShader,fragmentShader,transparent:true,depthTest:false,depthWrite:false,
        uniforms:{photo:new Uniform(texture),box:new Uniform(new Vector2()),radius:new Uniform(12)}});
      const mesh = new Mesh(geometry,material);
      resident.set(img,{texture,mesh,bitmap,source:img.currentSrc}); scene.add(mesh);
    } catch {
      material?.dispose(); texture.dispose(); bitmap.close(); rejected.add(img);
    }
  }

  function scheduleUpload() {
    if (idle || lost || disposed || !queue.length) return;
    const run = (deadline?: IdleDeadline) => {
      idle = 0;
      const start = performance.now();
      while (queue.length && performance.now()-start < 6 && (!deadline || deadline.didTimeout || deadline.timeRemaining() > 0)) {
        const img = queue.shift()!;
        const bitmap = decoded.get(img);
        if (!bitmap) continue;
        decoded.delete(img);
        if (resident.size < limit && visible.has(img) && !resident.has(img)) upload(img,bitmap);
        else bitmap.close();
      }
      invalidate(); scheduleUpload();
    };
    idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(run,{timeout:100}) : window.setTimeout(run,16);
  }
  function plan() {
    const ranked = [...visible].map(img => {
      const rect = img.getBoundingClientRect();
      return {img,gap:Math.abs(rect.top + rect.height/2 - height/2)};
    }).sort((a,b)=>a.gap-b.gap).slice(0,limit).map(item=>item.img);
    const keep = new Set(ranked);
    wanted = keep;
    for (const [img,item] of resident) if (!keep.has(img) || img.currentSrc !== item.source) remove(img);
    for (const [img,bitmap] of decoded) if (!keep.has(img)) { bitmap.close(); decoded.delete(img); }
    for (const img of ranked) {
      if (lost || resident.has(img) || decoded.has(img) || decoding.has(img) || rejected.has(img) || !img.complete || !img.naturalWidth) continue;
      const source = img.currentSrc;
      decoding.set(img,source);
      // Responsive DOM images have density-corrected dimensions. Upload the actual decoded pixels.
      createImageBitmap(img,{imageOrientation:"flipY",premultiplyAlpha:"none"}).then(bitmap=>{
        if (disposed || lost || !wanted.has(img) || img.currentSrc !== source) { bitmap.close(); return; }
        decoded.set(img,bitmap); queue.push(img); scheduleUpload();
      }).catch(()=>rejected.add(img)).finally(()=>{
        decoding.delete(img);
        if (!disposed && !lost && img.currentSrc !== source) plan();
      });
    }
    queue = ranked.filter(img=>decoded.has(img));
    scheduleUpload(); invalidate();
  }
  const proximity = new IntersectionObserver(entries=>{
    for (const entry of entries) {
      const img = entry.target as HTMLImageElement;
      if (entry.isIntersecting && observed.has(img)) visible.add(img); else visible.delete(img);
    }
    plan();
  },{rootMargin:"100% 0px"});
  function scan() {
    for (const el of hovering) if (!grid.contains(el)) hovering.delete(el);
    const next = new Set(grid.querySelectorAll<HTMLImageElement>(".work-photo img"));
    for (const img of observed) if (!next.has(img)) {
      proximity.unobserve(img); observed.delete(img); visible.delete(img); rejected.delete(img); remove(img);
    }
    for (const img of next) if (!observed.has(img)) { observed.add(img); proximity.observe(img); }
    plan();
  }
  const mutations = new MutationObserver(scan);
  mutations.observe(grid,{childList:true,subtree:true});
  const sizes = new ResizeObserver(invalidate);
  sizes.observe(grid);
  grid.addEventListener("load",plan,{capture:true,signal});
  const transition = (event: TransitionEvent) => {
    if (event.propertyName !== "transform" || !(event.target as Element).matches(".work-photo")) return;
    const el = event.target as Element;
    if (event.type === "transitionrun") hovering.add(el); else hovering.delete(el);
    invalidate();
  };
  for (const name of ["transitionrun","transitionend","transitioncancel"] as const) grid.addEventListener(name,transition,{signal});
  window.addEventListener("scroll",() => {
    const t = performance.now();
    if (!lastScroll || t-lastScroll > 140) last = 0;
    lastScroll = t; invalidate();
  },{passive:true,signal});
  window.addEventListener("resize",resize,{signal});
  document.fonts.addEventListener("loadingdone",invalidate,{signal});
  function cancelWork() {
    cancelAnimationFrame(frame); frame = 0;
    if (idle) {
      if (typeof window.cancelIdleCallback === "function") cancelIdleCallback(idle); else clearTimeout(idle);
      idle = 0;
    }
  }
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault(); lost = true; cancelWork(); canvas.hidden = true;
    for (const img of resident.keys()) remove(img);
    releaseGPU();
    if (perf) perf.textContent = "静态图 · 上下文丢失 · 0 纹理";
  },{signal});
  canvas.addEventListener("webglcontextrestored",restore,{signal});
  let released = false;
  function releaseGPU() {
    if (released) return;
    released = true;
    geometry.dispose(); composer.dispose(); renderer.dispose();
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelWork(); listeners.abort();
    proximity.disconnect(); sizes.disconnect(); mutations.disconnect();
    for (const img of resident.keys()) remove(img);
    for (const bitmap of decoded.values()) bitmap.close();
    decoded.clear();
    releaseGPU();
    if (!lost) renderer.forceContextLoss();
    canvas.remove();
    if (perf) perf.textContent = "静态图 · DPR " + devicePixelRatio + " · 0 纹理";
  }
  resize(); scan();
  return {dispose,invalidate};
}
