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
import { preparePaint } from './paintMaps';
import { figureVisibility, updateHabitats } from './visibility';
import { fitOverview, overviewLight } from './overview';
import { woodland } from './woodland';

const {clamp} = MathUtils;
const distance = (a: Figure['at'], b: Figure['at']) => Math.hypot(a[0]-b[0],a[2]-b[2]);

// A change in slot eligibility (for example, lifting a hand card) can
// recompose the figures without moving any geometry or changing a shadow.
function sameLayout(a: Figure[] | undefined, b: Figure[]) {
  return a === b || (a?.length === b.length && a.every((f,i) => {
    const g = b[i];
    return f.id === g.id && f.name === g.name && f.treeIndex === g.treeIndex && f.slot === g.slot &&
      f.size === g.size && f.angle === g.angle && f.ghost === g.ghost && f.ground === g.ground &&
      f.floating === g.floating && f.at.every((value,axis) => value === g.at[axis]);
  }));
}

export function createRenderer(canvas: HTMLCanvasElement, cover: boolean, signal: AbortSignal,
  pick: (figure?: Figure, close?:boolean) => void, fail: () => void,
  hover:(title?:string,x?:number,y?:number)=>void, bookmark?: { current?: CameraBookmark }, firstFrame?: () => void) {
  if (signal.aborted) return;
  const mobile = matchMedia('(pointer:coarse), (max-width:700px)').matches;
  // Desktop already multisamples the lens target. The final pass covers
  // the screen with one triangle, so a second MSAA buffer has no edges to fix.
  const context = canvas.getContext('webgl2', { alpha: true, antialias: mobile });
  if (!context) throw new Error('WebGL 2 unavailable');
  const paint = preparePaint();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = !reduced.matches;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: mobile });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.2 : 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(cover?36:48, 1, .035, 58);
  const fog = new Fog(new Color('#b4c6b8'), 7, 34);
  scene.fog = fog;
  const dome = skydome();
  // Shade sky only where opaque scenery left the far plane exposed.
  dome.renderOrder = 2;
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
  const ground = landscape(frost, mobile);
  const background = woodland(ground.height);
  const summerSun = sun.color.clone(), winterSun = new Color('#e6f2ff');
  const summerSky = sky.color.clone(), winterSky = new Color('#b5d2f8');
  let season = 0;
  const effects = encounters();
  if (!cover) scene.add(effects.group);
  effects.group.visible = motion;
  reduced.addEventListener('change', () => {
    motion = !reduced.matches;
    effects.group.visible = motion;
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }, { signal });
  scene.add(sky, edge, sun, sun.target, ground.group, background.group);
  const actors = new Map<string,Actor>();
  const visibility = new Map<number, number>();
  let layoutFigures: Figure[] | undefined;
  let view: View = {index:0,mode:'forest'};
  let suspended = false;
  let initialized = false, prepared = false, frame = 0, last = 0, dirty = true;
  let yaw = 0, pitch = 0, radius = 1;
  let heading = 0, elevation = 0, range = 1;
  const aim = new Vector3(), focus = new Vector3();
  let prior: (CameraBookmark & { aim: Vector3 }) | undefined;
  let lastArrival: number | undefined;
  let overviewScale = 1, aerial = 0, spread = 8;
  const lightCenter = new Vector3(), lightTarget = new Vector3();
  let lightExtent = 8, lastShadow = -Infinity;
  let home: CameraBookmark | undefined;
  let alignOverview = false;
  const departing = new Set<Actor>();
  const host = canvas.parentElement!;
  function invalidate() {
    dirty = true;
    if (prepared && !frame && !suspended && !signal.aborted) frame = requestAnimationFrame(render);
  }

  // Fetch and decode the first models during the paint bake, then link
  // the available materials together before the first draw reads uniforms.
  async function prepareScene() {
    await paint;
    if (signal.aborted) return;
    if (mobile) await renderer.compileAsync(scene,camera);
    else {
      lens = portraitLens(renderer,camera);
      await lens.compile(scene);
    }
    if (signal.aborted) return;
    prepared = true;
    invalidate();
  }

  function frameView(reset = false) {
    const landing = view.arrival && actors.get(view.arrival.id)?.figure;
    const subject = view.subject && actors.get(view.subject)?.figure;
    const tree = [...actors.values()].find(a=>!a.figure.slot && a.figure.treeIndex===view.index)?.figure;
    const h = tree ? heightOf(tree) : 5.6;
    aim.set(...(tree?.at ?? plot(view.index)));
    if (reset) yaw = 0;
    if (view.overview) {
      pitch = 1.05;
      overviewScale = 1;
      alignOverview = true;
    } else if (cover) {
      aim.y = 2.12;
      pitch = .062;
      radius = Math.max(11.65,(canvas.clientWidth>=830?17:10.9)/camera.aspect);
    } else if (landing) {
      // Leave space around the arrival path and keep the supporting tree in frame.
      yaw = 0;
      pitch = landing.slot ? .15 : .1;
      aim.set(...landing.at);
      aim.y += heightOf(landing) * .48;
      const span = landing.slot ? Math.max(2.2, landing.size * 2.1) : h * 1.36;
      radius = Math.max(4, span * 1.2, (landing.slot ? 3.8 : 6.4) / camera.aspect);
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

  function unload(actor: Actor) {
    actor.root.visible = false;
    actor.start = actor.reaction = undefined;
    if (actor.visual) release(actor);
    actor.requested = actor.loaded = undefined;
  }

  function currentCamera(): CameraBookmark {
    return { index:view.index, mode:view.mode, yaw, pitch, radius, aspect:camera.aspect };
  }

  function setFigures(figures: Figure[], next: View = {index:0,mode:'forest'}) {
    hideHover();
    const moved = next.arrival?.seq !== view.arrival?.seq || next.index!==view.index || next.mode!==view.mode || next.subject!==view.subject;
    const old = view;
    if (next.arrival?.seq !== old.arrival?.seq) delete canvas.dataset.arrival;
    const switching = !!next.overview !== !!old.overview;
    const rebuild = switching || (!next.overview && old.index !== next.index) || !sameLayout(layoutFigures,figures);
    if (!rebuild && !moved && old.winter === next.winter && !dirty) {
      // The hand, legal targets or description changed. Update pick metadata
      // and new markers. ResizeObserver will wake the camera if the dock moves.
      for (const figure of figures) actors.get(figure.id)!.figure = figure;
      projectLabels();
      return;
    }
    if (switching && next.overview) {
      home = currentCamera();
      if (old.mode === 'close' && prior) {
        home = { ...home, mode:next.mode, yaw:prior.yaw, pitch:prior.pitch, radius:prior.radius };
        prior = undefined;
      }
    }
    departing.clear();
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
    const arrival = view.arrival;
    const entering = arrival && arrival.seq !== lastArrival;
    if (entering) lastArrival = arrival.seq;
    for (const figure of figures) {
      const previous = actors.get(figure.id);
      const actor: Actor = previous ?? {figure, root:new Group(),phase:Math.random()*4,alpha:-1,cutaway:{value:0}};
      const added = view.watching ? entering && arrival.id === figure.id : initialized && (!previous || previous.figure.ghost);
      if (motion && added && !figure.ghost) additions.push(actor);
      actor.figure = figure;
      if (!previous) {
        scene.add(actor.root);
        actors.set(figure.id,actor);
      }
      const near = distance(center,figure.at);
      const full = !mobile && (figure.treeIndex===view.index || (cover && figure.treeIndex===undefined));
      if (!view.overview && !full && near >= (figure.slot ? mobile ? 10.8 : 17 : 24)) {
        // Keep the distant habitats while gliding back down, then release them.
        if (motion && aerial > .12 && actor.visual) departing.add(actor);
        else unload(actor);
        continue;
      }
      actor.root.visible = true;
      const key = figure.name + (full?'':'-lite');
      if (actor.requested === key) continue;
      actor.requested = key;
      if (actor.loaded===key) continue;
      model(figure.name,!full).then(asset=>{
        if (signal.aborted || actors.get(figure.id)!==actor || actor.requested!==key) return;
        install(actor,asset,frost,!cover);
        actor.loaded = key;
        renderer.shadowMap.needsUpdate = true;
        invalidate();
      }).catch(error=>{ if (!signal.aborted && actors.get(figure.id) === actor && actor.requested === key) { console.error(error); fail(); } });
    }
    for (const actor of additions) if (actor.root.visible && actor.figure.treeIndex === view.index) actor.start = Infinity;
    const layer = host.querySelector('.markers');
    if (layer) labels.observe(layer);
    // Opening a description changes the UI, not the terrain or vegetation.
    if (rebuild) {
      // The spiral grows around plot zero. Center the wider terrain on it
      // even when the player entered the overview from an outer ring.
      const origin = view.overview ? 0 : view.index;
      ground.layout(figures,origin,view.overview);
      background.layout(figures,origin);
      if (view.overview) {
        const light = overviewLight(figures);
        lightCenter.set(...light.center);
        lightExtent = light.extent;
      }
      renderer.shadowMap.needsUpdate = true;
      layoutFigures = figures;
    }
    if (switching) {
      frameView();
      if (!view.overview && home) {
        yaw = home.yaw;
        if (home.index === view.index && home.mode === view.mode && home.aspect === camera.aspect) ({ pitch, radius } = home);
        home = undefined;
      }
    } else if ((moved && !view.overview) || !initialized) {
      if (old.mode!=='close' && view.mode==='close') prior = { ...currentCamera(), mode: old.mode, index: old.index, aim: aim.clone() };
      if (old.mode==='close' && view.mode!=='close' && prior && old.index===view.index) {
        ({yaw,pitch,radius} = prior);
        aim.copy(prior.aim);
        prior = undefined;
      } else frameView();
    }
    if (!initialized) {
      const saved = bookmark?.current;
      if (!view.arrival && !view.overview && saved && saved.index === view.index && saved.mode === view.mode && saved.aspect === camera.aspect) {
        ({ yaw, pitch, radius } = saved);
        heading = yaw;
      }
      focus.copy(aim);
      range = radius;
      elevation = pitch;
      initialized = true;
      prepareScene().catch(fail);
    }
    invalidate();
  }

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    const changed = camera.aspect !== w/h;
    camera.aspect = w/h;
    if (changed && !view.overview) frameView();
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
    const parent = host.querySelector<HTMLElement>('.markers');
    if (!parent) return;
    // Read all badge sizes before touching styles. Interleaving writes and
    // measurements used to trigger a layout pass per tree during an orbit.
    const {offsetLeft,offsetTop,clientWidth,clientHeight} = parent;
    const reserved: {el:HTMLElement;x:number;y:number;w:number;h:number;visible:boolean}[] = [];
    parent.querySelectorAll<HTMLElement>('[data-anchor]').forEach(el => {
      const [x,y,z] = el.dataset.anchor!.split(',').map(Number);
      const p = new Vector3(x,y,z).project(camera);
      const a = el.offsetWidth/2, b = el.offsetHeight/2;
      if (view.overview) {
        // A number belongs to its actual plot, even while orbiting. Never
        // clamp offscreen trees into misleading stacks along the screen edge.
        const cx = (p.x+1)*w/2 - offsetLeft, cy = (1-p.y)*h/2 - offsetTop;
        const visible = aerial > .55 && Math.abs(p.z) <= 1 && cx >= a && cy >= b &&
          cx+a <= clientWidth && cy+b <= clientHeight;
        reserved.push({el,x:cx,y:cy,w:a,h:b,visible});
        return;
      }
      const right = Math.min(clientWidth-8,w-(w<=650 || h<=510 ? 8 : 68))-a;
      let left = clamp((p.x+1)*w/2, a+6,right);
      const min = b, max = clientHeight-b;
      let top = clamp((1-p.y)*h/2 - offsetTop - (el.classList.contains('chosen') ? b : 0),min,max);
      for (const r of reserved) {
        if(Math.abs(left-r.x)<a+r.w+4 && Math.abs(top-r.y)<b+r.h+6) {
          if (r.y+b+r.h+6 <= max) top = r.y+b+r.h+6;
          else if (r.y-b-r.h-6 >= min) top = r.y-b-r.h-6;
          else {
            // On short phones two vertical placement choices must share a row.
            r.x = 6+r.w;
            left = right;
          }
        }
      }
      reserved.push({el,x:left,y:top,w:a,h:b,visible:true});
    });
    for (const r of reserved) {
      r.el.style.visibility = r.visible ? '' : 'hidden';
      r.el.style.transform = 'translate('+Math.round(r.x-r.w)+'px,'+Math.round(r.y-r.h)+'px)';
    }
  }

  // The marker layer already excludes the toolbars and safe-area insets.
  function fitForest(w: number, h: number) {
    const layer = host.querySelector<HTMLElement>('.markers');
    const width = layer?.clientWidth || w, height = layer?.clientHeight || h;
    const inset = Math.min(24, Math.min(width, height) * .065);
    const plots = layoutFigures ?? [];
    const fitAt = (angle: number) => fitOverview(plots, angle, pitch, camera.fov, w/h,
      (width-2*inset)/w, (height-2*inset)/h);
    let fit = fitAt(yaw);
    if (alignOverview) {
      // Only reorient on entry/reset if a small turn noticeably improves
      // screen usage. Never fight a subsequent drag or resize.
      const bearing = yaw;
      for (const offset of [.54, -.54]) {
        const candidate = fitAt(bearing+offset);
        if (candidate.radius < fit.radius * .94) {
          yaw = bearing+offset;
          fit = candidate;
        }
      }
      alignOverview = false;
    }
    aim.set(...fit.aim);
    radius = fit.radius * overviewScale;
    spread = 8;
    for (const f of plots) {
      if (!f.slot) spread = Math.max(spread, Math.hypot(f.at[0]-aim.x,f.at[2]-aim.z)+5);
    }
  }

  function render(time:number) {
    frame = 0;
    if (suspended || signal.aborted || !canvas.clientWidth || !canvas.clientHeight) return;
    const dt = Math.min(.1,(time-last)/1000);
    const blend = motion ? 1-Math.exp(-dt*9) : 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (dirty && view.overview) fitForest(w,h);
    // Take the short arc back to the plot after any number of full orbits.
    heading += Math.round((yaw-heading)/(2*Math.PI)) * 2*Math.PI;
    const flight = Number(!!view.overview);
    const gliding = Math.abs(flight-aerial)+Math.abs(heading-yaw)+Math.abs(elevation-pitch)+Math.abs(range-radius)+focus.distanceTo(aim)>.001;
    if (!dirty && !gliding && dt < (mobile?1/31:1/61)) {
      frame = requestAnimationFrame(render);
      return;
    }
    // The first winter cools the light; the second deposits frost and brings
    // flurries. Returning to a saved game starts at its settled weather.
    const gap = season - frost.value;
    if (gap) {
      // A sleeping forest can go minutes between frames. Ease from the
      // last visible season using the same bounded step as the camera.
      frost.value += motion && Math.abs(gap) > .001 ? gap * (1 - Math.exp(-dt*2.6)) : gap;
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
      aerial += (flight-aerial)*blend;
      if (Math.abs(flight-aerial)<.001) aerial = flight;
      if (aerial <= .12 && departing.size) {
        for (const actor of departing) unload(actor);
        departing.clear();
        renderer.shadowMap.needsUpdate = true;
      }
      camera.position.set(Math.sin(heading)*range*Math.cos(elevation),range*Math.sin(elevation),
        Math.cos(heading)*range*Math.cos(elevation)).add(focus);
      camera.position.y = Math.max(ground.height(camera.position.x,camera.position.z)+.19,camera.position.y);
      camera.lookAt(focus);
      let zoom = 1;
      let dx = cover && w>=830 ? w*.169 : 0;
      let dy = cover ? h*.028 : 0;
      const layer = host.querySelector<HTMLElement>('.markers');
      if (view.overview && layer) {
        dx = (w-layer.clientWidth)/2 - layer.offsetLeft;
        dy = (h-layer.clientHeight)/2 - layer.offsetTop;
      } else if (dock) {
        // The labels layer follows the *measured* HUD. Center the active tree
        // between those bounds, leaving the player's orbit and distance intact.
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
        zoom = clamp(safe / span, .38, sideDock ? .83 : 1);
      }
      // Glide the projection offset too, particularly when the hand occupied
      // the side of a landscape phone.
      if (aerial > 0 && aerial < 1 && camera.view) {
        dx = MathUtils.lerp(camera.view.offsetX,dx,blend);
        dy = MathUtils.lerp(camera.view.offsetY,dy,blend);
        zoom = MathUtils.lerp(camera.zoom,zoom,blend);
      }
      camera.zoom = zoom;
      // Maintain depth precision high above a dense forest without clipping
      // the far crowns or losing the ground under the near ones.
      camera.far = Math.max(58, range*2.5 + 12);
      camera.near = Math.max(.035, (range-23)*.025);
      camera.setViewOffset(w,h,dx,dy,w,h);
      camera.updateMatrixWorld();
      fog.near = Math.max(6,range-.72);
      fog.far = fog.near+25 - frost.value * 6 + aerial*spread;
      background.update(range,camera,aerial,elevation);
      ground.update(camera);
      ground.aerial.value = aerial;
      lightTarget.copy(lightCenter).lerp(focus,1-aerial);
      const extent = 8 + (lightExtent-8)*aerial;
      if (!sun.target.position.equals(lightTarget) || sun.shadow.camera.right !== extent) {
        renderer.shadowMap.needsUpdate = true;
      }
      sun.target.position.copy(lightTarget);
      if (sun.shadow.camera.right !== extent) {
        Object.assign(sun.shadow.camera, { left:-extent, right:extent, top:extent, bottom:-extent, far:extent*4 });
        sun.shadow.camera.updateProjectionMatrix();
      }
      sun.position.copy(sunDirection).multiplyScalar(extent/8).add(lightTarget);
      dome.position.copy(camera.position);
      if (!cover) updateHabitats(visibility, actors.values(), view.index, camera.position, focus, aerial > .48);
      projectLabels();
      dirty = false;
    }
    // In a portrait, trim only geometry between the lens and the subject.
    // Keep the supporting branch at the subject's depth from every angle.
    const subjectId = view.arrival?.id ?? (view.mode === 'close' ? view.subject : undefined);
    const subject = subjectId ? actors.get(subjectId)?.figure : undefined;
    const cutaway = subject ? Math.max(0, camera.position.distanceTo(focus) - subject.size * .4) : 0;
    const now = time/1000;
    let animated = false;
    for(const actor of actors.values()) {
      if (!actor.root.visible || !actor.visual) continue;
      const f = actor.figure;
      if (!motion) actor.start = actor.reaction = undefined;
      if (actor.start===Infinity) {
        // Never spend an arrival animation on an invisible, still-loading support.
        if (view.watching && (!view.arrival || view.arrival.id !== f.id)) actor.start = undefined;
        else if (f.slot && !figureVisibility(f, visibility)) {
          actor.visual.visible = false;
          continue;
        }
      }
      if (actor.start===Infinity) {
        actor.start=now;
        if (view.arrival?.id === f.id) canvas.dataset.arrival = String(view.arrival.seq);
        for (const other of actors.values()) {
          if (distance(f.at,other.figure.at)<11 && interacts(f,other.figure)) {
            other.reaction=now+.4;
            actor.reaction=now+1.5;
          }
        }
      }
      const moving = motion && !view.overview && (cover || f.treeIndex===view.index || (actor.reaction??-10)>now-1.6);
      const previous = actor.active;
      pose(actor,now,dt,moving);
      actor.cutaway.value = f.treeIndex === view.index && f !== subject ? cutaway : 0;
      const alpha = cover ? 1 : figureVisibility(f, visibility);
      if (alpha > 0) actor.orderCrown?.(f.ghost ? 0 : elevation);
      // The depth pass uses the entire caster until its habitat disappears.
      // Keep arrivals and reactions in lockstep. Slow idle sway can share a
      // shadow across consecutive frames without throttling the camera.
      if (actor.visual.visible !== (alpha > 0) || previous !== actor.active ||
          (actor.active && actor.active !== 'idle')) renderer.shadowMap.needsUpdate = true;
      if (moving && !f.ghost) animated = true;
      actor.visual.visible = alpha > 0;
      opacity(actor,alpha);
    }
    // Placement, visibility and arrival/reaction changes also move foot
    // contacts. Idle clips move bones only, leaving the footprints fixed.
    if (renderer.shadowMap.needsUpdate) ground.contacts(actors.values());
    if (animated && time-lastShadow >= 1000/31) renderer.shadowMap.needsUpdate = true;
    if (renderer.shadowMap.needsUpdate) lastShadow = time;
    effects.group.visible = motion && !view.overview;
    if (effects.group.visible && !cover) effects.draw(actors,view.index,now,focus, frost.value);
    if (lens) lens.render(scene,range,view.mode==='close');
    else renderer.render(scene,camera);
    if (!last) firstFrame?.();
    last = time;
    // A settled overview, empty plot or reduced-motion scene sleeps until
    // input, a layout change or an asset arrival. Snow still needs frames.
    if (motion && (gliding || animated || season !== frost.value || (!cover && !view.overview && frost.value > .5))) {
      frame=requestAnimationFrame(render);
    }
  }

  function zoom(delta:number) {
    hideHover();
    if (view.overview) overviewScale = clamp(overviewScale*Math.exp(-delta), .68, 1.32);
    else radius=clamp(radius*Math.exp(-delta),view.mode==='close'?.42:1.65,21);
    invalidate();
  }
  function orbit(dx:number,dy:number) {
    yaw+=dx;
    pitch = view.overview ? clamp(pitch+dy,.78,1.48)
      : clamp(pitch+dy,-Math.asin(Math.min(.98,Math.max(0,aim.y-.18)/radius)),1.34);
    invalidate();
  }
  const ray = new Raycaster();
  function hit(e:PointerEvent) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height),camera);
    // Convert the portrait cutaway from camera depth to distance along this ray.
    const cosine = ray.ray.direction.dot(camera.getWorldDirection(new Vector3()));
    let nearest = Infinity;
    let result: Figure | undefined;
    for (const actor of actors.values()) {
      if (!actor.root.visible || !actor.pick || actor.alpha <= .2 || actor.figure.ghost) continue;
      const distance = actor.pick(ray.ray, actor.cutaway.value * .92 / cosine);
      if (distance < nearest) {
        nearest = distance;
        result = actor.figure;
      }
    }
    return result;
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
    if (f && motion) {
      const actor = actors.get(f.id);
      if (actor) actor.reaction = performance.now()/1000;
    }
    pick(f,!!f && lastId===f.id && e.timeStamp-lastTap<420);
    lastId=view.overview ? undefined : f?.id;
    lastTap=e.timeStamp;
  },{signal});
  canvas.addEventListener('lostpointercapture',e=>{touches.delete(e.pointerId);drag=undefined;},{signal});
  canvas.addEventListener('wheel',e=>{
    if (cover && mobile) return;
    e.preventDefault();
    zoom(clamp(-e.deltaY*.002,-.32,.32));
  },{signal,passive:false});
  signal.addEventListener('abort',()=>{
    if (bookmark && initialized) {
      bookmark.current = home ?? (view.mode === 'close' ? prior : currentCamera());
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
    if (value) dirty = true;
    if (value && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  },reset:()=>frameView(true),invalidate};
}
