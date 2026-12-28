import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

// A seamless tile of overlapping, bent filbert brush marks. Bake the dry tip,
// darker leading edge and ridges between bristles once, then let hardware
// mipmapping merge them at normal play distance.
let tile: DataTexture | undefined;
export function brushMap() {
  if (tile) return tile;
  let state = 3089;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const n = 512;
  const data = new Uint8Array(n*n*4).fill(128);
  for (let i=0; i<1450; i++) {
    const cx = Math.floor(random()*n), cy = Math.floor(random()*n);
    const l = (i<810 ? 18 : 8) + random()*(i<810 ? 38 : 24);
    const w = l*(.18 + .25*random());
    const slant = (random()-.5)*.55, arc = (random()-.5)*1.2;
    const tone = 44 + random()*159, hue = 28 + random()*195;
    const flow = i<810 ? .93 : .56;
    const bound = Math.ceil(1.65*w+l*Math.abs(slant));
    for (let x=-Math.floor(l); x<=l; x++) {
      const u = x/l;
      const taper = Math.sqrt(1-u*u)*(.91+.16*u);
      const skew = x*slant, bend = arc*(u*u-.36);
      const wave = .06*Math.sin(u*7+cy), tooth = .033*Math.cos(u*15+cx);
      // The three edge ripples can widen a stroke by at most .148.
      const start = Math.max(-bound,Math.ceil(skew+w*(bend-taper-.15)));
      const end = Math.min(bound,Math.floor(skew+w*(bend+taper+.15)));
      for (let y=start; y<=end; y++) {
        const v = (y-skew)/w-bend;
        const edge = taper-Math.abs(v)+.055*Math.sin(v*17+x*.1)+wave+tooth;
        if (edge<0) continue;
        const brush = .5 + .32*Math.sin(v*22+cx) + .18*Math.cos(v*43+cy);
        const a = Math.min(1,edge*12)*flow*(.82+.18*brush);
        const j = 4*(((cy+y)&511)*n+((cx+x)&511));
        const value = tone + 19*(brush-.5) - 22*v + (edge<.14 ? 24 : 0);
        data[j] += (value-data[j])*a;
        data[j+1] += (hue-data[j+1])*a;
        data[j+2] += (brush*255-data[j+2])*a;
        // Pigment catches on the tooth of the paper at the edge of a stroke.
        data[j+3] += ((edge < .13 ? 224 : 97)-data[j+3])*a;
      }
    }
  }
  tile = new DataTexture(data,n,n);
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.generateMipmaps = true;
  tile.magFilter = LinearFilter;
  tile.minFilter = LinearMipmapLinearFilter;
  tile.anisotropy = 4;
  tile.needsUpdate = true;
  return tile;
}
