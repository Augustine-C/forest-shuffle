import {
  Color, DirectionalLight, Fog, Group, HemisphereLight, MathUtils, PCFShadowMap,
  PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer
} from 'three';
import { heightOf, interacts, plot, type Figure, type View, type CameraBookmark } from './composition';
import { encounters } from './encounters';
import { portraitLens } from './lens';
import { landscape } from './landscape';
import { install, model, opacity, pose, release, type Actor } from './models';
import { skydome, sunDirection } from './surfaces';
import { woodland } from './woodland';

const {clamp} = MathUtils;
const distance = (a: Figure['at'], b: Figure['at']) => Math.hypot(a[0]-b[0],a[2]-b[2]);

export function createRenderer(canvas: HTMLCanvasElement, cover: boolean, signal: AbortSignal,
  pick: (figure?: Figure, close?:boolean) => void, fail: () => void,
  hover:(title?:string,x?:number,y?:number)=>void, bookmark?: { current?: CameraBookmark }) {
  if (signal.aborted) return;
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) throw new Error('WebGL 2 unavailable');
  const background = woodland(invalidate, fail);
  const mobile = matchMedia('(pointer:coarse), (max-width:700px)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = !reduced.matches;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.2 : 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(cover?36:48, 1, .035, 58);
  const fog = new Fog(new Color('#b4c6b8'), 7, 34);
  scene.fog = fog;
  const dome = skydome();
  scene.add(dome);
  const sky = new HemisphereLight(0xe3edff, 0xc1b699, 1.62);
  const sun = new DirectionalLight(0xffe4b5, 4.15);
  // Woodland light in surfaces.ts uses this same direction for canopy shade.
  const edge = new DirectionalLight(0xfff1df, 1.24);
  edge.position.set(4,3,6);
  sun.castShadow = true;
  sun.shadow.radius = mobile ? 1.6 : 2.8;
  sun.shadow.mapSize.setScalar(mobile?1024:3072);
  Object.assign(sun.shadow.camera, { left:-8, right:8, top:8, bottom:-8, near:.2, far:32 });
  sun.shadow.normalBias = .006;
  sun.shadow.bias = -.00011;
  let lens: ReturnType<typeof portraitLens> | undefined;
  const frost = { value: 0 };
  const ground = landscape(frost);
  const summerSun = sun.color.clone(), winterSun = new Color('#e6f2ff');
  const summerSky = sky.color.clone(), winterSky = new Color('#b5d2f8');
  let season = 0;
  const effects = encounters();
  if (!cover) scene.add(effects.group);
  effects.group.visible = motion;
  reduced.addEventListener('change', () => {
    motion = !reduced.matches;
    effects.group.visible = motion;
    invalidate();
  }, { signal });
  scene.add(sky, edge, sun, sun.target, ground.group, background.group);
  const actors = new Map<string,Actor>();
  let view: View = {index:0,mode:'forest'};
  let suspended = false;
  let initialized = false, frame = 0, last = 0, dirty = true;
  let yaw = 0, pitch = 0, radius = 1;
  let heading = 0, elevation = 0, range = 1;
  const aim = new Vector3(), focus = new Vector3();
  let prior: {yaw:number;pitch:number;radius:number;aim:Vector3}|undefined;
  const host = canvas.parentElement!;
  function invalidate() {
    dirty = true;
    if (!frame && !suspended && !signal.aborted) frame = requestAnimationFrame(render);
  }

  function frameView(reset = false) {
    const subject = view.subject && actors.get(view.subject)?.figure;
    const tree = [...actors.values()].find(a=>!a.figure.slot && a.figure.treeIndex===view.index)?.figure;
    const h = tree ? heightOf(tree) : 5.6;
    aim.set(...(tree?.at ?? plot(view.index)));
    if (reset) yaw = 0;
    if (cover) {
      aim.y = 2.12;
      pitch = .062;
      radius = Math.max(11.65,(canvas.clientWidth>=830?17:10.9)/camera.aspect);
    } else if (view.mode==='close' && subject) {
      aim.set(...subject.at);
      aim.y += heightOf(subject)*.49;
      pitch = subject.at[1]>.8 ? .075 : .18;
      radius = subject.size*Math.max(2.15,1.55/camera.aspect);
    } else if (view.mode==='roots') {
      aim.y = .74;
      aim.z += .55;
      pitch = .18;
      radius = Math.max(5.32,6.75/camera.aspect);
    } else if (view.mode==='canopy') {
      aim.y = h*.54;
      pitch = .51;
      radius = Math.max(5.56,7.42/camera.aspect);
    } else if (view.mode==='tree') {
      aim.y = h*.49;
      pitch = .18;
      radius = Math.max(6.6,h*1.77,7.05/camera.aspect);
    } else {
      aim.y = Math.max(1.05,h*.331);
      pitch = .068;
      radius = Math.max(8.45,7.42/camera.aspect);
    }
    invalidate();
  }

  function setFigures(figures: Figure[], next: View = {index:0,mode:'forest',painted:cover}) {
    hideHover();
    const moved = next.index!==view.index || next.mode!==view.mode || next.subject!==view.subject;
    const old = view;
    view = next;
    season = clamp(view.winter ?? 0, 0, 2) * .5;
    if (!initialized || !motion) frost.value = season;
    const center = figures.find(f=>!f.slot && f.treeIndex===view.index)?.at ?? plot(view.index);
    const ids = new Set(figures.map(f=>f.id));
    for (const [id, actor] of actors) if (!ids.has(id)) {
      release(actor);
      scene.remove(actor.root);
      actors.delete(id);
    }
    const additions: Actor[] = [];
    for (const figure of figures) {
      const previous = actors.get(figure.id);
      const actor: Actor = previous ?? {figure, root:new Group(),phase:Math.random()*4,alpha:-1};
      if (motion && initialized && (!previous || previous.figure.ghost) && !figure.ghost) additions.push(actor);
      actor.figure = figure;
      if (!previous) {
        scene.add(actor.root);
        actors.set(figure.id,actor);
      }
      const near = distance(center,figure.at);
      const full = !mobile && (figure.treeIndex===view.index || (cover && figure.treeIndex===undefined));
      actor.root.visible = full || near < (figure.slot ? mobile ? 10.8 : 17 : 24);
      if (!actor.root.visible) {
        actor.start = actor.reaction = undefined;
        // A long tour should not retain an animated skeleton for every card.
        if (actor.visual) release(actor);
        actor.requested = actor.loaded = undefined;
        continue;
      }
      const key = (view.painted ? 'atelier/' : '') + figure.name + (full?'':'-lite');
      if (actor.requested === key) continue;
      actor.requested = key;
      if (actor.loaded===key) continue;
      model(figure.name,!full,figure.painted).then(asset=>{
        if (signal.aborted || actors.get(figure.id)!==actor || actor.requested!==key) return;
        install(actor,asset,frost);
        actor.loaded = key;
        invalidate();
      }).catch(error=>{ if (!signal.aborted) { console.error(error); fail(); } });
    }
    for (const actor of additions) if (actor.root.visible && actor.figure.treeIndex === view.index) actor.start = Infinity;
    const layer = host.querySelector('.markers');
    if (layer) labels.observe(layer);
    ground.layout(figures,view.index,view.painted);
    background.paint(!!view.painted);
    dome.material.uniforms.painted.value = Number(!!view.painted);
    background.layout(figures,view.index);
    // A different beech can put its branch on the opposite side. Track the
    // feet of the bird, without changing the player's zoom or orbit.
    if (view.mode==='close' && view.subject && old.painted!==view.painted) {
      const subject = actors.get(view.subject)?.figure;
      if (subject) {
        aim.set(...subject.at);
        aim.y += heightOf(subject)*.49;
      }
    }
    if (moved || !initialized) {
      if (old.mode!=='close' && view.mode==='close') prior = {yaw,pitch,radius,aim:aim.clone()};
      if (old.mode==='close' && view.mode!=='close' && prior && old.index===view.index) {
        ({yaw,pitch,radius} = prior);
        aim.copy(prior.aim);
        prior = undefined;
      } else frameView();
    }
    if (!initialized) {
      const saved = bookmark?.current;
      if (saved && saved.index === view.index && saved.mode === view.mode && saved.aspect === camera.aspect) {
        ({ yaw, pitch, radius } = saved);
        heading = yaw;
      }
      focus.copy(aim);
      range = radius;
      elevation = pitch;
      initialized = true;
    }
    invalidate();
  }

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    const changed = camera.aspect !== w/h;
    camera.aspect = w/h;
    if (changed) frameView();
    else invalidate();
  };
  const labels = new ResizeObserver(invalidate);
  const board = host.closest('.forest-hud');
  const header = board?.querySelector<HTMLElement>('.hud-top');
  if (header) labels.observe(header);
  const dock = board?.querySelector<HTMLElement>('.hud-dock');
  if (dock) labels.observe(dock);
  const markers = host.querySelector('.markers');
  if (markers) labels.observe(markers);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  function projectLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const reserved: {el:HTMLElement;x:number;y:number;w:number;h:number}[] = [];
    host.querySelectorAll<HTMLElement>('[data-anchor]').forEach(el => {
      const parent = el.offsetParent;
      if (!(parent instanceof HTMLElement)) return;
      const [x,y,z] = el.dataset.anchor!.split(',').map(Number);
      const p = new Vector3(x,y,z).project(camera);
      const a = el.offsetWidth/2, b = el.offsetHeight/2;
      const right = Math.min(parent.clientWidth-8,w-(w<=650 || h<=510 ? 8 : 68))-a;
      let left = clamp((p.x+1)*w/2, a+6,right);
      const min = parent.offsetTop+b, max = min+parent.clientHeight-2*b;
      let top = clamp((1-p.y)*h/2 - (el.classList.contains('chosen') ? b : 0),min,max);
      for (const r of reserved) {
        if(Math.abs(left-r.x)<a+r.w+4 && Math.abs(top-r.y)<b+r.h+6) {
          if (r.y+b+r.h+6 <= max) top = r.y+b+r.h+6;
          else if (r.y-b-r.h-6 >= min) top = r.y-b-r.h-6;
          else {
            // On short phones two vertical placement choices must share a row.
            r.el.style.transform = 'translate(6px,'+Math.round(r.y-r.h-parent.offsetTop)+'px)';
            r.x = 6+r.w;
            left = right;
          }
        }
      }
      reserved.push({el,x:left,y:top,w:a,h:b});
      el.style.transform = 'translate('+Math.round(left-a)+'px,'+Math.round(top-b-parent.offsetTop)+'px)';
    });
  }

  function render(time:number) {
    frame = 0;
    if (suspended || signal.aborted || !canvas.clientWidth || !canvas.clientHeight) return;
    const dt = Math.min(.1,(time-last)/1000);
    const blend = motion ? 1-Math.exp(-dt*9) : 1;
    const gliding = Math.abs(heading-yaw)+Math.abs(elevation-pitch)+Math.abs(range-radius)+focus.distanceTo(aim)>.001;
    if (!dirty && !gliding && dt < (mobile?1/31:1/61)) {
      frame = requestAnimationFrame(render);
      return;
    }
    // The first winter cools the light; the second deposits frost and brings
    // flurries. Returning to a saved game starts at its settled weather.
    const gap = season - frost.value;
    if (gap) {
      frost.value += motion && Math.abs(gap) > .001 ? gap * (1 - Math.exp(-(time-last) * .0026)) : gap;
      dirty = true;
    }
    if (dirty || gliding) {
      sun.color.copy(summerSun).lerp(winterSun, frost.value);
      sun.intensity = 4.15 - frost.value * 1.1;
      sky.color.copy(summerSky).lerp(winterSky, frost.value);
      heading += (yaw-heading)*blend;
      elevation += (pitch-elevation)*blend;
      range += (radius-range)*blend;
      focus.lerp(aim,blend);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      camera.position.set(Math.sin(heading)*range*Math.cos(elevation),range*Math.sin(elevation),
        Math.cos(heading)*range*Math.cos(elevation)).add(focus);
      camera.position.y = Math.max(.19,camera.position.y);
      camera.lookAt(focus);
      camera.zoom = 1;
      let dx = cover && w>=830 ? w*.169 : 0;
      let dy = cover ? h*.028 : 0;
      if (dock) {
        // The labels layer follows the *measured* HUD. Center the active tree
        // between those bounds, leaving the player's orbit and distance intact.
        const layer = host.querySelector<HTMLElement>('.markers');
        const sideDock = dock.offsetWidth < w - 1;
        const top = layer?.offsetTop ?? header?.offsetHeight ?? 0;
        const bottom = sideDock ? h - 12 : h - dock.offsetHeight - 10;
        const safe = Math.max(1, bottom - top);
        const portrait = w < 640 && h > w;
        dx = sideDock ? dock.offsetWidth / 2 : 0;
        dy = (h - top - bottom) / 2;
        // Approximate the vertical span of the trunk and residents in this
        // lens. Only shrink the projection when the rows intersect that span.
        const span = portrait ? Math.min(h * .56, w * .89) : h * .74;
        camera.zoom = clamp(safe / span, .38, sideDock ? .83 : 1);
      }
      camera.setViewOffset(w,h,dx,dy,w,h);
      camera.updateMatrixWorld();
      fog.near = Math.max(6,range-.72);
      fog.far = fog.near+(view.painted?25:23) - frost.value * 6;
      background.update(range);
      sun.target.position.copy(focus);
      sun.position.copy(sunDirection).add(focus);
      dome.position.copy(camera.position);
      projectLabels();
      dirty = false;
    }
    const toCamera = camera.position.clone().sub(focus);
    const offset = new Vector3();
    const now = time/1000;
    for(const actor of actors.values()) {
      if (!actor.root.visible || !actor.visual) continue;
      const f = actor.figure;
      if (!motion) actor.start = actor.reaction = undefined;
      if (actor.start===Infinity) {
        actor.start=now;
        for (const other of actors.values()) {
          if (distance(f.at,other.figure.at)<11 && interacts(f,other.figure)) {
            other.reaction=now+.4;
            actor.reaction=now+1.5;
          }
        }
      }
      pose(actor,now,dt,motion && (cover || f.treeIndex===view.index || (actor.reaction??-10)>now-1.6));
      offset.set(...f.at).sub(focus);
      // A high crown can project in front of a low subject even when the
      // entire trunk is behind it. Keep its roots in ground-level portraits.
      const behindSubject = view.painted && view.mode==='close' && !f.slot &&
        offset.x*toCamera.x + offset.z*toCamera.z < 0;
      offset.y += heightOf(f)*.46;
      const along = offset.dot(toCamera)/toCamera.lengthSq();
      offset.addScaledVector(toCamera,-along);
      const blocking = !cover && !behindSubject && (f.treeIndex!==view.index || view.mode==='close' && view.subject!==f.id) &&
        along>0 && along<1.32 && offset.length()<f.size*.59+.4;
      const inside = !cover && !f.slot && f.treeIndex!==view.index &&
        Math.hypot(camera.position.x-f.at[0],camera.position.z-f.at[2]) < f.size*.42;
      // Dense clusters compound transparency. Hide intervening foliage in
      // the study instead of layering dozens of translucent leaves.
      const occluded = view.painted && (inside || blocking);
      actor.visual.visible = !occluded || !!f.ghost;
      opacity(actor,f.ghost ? .64 : occluded ? 0 : inside ? .035 : blocking ? .1 : 1);
    }
    if (view.painted) ground.contacts(actors.values());
    if (motion && !cover) effects.draw(actors,view.index,now,focus, frost.value);
    if (!mobile) {
      lens ??= portraitLens(renderer,camera);
      lens.render(scene,range,view.mode==='close',view.painted);
    } else renderer.render(scene,camera);
    last = time;
    if (motion || gliding) frame=requestAnimationFrame(render);
  }

  function zoom(delta:number) {
    hideHover();
    radius=clamp(radius*Math.exp(-delta),view.mode==='close'?.42:1.65,21);
    invalidate();
  }
  function orbit(dx:number,dy:number) {
    yaw+=dx;
    pitch=clamp(pitch+dy,-Math.asin(Math.min(.98,Math.max(0,aim.y-.18)/radius)),1.34);
    invalidate();
  }
  const ray = new Raycaster();
  function hit(e:PointerEvent) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height),camera);
    const targets = [...actors.values()].filter(a=>a.root.visible && a.alpha>.2 && !a.figure.ghost);
    const match = ray.intersectObjects(targets.map(a=>a.root))[0];
    return targets.find(a=>match && a.root.getObjectById(match.object.id))?.figure;
  }
  let hoverDelay = 0;
  function hideHover() {
    clearTimeout(hoverDelay);
    hover();
  }
  if (!cover && !mobile) {
    canvas.addEventListener('pointerleave',hideHover,{signal});
    canvas.addEventListener('pointermove',e=>{
      hideHover();
      if (e.buttons || view.mode==='close' || host.querySelector('.world-tag')) return;
      hoverDelay=window.setTimeout(()=>hover(hit(e)?.title,e.clientX,e.clientY),175);
    },{signal});
  }
  let lastTap = 0, lastId: string|undefined, drag:Vector2|undefined;
  const touches = new Map<number,Vector2>();
  canvas.addEventListener('pointerdown',e=>{
    hideHover();
    canvas.setPointerCapture(e.pointerId);
    const p = new Vector2(e.clientX,e.clientY);
    touches.set(e.pointerId,p);
    drag = touches.size===1 ? p.clone() : undefined;
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    const prev=touches.get(e.pointerId);
    if(!prev) return;
    const p = new Vector2(e.clientX,e.clientY);
    if(touches.size===2) {
      const other = [...touches.values()].find(pt=>pt!==prev)!;
      zoom(Math.log(Math.max(1,p.distanceTo(other))/Math.max(1,prev.distanceTo(other))));
    } else orbit((prev.x-p.x)*.008,(p.y-prev.y)*.005);
    if (drag && drag.distanceTo(p)>5) drag=undefined;
    touches.set(e.pointerId,p);
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if (cover || !drag) return;
    const f = hit(e);
    if (f?.painted && motion) {
      const actor = actors.get(f.id);
      if (actor) actor.reaction = performance.now()/1000;
    }
    pick(f,!!f && lastId===f.id && e.timeStamp-lastTap<420);
    lastId=f?.id;
    lastTap=e.timeStamp;
  },{signal});
  canvas.addEventListener('lostpointercapture',e=>{touches.delete(e.pointerId);drag=undefined;},{signal});
  canvas.addEventListener('wheel',e=>{
    if (cover && mobile) return;
    e.preventDefault();
    zoom(clamp(-e.deltaY*.002,-.32,.32));
  },{signal,passive:false});
  signal.addEventListener('abort',()=>{
    if (bookmark && initialized && view.mode !== 'close') {
      bookmark.current = { index:view.index, mode:view.mode, yaw, pitch, radius, aspect:camera.aspect };
    }
    clearTimeout(hoverDelay);
    cancelAnimationFrame(frame);
    observer.disconnect();
    labels.disconnect();
    for (const a of actors.values()) release(a);
    ground.dispose();
    effects.dispose();
    lens?.dispose();
    background.dispose();
    dome.material.dispose();
    dome.geometry.dispose();
    sun.shadow.dispose();
    renderer.dispose();
  });
  return {setFigures,zoom,orbit,suspend(value:boolean) {
    suspended = value;
    if (value && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  },reset:()=>frameView(true),invalidate};
}
