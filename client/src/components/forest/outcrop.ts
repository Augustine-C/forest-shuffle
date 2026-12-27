import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { Figure } from './composition';

// A level shelf under the feet gives way to broken ledges. Shared angular
// samples keep the layers joined and the waterline continuous at every LOD.
export function outcrop(kind: NonNullable<Figure['ground']>, random: () => number) {
  const pond = kind==='pond', soil = kind==='mound';
  const n = pond?32:14;
  const profiles: [number, number, string][] = pond
    ? [[1.06,-.8,'#234432'],[1,.34,'#424d23'],[.96,.48,'#556232'],[.91,.36,'#46675a'],[.73,.36,'#498a80'],[.37,.36,'#224f59']]
    : soil
      ? [[1.1,-.3,'#412a26'],[.9,.38,'#724025'],[.64,.87,'#99522b'],[.36,1,'#663521']]
      : [[1.04,-.4,'#343737'],[1.04,.24,'#4e5041'],[.92,.46,'#64594e'],[.94,.52,'#493d38'],
         [.86,.79,'#71685b'],[.74,1,'#8b836b']];
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const c = new Color();
  for(let i=0;i<n;i++) {
    const a = (i+random()*.44)*2*Math.PI/n;
    const shape = .99+.2*(random()-.5)+.13*Math.cos(3*a+.34)+.068*Math.sin(5*a);
    const tilt = .17*Math.sin(2*a+.2)+.06*Math.cos(a*5.5);
    const moss = !soil && !pond && random()>.58;
    for (let j=0;j<profiles.length;j++) {
      const [r,y,paint] = profiles[j];
      const radius = r*(shape+(random()-.5)*.065);
      const cap = j===profiles.length-1 || (pond && j>=3);
      const h = cap ? y : y+(pond ? .25*(random()-.5) : tilt+.08*(random()-.5));
      positions.push(radius*Math.cos(a),h,radius*Math.sin(a));
      c.set(moss && j>=4?'#788340':paint).multiplyScalar(.8+random()*.4);
      colors.push(c.r,c.g,c.b);
      if(j===0) continue;
      const u = i*profiles.length+j, v = ((i+1)%n)*profiles.length+j;
      indices.push(u-1,u,v,v,v-1,u-1);
    }
  }
  const mid = positions.length/3;
  positions.push(0,pond?.36:1,0);
  c.set(pond?'#356365':soil?'#502b1e':'#928979');
  colors.push(c.r,c.g,c.b);
  for(let i=0;i<n;i++) indices.push(mid,((i+1)%n+1)*profiles.length-1,(i+1)*profiles.length-1);
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}
