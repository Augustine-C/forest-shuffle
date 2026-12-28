import {
  Color, Group, Vector3, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry
} from 'three';
import { landform, relief } from './terrain';
import { patch } from './undergrowth';
import { foliageCulling } from './foliage';
import { outcrop } from './outcrop';
import { paintedBank, paintedGround, paintedGrass } from './paint';
import type { Actor } from './models';
import { footprints, plot, type Figure } from './composition';
import { seed } from './seed';

export function landscape(frost: { value: number }, mobile: boolean) {
  const group = new Group();
  const aerial = { value: 0 };
  const floor = new Mesh(new PlaneGeometry(),paintedGround(frost,aerial));
  floor.receiveShadow = true;
  group.add(floor);
  const plants = paintedGrass(frost);
  const cover = (kind: Parameters<typeof patch>[0], id: number) =>
    new InstancedMesh(patch(kind,seed(id)),plants,256);
  const fern = cover('fern',819), flowers = cover('meadow',113), litter = cover('litter',440);
  const foliage = [fern,flowers,litter];
  const plantsInView = foliageCulling(foliage);
  for (const m of foliage) {
    m.receiveShadow = true;
    group.add(m);
  }
  let elevation = relief([]);
  const height = (x:number,z:number) => elevation(x,z);
  let terrainKey = '';
  // Contact shading below feet, roots and small props remains legible under a dense canopy.
  const shade = new MeshBasicMaterial({transparent:true,depthWrite:false,color:'#162817'});
  shade.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 spot;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nspot = position.xz;');
    shader.fragmentShader = 'varying vec2 spot;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= .6*(1.-smoothstep(0.,.5,length(spot)));');
  };
  const shadows = new InstancedMesh(new PlaneGeometry().rotateX(-Math.PI/2),shade,256);
  shadows.frustumCulled=false;
  group.add(shadows);
  const sole = new Matrix4();
  let restingShadows = 0;
  // Small contact patches follow the animated actor, including its turn
  // toward a neighbor. Use the regular cast shadow during the walking clip.
  function contacts(actors: IterableIterator<Actor>) {
    shadows.count = restingShadows;
    for (const {figure,root,visual,active} of actors) {
      if (!root.visible || !visual?.visible || figure.ghost || active==='arrive' || (figure.at[1] > .01 && !figure.ground)) continue;
      const feet = footprints(figure);
      if (!feet || shadows.count+feet.length>shadows.instanceMatrix.count) continue;
      root.updateMatrix();
      for (const [x,,z] of feet) {
        sole.makeScale(.171,1,.114).setPosition(x,.001,z).premultiply(root.matrix);
        shadows.setMatrixAt(shadows.count++,sole);
      }
    }
    if (shadows.count>restingShadows) shadows.instanceMatrix.needsUpdate = true;
  }
  const props = new Map<string,InstancedMesh<ReturnType<typeof outcrop>,MeshLambertMaterial>>();
  for (const key of ['rock','pond','mound'] as const) {
    const material = paintedBank(key);
    const m = new InstancedMesh(outcrop(key,seed(774)),material,key==='rock'?512:256);
    m.receiveShadow = true;
    m.castShadow = key!=='pond';
    group.add(m);
    props.set(key,m);
  }
  const batches = [...foliage,...props.values()];
  const matrix = new Matrix4(), scale = new Vector3();
  const tint = new Color();
  function plant(batch: InstancedMesh,x:number,y:number,z:number,angle:number,size:number) {
    if (batch.count >= batch.instanceMatrix.count) return;
    // Vary a whole tuft at once so its highlights keep their relative values.
    const warmth = Math.sin(x*1.7-z*2.11);
    batch.setColorAt(batch.count,tint.setRGB(.94+.22*warmth,.98+.09*warmth,.95-.18*warmth));
    batch.setMatrixAt(batch.count++,matrix.makeRotationY(angle).scale(scale.setScalar(size)).setPosition(x,y,z));
  }
  const stones = props.get('rock')!;
  function bank(i:number,x:number,z:number,near:boolean,tree?:string) {
    const evergreen = tree==='SilverFir' || tree==='PinusCembra' || tree==='DouglasFir';
    const alpine = tree==='PinusCembra' || tree==='LarixDecidua';
    const random = seed(9737+i*4711);
    // Cluster around a broken crescent of stones. Keep the approaches
    // through the side slots clear and alternate open ground and thickets.
    for(let j=0;j<10;j++) {
      const a = j*2.4+random()*.75+i*1.2;
      const r = 3.66+random()*1.28;
      const u = x+Math.cos(a)*r, v = z+Math.sin(a)*r;
      const size = .63+random()*.65, y = height(u,v);
      const dark = Math.sin(u*.7+v*.42)>.08;
      const tuft = dark || evergreen ? fern : flowers;
      const margin = Math.sin(a)>.35 ? .58 : 1;
      if (near || j%2===0) plant(tuft,u,y-.035,v,a,size*margin);
      if (j%(alpine?2:3)===0 && stones.count < stones.instanceMatrix.count) {
        const radius = size*(.17+.17*random());
        stones.setMatrixAt(stones.count++,matrix.makeRotationY(a)
          .scale(scale.set(radius,.43*radius,.67*radius)).setPosition(u+.19,y-.045,v));
      }
      if (!near) continue;
      const inner = 2.66+.65*Math.cos(a*4);
      if (!evergreen || j%3===0) plant(litter,x+inner*Math.cos(a),0,z+inner*Math.sin(a),-a,size);
      if (j%2===1) plant(flowers,x+3.27*Math.cos(a),0,z+3.27*Math.sin(a),a,size*.52);
    }
    if (!near) return;
    // Frame the clearing with uneven shoulders of bracken, leaving an
    // open path in front of the host and keeping the center unobstructed.
    for (const side of [-1,1]) {
      const a = 1.57+side*(.51+.39*random());
      for (let j=0;j<5;j++) {
        const theta = a+side*(j-2)*.115+.064*Math.sin(i+j);
        const r = 3.2+.65*random();
        const u = x+Math.cos(theta)*r, v = z+Math.sin(theta)*r;
        const size = (.91+random()*.4)*(1-.21*Math.abs(j-2));
        plant((j+i)%2 ? fern : flowers,u,height(u,v)-.009,v,j*2.41,size);
      }
    }
    // Low rosettes in the shade of the roots, away from the bottom card.
    for (let j=0;j<6;j++) {
      const a = 3.12+j*.62;
      const r = 1.01+random()*.41;
      plant(j%2 ? fern : flowers,x+r*Math.cos(a),0,z+r*Math.sin(a),a,.38+.29*random());
    }
  }
  function layout(figures: Figure[], focus: number, overview = false) {
    const hosts = figures.filter(f=>f.treeIndex!==undefined && !f.slot);
    const points = hosts.map(f=>f.at);
    const center = points[focus] ?? plot(focus);
    if (!points.length) points.push(plot(0));
    const key = focus+'|'+points.join('|');
    if (terrainKey!==key) {
      terrainKey = key;
      elevation = relief(points);
      floor.geometry.dispose();
      floor.geometry = landform(center[0],center[2],height);
    }
    for (const m of batches) m.count=0;
    shadows.count = 0;
    for (let i=0;i<points.length;i++) {
      const [x,,z] = points[i];
      const range = Math.hypot(x-center[0],z-center[2]);
      if (overview || range <= (mobile?12:18)) bank(i,x,z,range < (mobile?6:10),hosts[i]?.name);
    }
    for (const f of figures) {
      const distance = Math.hypot(f.at[0]-center[0],f.at[2]-center[2]);
      if (!overview && distance>24) continue;
      if (!f.ghost && f.at[1]<.4 && !f.floating && shadows.count<256) {
        const spread = f.slot || f.treeIndex===undefined ? 1.12 : .6;
        shadows.setMatrixAt(shadows.count++,matrix.makeScale(f.size*spread,1,f.size*spread*(f.slot ? .58 : 1))
          .setPosition(f.at[0],.002,f.at[2]));
      }
      if (!f.ground || (!overview && distance>17)) continue;
      const ground = props.get(f.ground)!;
      if (ground.count >= ground.instanceMatrix.count) continue;
      const [x,,z] = f.at;
      const pond = f.ground==='pond';
      const span = f.size*(pond?.94:.66);
      ground.setMatrixAt(ground.count++,matrix.makeScale(span,pond?.018:f.at[1],span*.69).setPosition(x,pond?-.005:0,z));
      // Broken edges, pebbles and bank plants settle each habitat into
      // the turf. Keep the front edge low so feet remain visible.
      if (f.ground==='mound') continue;
      for (let k=0;k<7 && stones.count<stones.instanceMatrix.count;k++) {
        const a = k*2.4+.31, size = span*(pond?.084:.18)*(1+.38*Math.cos(k*3));
        const u = x+Math.cos(a)*span*.99, v = z+Math.sin(a)*span*.71;
        stones.setMatrixAt(stones.count++,matrix.makeRotationY(a)
          .scale(scale.set(size,size*.58,size*.78)).setPosition(u,0,v));
        if (k%2===0) plant(litter,u,0,v,a,.47);
        if (Math.sin(a)<.15) plant(k%2 ? flowers : fern,u,0,v,a,pond?.48:.65);
      }
    }
    restingShadows = shadows.count;
    shadows.instanceMatrix.needsUpdate = true;
    for (const m of batches) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    plantsInView.capture();
  }
  return { group, layout, update: plantsInView.update, height, contacts, aerial, dispose() {
    shadows.geometry.dispose(); shadows.dispose(); shade.dispose();
    floor.material.dispose(); floor.geometry.dispose(); plants.dispose();
    for (const m of batches) {
      m.dispose();
      m.geometry.dispose();
    }
    for (const m of props.values()) m.material.dispose();
  }};
}
