import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';
import { seed } from './seed.ts';

// A distant silhouette is a flared trunk, a few forks and broad planes of
// foliage. Instancing these avoids a screen of tiny backlit twigs at eye level.
export function treeline(variant: number) {
  const positions: number[] = [], colors: number[] = [];
  const edges: number[] = [];
  const random = seed(1091 + variant*223);
  const color = new Color();
  const prev = new Vector3(), next = new Vector3();
  function face(a:Vector3,b:Vector3,c:Vector3,value:number, foliage = false) {
    const k = value*(.94+random()*.12);
    // The tip of each painted leaf group can break into smaller dabs.
    if (foliage) edges.push(0,1,1);
    else edges.push(-1,-1,-1);
    for (const pt of [a,b,c]) {
      positions.push(pt.x,pt.y,pt.z);
      colors.push(color.r*k,color.g*k,color.b*k);
    }
  }
  function limb(a:Vector3,b:Vector3,r:number,end:number) {
    const axis = b.clone().sub(a).normalize();
    const u = axis.clone().cross(new Vector3(1,0,0)).normalize();
    const v = axis.clone().cross(u);
    const side = (j:number) => u.clone().multiplyScalar(Math.cos(j*Math.PI/3)).addScaledVector(v,Math.sin(j*Math.PI/3));
    color.set('#28474b');
    for(let i=0;i<6;i++) {
      const p=side(i), q=side(i+1);
      const a0=a.clone().addScaledVector(p,r), a1=a.clone().addScaledVector(q,r);
      const b0=b.clone().addScaledVector(p,end), b1=b.clone().addScaledVector(q,end);
      face(a0,a1,b1,1);
      face(b1,b0,a0,1);
    }
  }
  function clump(c:Vector3,r:number,h:number, shrub=false) {
    const top = c.clone().add(new Vector3(-.24*r,h*.72,0));
    // Extend shrub shadows into the turf, keeping the ochre tips aloft.
    const base = c.clone().add(new Vector3(0,shrub ? -c.y-.059 : -.59*h,0));
    const edge = Array.from({length:11},(_,i)=>{
      const a = i*2*Math.PI/11, size = r*(.66+random()*.48);
      return c.clone().add(new Vector3(Math.cos(a)*size,(random()-.5)*h*.7,Math.sin(a)*size));
    });
    // Preserve the bends that define the silhouette. Each small spray is
    // repeated hundreds of times in the grove, so trim its flattest corners.
    const sides = r > .15 ? 9 : r > .09 ? 6 : 5;
    while (edge.length > sides) {
      let smallest = Infinity, remove = 0;
      for (let i=0;i<edge.length;i++) {
        prev.subVectors(edge[(i+edge.length-1)%edge.length],edge[i]);
        next.subVectors(edge[(i+1)%edge.length],edge[i]);
        const area = prev.cross(next).lengthSq();
        if (area < smallest) {
          smallest = area;
          remove = i;
        }
      }
      edge.splice(remove,1);
      // Advance the two omitted face tints to keep every later branch in place.
      random();
      random();
    }
    edge.forEach((p,i)=>{
      const q = edge[(i+1)%edge.length];
      face(top,q,p,1,true);
      face(base,p,q,shrub ? .42 : .75,true);
    });
  }
  // Stagger the heights of the forks. The short trees form a broken
  // second canopy between the tall trunks, just above the undergrowth.
  const height = [1.26,.73,1.14,.95][variant];
  const r = .015+random()*.014;
  const root = new Vector3(0,.09,0);
  const fork = new Vector3(.098*random()-.046,.36*height,0);
  const leader = new Vector3(.14*random()-.06,height,.095*random()-.042);
  limb(new Vector3(),root,r*2.1,r);
  // Break up the long straight edges in the gap below the leaf masses.
  // Overlap the strokes at the elbow to keep the bent trunk continuous.
  const crook = root.clone().lerp(fork,.44);
  crook.z += .013*Math.cos(variant*2);
  crook.x += .008*Math.sin(variant*3);
  limb(root,crook,r,r*.87);
  limb(crook,fork,r*.89,r*.78);
  limb(fork,leader,r*.79,.008);
  // A few rising secondary stems interrupt the long gaps at eye level.
  for (const sign of [-1,1]) {
    const start = root.clone().lerp(fork,.13+random()*.84);
    const a = 1.73*variant+sign*1.13;
    const elbow = start.clone().add(new Vector3(.078*Math.cos(a),.094+.02*sign,.058*Math.sin(a)));
    const end = elbow.clone().add(new Vector3(.123*Math.cos(a+.21),.098+.032*sign,.10*Math.sin(a+.21)));
    limb(start,elbow,.009,.006);
    limb(elbow,end,.006,.002);
    color.set('#295351');
    clump(end,.118,.081);
    clump(end.clone().add(new Vector3(-.057,.021,.042)),.094,.057);
    // A few hanging sprays overlap each fork, leaving glimpses of the bough.
    const fringe = end.clone().lerp(start,.36);
    for (let j=0;j<5;j++) {
      const b = j*2.4+a;
      clump(fringe.clone().add(new Vector3(.076*Math.cos(b),.041*Math.sin(b),.073*Math.sin(b))),
        .049+random()*.06,.036+random()*.045);
    }
  }
  for (let k=0;k<7;k++) {
    const a = k*2.4+.48*variant;
    const t = k/7;
    const p = fork.clone().lerp(leader,t);
    const reach = (.12+random()*.12)*(1.-.46*t);
    const q = p.clone().add(new Vector3(reach*Math.sin(a),.09+.06*random(),reach*Math.cos(a)));
    const crook = p.clone().lerp(q,.42);
    crook.y += .023;
    limb(p,crook,.012,.008);
    limb(crook,q,.008,.002);
    color.set(k%3 ? '#2b5850' : '#345d56');
    clump(q,.159,.119);
    for (let j=0;j<6;j++) {
      const b = j*2.4 + a;
      const point = q.clone().add(new Vector3(.146*Math.cos(b),random()*.11-.039,.148*Math.sin(b)));
      color.set(j%2 ? '#325753' : '#275052');
      clump(point,.079+random()*.068,.036+random()*.054);
    }
  }
  for (let i=0;i<20;i++) {
    const c = new Vector3(random()*.57-.28,.026+random()*.067,random()*.43-.215);
    color.set(i%4 ? '#355547' : '#6a713e');
    clump(c,.074+random()*.063,.035+random()*.042,true);
    if (i%2) {
      color.set(i%3 ? '#5c7740' : '#cd9a45');
      for(let j=0;j<4;j++) {
        clump(c.clone().add(new Vector3(.046*Math.cos(2.4*j),.016+random()*.014,.046*Math.sin(2.4*j))),.049,.033);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setAttribute('margin',new Float32BufferAttribute(edges,1));
  geometry.computeVertexNormals();
  return geometry;
}
