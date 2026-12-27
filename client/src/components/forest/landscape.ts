import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry
} from 'three';
import { woodlandLight, naturalLight } from './surfaces';
import { paintedGround, paintedGrass } from './paint';
import type { Actor } from './models';
import { footprints, plot, type Figure } from './composition';

export function seed(value: number) {
  return () => {
    value = (Math.imul(value,1664525)+1013904223)>>>0;
    return value/4294967296;
  };
}

// Bake one contiguous band of native grasses, wildflowers and fallen leaves per habitat.
function meadow(painted = false) {
  const random = seed(678);
  const positions: number[] = [], colors: number[] = [];
  const color = new Color();
  function point(x:number,y:number,z:number,k:number) {
    positions.push(x,y,z);
    colors.push(color.r*k,color.g*k,color.b*k);
  }
  const rim = [[0,0],[.33,.81],[.61,1],[.84,.69],[1,0],[.79,-.74],[.49,-.97],[.23,-.58]];
  // Folded blades and paired leaflets catch light on different planes.
  function leaf(x:number,y:number,z:number,a:number,length:number,width:number,rise:number) {
    const dx = Math.cos(a), dz = Math.sin(a);
    if (painted) {
      // A curved blade grows in a shallow arc, then rolls back at the tip.
      // Paint a single body gradient across it instead of lighting each face.
      const roll = .37*Math.cos(5*a+x);
      function bladePoint(u:number,v:number) {
        const arch = Math.sin(Math.PI*u);
        const shift = width*(v+roll*arch);
        point(x+length*dx*u+dz*shift, y+rise*u+width*(.96*arch+roll*v),
          z+length*dz*u-dx*shift,.20+.86*u+.26*arch+.08*v);
      }
      for (let i=0;i<rim.length;i++) {
        const a = rim[i], b = rim[(i+1)%rim.length];
        bladePoint(a[0],a[1]); bladePoint(b[0],b[1]); bladePoint(.51,0);
      }
      return;
    }
    for (const side of [-1,1]) {
      const midX = x+dx*length*.43+dz*width*side;
      const midZ = z+dz*length*.43-dx*width*side;
      point(x,y,z,.42);
      point(midX,y+rise*.57,midZ,.82);
      point(x+dx*.51*length,y+rise*.62+width*.38,z+dz*.51*length,1);
      point(x+dx*.51*length,y+rise*.62+width*.38,z+dz*.51*length,1);
      point(midX,y+rise*.57,midZ,.82);
      point(x+dx*length,y+rise,z+dz*length,1.18);
    }
  }
  for (let i=0;i<(painted?135:3650);i++) {
    const a = random()*6.283, r = 4.9*Math.sqrt(random());
    const x = Math.sin(a)*r, z = Math.cos(a)*r;
    const grass = .58+.27*Math.sin(x*2+z)+.18*Math.cos(z*4-x*2);
    if (painted && r<3.13 && r>.9) continue;
    if (r<.43 || (grass<.42 && random()<.77)) continue;
    if (painted) {
      const length = .048+random()*.135;
      for(let k=0;k<7;k++) {
        color.setHSL(.172+random()*.093,.56,.081+random()*.117);
        const extent = length*(.5+random()*.7);
        leaf(x,0,z,a+k*2.4,extent,extent*(.15+.066*Math.sin(a+k)),extent*(.25+random()*.55));
      }
      continue;
    }
    const height = (.065+random()*.18)*grass*(r<2.65?.53:1.23);
    color.setHSL(.18+random()*.069,.33+random()*.32,.16+random()*.235);
    for (let k=0;k<5;k++) {
      const a = k*2.4+i;
      const dx = Math.cos(a), dz = Math.sin(a);
      const w = .002+random()*.006, h=height*(.6+random()*.75);
      const bend = h*random()*.77;
      const mx=x+dx*bend*.36, mz=z+dz*bend*.36;
      point(x-dz*w,0,z+dx*w,.22);
      point(x+dz*w,0,z-dx*w,.28);
      point(mx-dz*w*.63,h*.61,mz+dx*w*.63,.86);
      point(x+dz*w,0,z-dx*w,.28);
      point(mx+dz*w*.63,h*.61,mz-dx*w*.63,.95);
      point(mx-dz*w*.63,h*.61,mz+dx*w*.63,.86);
      point(mx-dz*w*.63,h*.61,mz+dx*w*.63,.86);
      point(mx+dz*w*.63,h*.61,mz-dx*w*.63,.95);
      point(x+dx*bend,h,z+dz*bend,1.44);
    }
    if (r>2.64 && random()<.045) {
      for(let k=0;k<6;k++) {
        color.setHSL(.208+random()*.044,.49,.19+random()*.12);
        const size=.098+.17*random();
        leaf(x,0,z,a+k*2.4,size,size*.18,.054+.116*random());
      }
    }
    if (r>2.7 && random()<.021) {
      color.set(random()>.5?'#e9e0c0':'#e8b540');
      for(let k=0;k<5;k++) leaf(x,height,z,k*1.256,.028,.009,.011);
    }
    if(random()<.116) {
      color.setHSL(.046+random()*.074,.34+random()*.37,.18+random()*.2);
      leaf(x,.004,z,random()*6.28,.062+random()*.095,.023,random()*.014);
    }
  }
  // Clusters of broad, overlapping shade leaves around the roots and
  // edges of the glade. Keep the animal positions and perch in clear view.
  if (painted) for (let i=0;i<18;i++) {
    const a = i*2.4, r = i<6 ? 1.22 : 4.78;
    const x = r*Math.cos(a), z = r*Math.sin(a);
    if (i<6 && z>.2) continue;
    const size = i<6 ? .25 : .21+.13*Math.cos(i);
    for (let j=0;j<6;j++) {
      const u=x+size*(random()-.5), v=z+size*(random()-.5);
      const h = size*(.38+random()*.7);
      for (let k=0;k<8;k++) {
        const length = size*(.54+.69*random());
        color.setHSL(.176+.088*random(),.57,.05+.079*random()+.085*k/9);
        leaf(u,0,v,a+k*2.4,length,length*(.237+.093*Math.sin(a+j)),h*(.15+.71*k/9));
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function landscape(frost: { value: number }) {
  const group = new Group();
  const turf = new MeshLambertMaterial({color:'#839844'});
  turf.onBeforeCompile = shader => {
    woodlandLight(shader);
    shader.uniforms.frost = frost;
    shader.vertexShader = 'varying vec2 land;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nland=position.xy;');
    shader.fragmentShader = `varying vec2 land;
      uniform float frost;
      float hashLand(vec2 v){return fract(sin(dot(v,vec2(31.1,71.7)))*2481.197);}
      float nLand(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hashLand(i),hashLand(i+vec2(1.,0.)),f.x),mix(hashLand(i+vec2(0.,1.)),hashLand(i+1.),f.x),f.y);
      }\n`+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float moss=nLand(land*1.8)*.4+nLand(land*8.)*.18+nLand(land*39.)*.13;
        float paths=nLand(land*.29)*.65+nLand(land*.68)*.23+moss*.42;
        float light=nLand(land*.61)*.76 + moss;
        diffuseColor.rgb=mix(vec3(.149,.091,.045),vec3(.083,.134,.034),smoothstep(.32,.63,paths));
        float litter=texture2D(detailMap,land*.44).g;
        diffuseColor.rgb*=pow(max(.16,light+.22),1.75)*(.46+litter);
        diffuseColor.rgb+=vec3(.094,.066,.037)*smoothstep(.58,.81,litter);
        float hoar = smoothstep(.48,.73,paths+.25*litter) * smoothstep(.5,1.,frost);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.51,.62,.71)*light,hoar*.84);
      `);
  };
  let field: MeshLambertMaterial | undefined;
  let broad: BufferGeometry | undefined;
  const floor = new Mesh(new PlaneGeometry(260,260),turf);
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -.004;
  floor.receiveShadow = true;
  group.add(floor);
  let fine: BufferGeometry | undefined;
  const grass = new InstancedMesh(new BufferGeometry(),new MeshLambertMaterial({vertexColors:true,side:DoubleSide}),20);
  const blades = grass.material;
  const leaves = paintedGrass();
  naturalLight(blades);
  grass.receiveShadow = true;
  grass.frustumCulled = false;
  group.add(grass);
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
      if (!root.visible || !visual?.visible || figure.ghost || active==='arrive' || figure.at[1] > .01) continue;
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
  const rock = new IcosahedronGeometry(1,2);
  const coords = rock.getAttribute('position');
  for (let i=0;i<coords.count;i++) {
    const x = coords.getX(i), y = coords.getY(i), z = coords.getZ(i);
    const s = 1+.12*Math.sin(5*x-2*z)*Math.cos(6*y+3*z);
    coords.setXYZ(i,s*x,s*y,s*z);
  }
  rock.computeVertexNormals();
  const colors = {rock:'#787568',pond:'#497e7d',mound:'#714728'};
  const props = new Map<string,InstancedMesh>();
  for (const [key,color] of Object.entries(colors)) {
    const m = new InstancedMesh(rock,new MeshStandardMaterial({color,roughness:key==='pond'?.14:.91}),256);
    naturalLight(m.material);
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.castShadow = key!=='pond';
    group.add(m);
    props.set(key,m);
  }
  function layout(figures: Figure[], focus: number, painted = false) {
    floor.material = painted ? (field ??= paintedGround(frost)) : turf;
    grass.material = painted ? leaves : blades;
    grass.geometry = painted ? (broad ??= meadow(true)) : (fine ??= meadow());
    const points = figures.filter(f=>f.treeIndex!==undefined && !f.slot).map(f=>f.at);
    const center = points[focus] ?? plot(focus);
    if (!points.length) points.push(plot(0));
    for (const m of props.values()) m.count=0;
    grass.count = shadows.count = 0;
    const matrix = new Matrix4();
    for (let i=0;i<Math.max(19,points.length+6);i++) {
      const [x,,z] = points[i] ?? plot(i);
      if (Math.hypot(x-center[0],z-center[2])>17) continue;
      if (Math.hypot(x-center[0],z-center[2])<11 && grass.count<20) {
        grass.setMatrixAt(grass.count++,matrix.makeRotationY(i*1.7).setPosition(x,0,z));
      }
      const random = seed(9737+i);
      for (let j=0;j<(painted?3:8);j++) {
        const a = random()*6.28, radius = .086+random()*.39;
        const stones = props.get('rock')!;
        stones.setMatrixAt(stones.count++,matrix.makeScale(radius,radius*.78,radius*.95)
          .setPosition(x+Math.cos(a)*3.55,-.086,z+Math.sin(a)*3.55));
      }
    }
    for (const f of figures) {
      if (!f.ghost && f.at[1]<.4 && !f.floating && shadows.count<256) {
        const spread = f.slot || f.treeIndex===undefined ? 1.12 : .6;
        shadows.setMatrixAt(shadows.count++,matrix.makeScale(f.size*spread,1,f.size*spread*(f.slot ? .58 : 1))
          .setPosition(f.at[0],.002,f.at[2]));
      }
      if (!f.ground || Math.hypot(f.at[0]-center[0],f.at[2]-center[2])>17) continue;
      const ground = props.get(f.ground)!;
      const [x,,z] = f.at;
      const pond = f.ground==='pond';
      ground.setMatrixAt(ground.count++,matrix.makeScale(f.size*.66,pond?.018:f.at[1]*1.1,f.size*.43).setPosition(x,-.009,z));
    }
    restingShadows = shadows.count;
    for(const m of [grass,shadows,...props.values()]) m.instanceMatrix.needsUpdate = true;
  }
  return { group, layout, contacts, dispose() {
    shadows.geometry.dispose(); shadows.dispose(); shade.dispose();
    turf.dispose(); floor.geometry.dispose(); rock.dispose(); fine?.dispose(); broad?.dispose(); field?.dispose();
    grass.dispose(); blades.dispose(); leaves.dispose();
    for(const m of props.values()) {
      m.dispose();
      (m.material as MeshLambertMaterial).dispose();
    }
  }};
}
