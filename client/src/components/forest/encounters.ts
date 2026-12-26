import { Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, RingGeometry, Vector3 } from 'three';
import { offset, type Figure } from './composition';
import type { Actor } from './models';

// Local effects share two small draw calls. None of the movement changes logical slots.
export function encounters() {
  const group = new Group();
  const bits = new InstancedMesh(new IcosahedronGeometry(1,1),new MeshLambertMaterial(),80);
  const ripples = new InstancedMesh(new RingGeometry(.96,1,36),
    new MeshBasicMaterial({color:'#b7e7d0',opacity:.55,transparent:true,depthWrite:false}),32);
  group.add(bits,ripples);
  bits.frustumCulled = ripples.frustumCulled = false;
  const matrix = new Matrix4(), color = new Color(), scale = new Vector3();
  const point = (p: Figure['at'],tint:string,x:number,y:number,z:number,angle=0)=>{
    if (bits.count>=80) return;
    bits.setMatrixAt(bits.count,matrix.makeRotationZ(angle).scale(scale.set(x,y,z)).setPosition(...p));
    bits.setColorAt(bits.count++,color.set(tint));
  };

  function draw(actors:Map<string,Actor>,index:number,now:number) {
    bits.count = ripples.count = 0;
    for(const actor of actors.values()) {
      const f = actor.figure;
      if (f.ghost || f.treeIndex!==index || !actor.visual) continue;
      const t = now + actor.phase;
      const age = now-(actor.start??-10);
      const cue = now-(actor.reaction??-10);
      if (f.ground==='pond') {
        const r = f.size*(.22+.18*(t%1));
        ripples.setMatrixAt(ripples.count++,matrix.makeRotationX(-Math.PI/2)
          .scale(scale.set(r,.86*r,1)).setPosition(f.at[0],.011,f.at[2]));
      }
      if (f.name==='Fireflies') {
        for(let i=0;i<8;i++) {
          const a = t*.8+i*4;
          const r = .008+.014*Math.max(0,Math.sin(i+t*2.4));
          const p = offset(f.at,[Math.sin(a)*.53,.23*Math.sin(a*.7)+.06,Math.cos(a)*.31]);
          point(p,'#ffff6a',r,r,r);
        }
      }
      if (f.name==='GreatSpottedWoodpecker' && age>1 && t%5.4<1.15) {
        for(let i=0;i<10;i++) {
          const d = t%5.4-i*.078;
          if(d<0 || d>.43) continue;
          const p = offset(f.at,[Math.sin(i)*d,.25+d*(1-6*d),-.21+d*.65]);
          point(p,'#bc884e',.018,.009,.006,t*8+i);
        }
      }
      if (f.name==='RedSquirrel' && cue>=0 && cue<2.9) {
        const size = .046*Math.min(1,cue*6,(2.9-cue)*4);
        const p = offset(f.at,[.24,.35,.085],f.size,f.angle);
        point(p,'#b66a29',size,size*1.45,size);
        point(offset(p,[0,size,0]),'#573321',size*1.17,size*.58,size*1.17);
      }
      if (f.arrival==='grow' && !f.slot && age>=0 && age<1.6) {
        for(let i=0;i<15;i++) {
          const d=age/1.6, a=i*2.4+d*3.3;
          const size=.04*Math.sin(d*Math.PI);
          const p=offset(f.at,[Math.cos(a)*.2*d,d*(.23+(i%4)*.1),Math.sin(a)*.2*d],f.size);
          point(p,i%2?'#ccd776':'#a0b14a',size,size*1.8,size*.36,a);
        }
      }
    }
    bits.instanceMatrix.needsUpdate = ripples.instanceMatrix.needsUpdate = true;
    if (bits.instanceColor) bits.instanceColor.needsUpdate=true;
  }
  return {group,draw,dispose(){
    for (const effect of [bits,ripples]) {
      effect.dispose();
      effect.geometry.dispose();
      effect.material.dispose();
    }
  }};
}
