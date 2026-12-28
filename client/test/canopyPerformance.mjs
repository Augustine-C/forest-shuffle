// Optional hardware probe. Run after the root build, with an optional client dist path.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { compose } from '../src/components/forest/composition.ts';

const { createEnhancedCard } = createRequire(import.meta.url)('../../server/dist/server/src/game/cards.js');
let serial = 1;
const card = id => ({ ...createEnhancedCard(id), cardId:serial++ });
const forest = Array.from({length:19},(_,i)=>({
  tree:card([33,24,43,10,17][i%5]),
  left:[{card:card(81),speciesIndex:0}], right:[{card:card(110),speciesIndex:1}],
  top:[{card:card(132),speciesIndex:0}], bottom:[{card:card(157),speciesIndex:1}],
}));
const figures = compose(forest,0);
assert.equal(figures.length,19*5);
const root = resolve(import.meta.dirname,'..');
const outDir = process.argv[2] ? resolve(process.argv[2]) : resolve(root,'dist');
const bundles = readdirSync(resolve(outDir,'assets')).filter(f=>/^renderer-.*\.js$/.test(f));
assert.equal(bundles.length,1,'Expected one production renderer chunk');
const rendererUrl = '/assets/'+bundles[0];

// Only the isolated fixture uses a synchronous animation scheduler. Group six
// real renders per GPU query to reduce timer noise, then poll asynchronously.
async function probe({ mode, count }) {
  const gl = document.querySelector('canvas').getContext('webgl2');
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) throw new Error('WebGL 2 GPU timers unavailable');
  const { grove, show } = window;
  show(mode);
  grove.reset();
  const wait = () => new Promise(requestAnimationFrame);
  for (let i=0;i<6;i++) await wait();
  const queue = [], samples = [];
  const frames = 6;
  gl.getParameter(ext.GPU_DISJOINT_EXT);
  const poll = () => {
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) throw new Error('Discard disjoint GPU timings');
    while (queue.length && gl.getQueryParameter(queue[0],gl.QUERY_RESULT_AVAILABLE)) {
      const query = queue.shift();
      samples.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6/frames);
      gl.deleteQuery(query);
    }
  };
  const native = window.requestAnimationFrame;
  const deadline = performance.now()+30000;
  for (let i=0;i<count;i++) {
    const query = gl.createQuery();
    let pending;
    window.requestAnimationFrame = callback => { pending = callback; return 1; };
    gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
    try {
      for (let step=0;step<frames;step++) {
        pending = undefined;
        grove.orbit(Math.PI*2/count/frames,0);
        if (!pending) throw new Error('Orbit did not request a render');
        pending(performance.now());
      }
    } finally {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      window.requestAnimationFrame = native;
    }
    queue.push(query);
    if (i%6 === 5) await wait();
    poll();
  }
  while (queue.length) {
    if (performance.now()>deadline) throw new Error('GPU timing timeout');
    await wait();
    poll();
  }
  return samples;
}

async function measure(browser, url, touch) {
  const viewport = touch ? {width:390,height:844} : {width:1440,height:900};
  const page = await browser.newPage({
    viewport, hasTouch:touch, isMobile:touch, deviceScaleFactor:1, reducedMotion:'reduce',
  });
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{ if (msg.type()==='error') errors.push(msg.text()); });
  await page.route('**/test.html',route=>route.fulfill({
    contentType:'text/html',
    body:'<meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<style>body{margin:0}canvas{width:100vw;height:100vh}.markers{position:absolute;inset:15% 6% 32%}</style>'+
      '<div><canvas></canvas><div class="markers"></div></div>',
  }));
  await page.goto(url+'test.html');
  const gpu = await page.evaluate(async ({figures,rendererUrl})=>{
    const { createRenderer } = await import(rendererUrl);
    const canvas = document.querySelector('canvas');
    const noop = () => {};
    const ready = Promise.withResolvers();
    const timer = setTimeout(()=>ready.reject(new Error('First frame timeout')),30000);
    window.grove = createRenderer(canvas,false,new AbortController().signal,noop,
      ()=>{ throw new Error('Renderer failed'); },noop,undefined,ready.resolve);
    window.show = mode => window.grove.setFigures(figures,{
      index:0, winter:0, overview:mode==='overview', mode:mode==='overview'?'forest':mode,
    });
    window.show('forest');
    await ready.promise;
    clearTimeout(timer);
    const gl = canvas.getContext('webgl2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown GPU';
  },{figures,rendererUrl});
  const raw = process.env.CANOPY_SAMPLES === '1';
  if (!raw) console.log(viewport,gpu);
  await page.waitForLoadState('networkidle');
  for (const mode of ['forest','canopy','overview']) {
    await page.evaluate(probe,{ mode, count:8 });
    const times = await page.evaluate(probe,{ mode, count:24 });
    assert.deepEqual(errors,[]);
    assert(times.every(ms=>Number.isFinite(ms) && ms>0),'Invalid GPU timings');
    if (raw) {
      console.log(JSON.stringify({viewport,gpu,mode,times}));
      continue;
    }
    times.sort((a,b)=>a-b);
    const percentile = q => times[Math.floor(times.length*q)].toFixed(2);
    console.log(mode,'GPU ms/frame (6-frame batches) p50',percentile(.5),'p90',percentile(.9));
  }
  await page.close();
}

const server = await preview({root,configFile:false,build:{outDir},preview:{host:'127.0.0.1',port:0}});
let browser;
try {
  const mac = process.platform === 'darwin';
  browser = await chromium.launch({
    channel:mac?'chrome':undefined, args:mac?['--enable-gpu','--use-angle=metal']:['--enable-gpu'],
  });
  for (const touch of [false,true]) await measure(browser,server.resolvedUrls.local[0],touch);
} finally {
  await browser?.close();
  await server.close();
}
