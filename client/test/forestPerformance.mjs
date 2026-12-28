// Optional production check. Measure actual WebGL submissions, including
// instancing, shadows and postprocessing, without adding hooks to gameplay.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const root = resolve(import.meta.dirname,'..');
const baseline = process.argv[2];
const server = await preview({
  root, configFile:false, build:{ outDir:baseline ? resolve(baseline) : 'dist' },
  preview:{ host:'127.0.0.1', port:0 },
});

function instrument() {
  const gl = WebGL2RenderingContext.prototype;
  const viewport = gl.viewport;
  let shadow = false;
  gl.viewport = function(x,y,w,h) {
    shadow = w === h && (w === 3072 || w === 1024);
    return viewport.apply(this,arguments);
  };
  const stats = window.submissions = { calls:0, triangles:0, shadows:0, bones:0, links:0, firstRig:0 };
  const link = gl.linkProgram;
  gl.linkProgram = function(...args) {
    stats.links++;
    return link.apply(this,args);
  };
  const upload = gl.texSubImage2D;
  gl.texSubImage2D = function(...args) {
    // The only small, square float textures in this scene are bone palettes.
    if (args[4] === args[5] && args[4] <= 64 && args[7] === this.FLOAT) {
      stats.firstRig ||= Math.round(performance.now());
      stats.bones++;
    }
    return upload.apply(this,args);
  };
  for (const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) {
    const draw = gl[name];
    const count = name.startsWith('drawElements') ? 1 : 2;
    const instanced = name.endsWith('Instanced');
    gl[name] = function(...args) {
      if (args[0] === this.TRIANGLES) {
        stats.calls++;
        stats.triangles += args[count]/3 * (instanced ? args.at(-1) : 1);
        if (shadow) stats.shadows++;
      }
      return draw.apply(this,args);
    };
  }
}

async function orbit(page, name) {
  // Loading the renderer and finishing the models are separate events.
  // Wait for several quiet frames after the last WebGL submission.
  await page.waitForFunction(async () => {
    const { calls } = window.submissions;
    for (let i=0;i<10;i++) await new Promise(requestAnimationFrame);
    return calls > 0 && calls === window.submissions.calls;
  });
  const results = await page.evaluate(async () => {
    const next = () => new Promise(requestAnimationFrame);
    const stats = window.submissions;
    const frames = [];
    let previous = await next();
    for (let i=0;i<54;i++) {
      stats.calls = stats.triangles = stats.shadows = stats.bones = 0;
      document.body.dispatchEvent(new KeyboardEvent('keydown',{ key:'d', bubbles:true }));
      const time = await next();
      frames.push({ ...stats, ms:time-previous });
      previous = time;
    }
    stats.calls = 0;
    for (let i=0;i<5;i++) await next();
    return { frames, extra:stats.calls };
  });
  const { frames, extra } = results;
  const avg = key => Math.round(frames.reduce((n,f) => n+f[key],0)/frames.length);
  const times = frames.map(f=>f.ms).sort((a,b)=>a-b);
  console.log(name, { triangles:avg('triangles'), calls:avg('calls'), shadowCalls:avg('shadows'),
    boneUploads:avg('bones'), p50:times[27].toFixed(1), p95:times[51].toFixed(1), extra });
  assert(frames.every(f=>f.triangles > 0), 'Every camera input should paint');
  if (!baseline) {
    assert.equal(extra,0,'Reduced motion must settle after the last input');
    if (name === 'overview') {
      assert(frames.every(f=>!f.shadows),'Orbit rebuilt a static shadow map');
      assert(frames.every(f=>!f.bones),'Orbit uploaded a stationary rig');
    } else assert(frames.some(f=>f.shadows),'Foreground visibility changes must refresh shadows');
  }
}

async function switchTrees(page) {
  await page.keyboard.press('Escape');
  await page.locator('.tree-nav').waitFor();
  await page.emulateMedia({ reducedMotion:'no-preference' });
  const result = await page.evaluate(async () => {
    const stats = window.submissions;
    const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
    const next = () => new Promise(requestAnimationFrame);
    const tree = () => document.querySelector('.tree-nav small').textContent;
    const samples = [];
    for (let i=0;i<8;i++) {
      const key = i%2 ? 'ArrowLeft' : 'ArrowRight';
      const before = tree(), links = stats.links;
      document.body.dispatchEvent(new KeyboardEvent('keydown',{ key, bubbles:true }));
      await wait(320);
      samples.push({ changed:tree() !== before, links:stats.links-links });
    }
    stats.bones = 0;
    for (let i=0;i<12;i++) await next();
    return { samples, bones:stats.bones, firstRig:stats.firstRig, links:stats.links };
  });
  const relinks = result.samples.slice(2).reduce((n,sample)=>n+sample.links,0);
  console.log('switches', { firstRigMs:result.firstRig, programs:result.links, relinks });
  assert(result.samples.every(sample=>sample.changed),'Tree shortcut did not change the plot');
  assert(result.bones > 0,'Animations did not resume after leaving overview');
  if (!baseline) assert.equal(relinks,0,'Revisiting the same plots relinked a material');
}

let browser;
try {
  browser = await chromium.launch(process.platform === 'darwin'
    ? { channel:'chrome', args:['--enable-gpu','--use-angle=metal'] }
    : { args:['--enable-unsafe-swiftshader'] });
  for (const phone of [false,true]) {
    const page = await browser.newPage({
      viewport:phone ? { width:390,height:844 } : { width:1440,height:900 },
      locale:'en-US', isMobile:phone, hasTouch:phone, deviceScaleFactor:1, reducedMotion:'reduce',
    });
    await page.addInitScript(instrument);
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{ if (message.type()==='error') errors.push(message.text()); });
    await page.goto(server.resolvedUrls.local[0]+'?practice=1',{ waitUntil:'networkidle' });
    await page.locator('.glade[data-scene=ready]').waitFor();
    console.log(page.viewportSize(),await page.locator('.glade canvas').evaluate(canvas => {
      const gl = canvas.getContext('webgl2');
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    }));
    await orbit(page,'ground');
    await page.getByRole('button',{ name:'3D overview' }).click();
    await page.locator('.overview-marker:visible').nth(4).waitFor();
    await orbit(page,'overview');
    await switchTrees(page);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
