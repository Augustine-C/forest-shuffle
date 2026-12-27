import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { Position } from './composition';

// Bake pigment and folds into a few reusable plant communities. All strokes
// are opaque triangles, including the tiny petals and fern leaflets.
export function patch(kind: 'fern' | 'meadow' | 'litter', random: () => number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const color = new Color();
  function vertex(x:number,y:number,z:number,value:number) {
    positions.push(x,y,z);
    colors.push(color.r*value,color.g*value,color.b*value);
    return positions.length/3-1;
  }
  function blade([x,y,z]: Position, a:number, length:number, width:number, rise:number, arch:number) {
    const u = Math.cos(a), v = Math.sin(a);
    const half = length*.54, h = y+rise*.54+arch;
    const base = vertex(x,y,z,.34);
    const left = vertex(x+half*u-v*width,h,z+half*v+u*width,.65);
    const vein = vertex(x+half*u,h+width*.39,z+half*v,1.12);
    const right = vertex(x+half*u+v*width,h-width*.2,z+half*v-u*width,.5);
    const tip = vertex(x+length*u,y+rise,z+length*v,1.38);
    indices.push(base,left,vein,base,vein,right,left,tip,vein,vein,tip,right);
  }
  const pick = (palette:string[]) => color.set(palette[Math.floor(random()*palette.length)]);
  const greens = ['#456535','#738138','#7e912f','#486f42','#526c27'];
  const ochres = ['#ca7728','#b79438','#9e5022','#685023','#edb548','#836632'];
  // Slender stems with a handful of angular daubs for an open flower.
  function bloom(x:number,z:number,h:number,a:number) {
    color.set('#9c9c43');
    const tip: Position = [x+.07*Math.cos(a),h,z+.07*Math.sin(a)];
    blade([x,-.01,z],a,.07,.007,h+.01,0);
    pick(['#f3cc62','#fff3c9','#ffe79d','#edaa38']);
    for(let k=0;k<5;k++) blade(tip,a+k*1.257,.047,.022,.016+.012*Math.cos(k),.01);
    color.set('#ec8424');
    blade(tip,a,.016,.02,.03,0);
  }
  if (kind==='fern') {
    for (let j=0;j<8;j++) {
      const a = j*2.4, r = .23+random()*.39;
      const h = .19+random()*.34, bend = .09+r*.23;
      const spine = (t:number):Position => [r*t*Math.cos(a),-.032+h*t+4*bend*t*(1-t),r*t*Math.sin(a)];
      for(let k=0;k<9;k++) {
        const t = k/9, base = spine(t);
        color.set('#9ca342');
        blade(base,a,r/9,.009,spine(t+1/9)[1]-base[1],.002);
        if (!k) continue;
        const len = (.055+.123*Math.sin(Math.PI*(t+.06)))*(.75+.49*r);
        for (const sign of [-1,1]) {
          pick(greens);
          blade(base,a+sign*(1.28-.77*t),len,.248*len,len*(.47-.53*t),.028);
        }
      }
    }
  }
  const clumps = kind==='meadow'?10:kind==='litter'?13:8;
  for(let i=0;i<clumps;i++) {
    const angle = i*2.4, r = .07+random()*.42;
    const x = Math.cos(angle)*r, z = Math.sin(angle)*r;
    if (kind==='litter') {
      pick(ochres);
      const l = .057+.134*random();
      blade([x,.002,z],angle,l,l*.24,.006+random()*.027,.011);
    }
    const broad = i%3===1;
    const h = kind==='litter' ? .037 : .085+random()*.188;
    const count = kind==='litter'?3:8;
    for(let k=0;k<count;k++) {
      pick(greens);
      const length = h*(.28+.85*random());
      blade([x,-.017,z],angle+k*2.4,length,broad?.28*length:.017,h*(.24+k/count),length*.31);
    }
    if (kind==='meadow' && i%2===0) bloom(x,z,h*1.38,angle);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
