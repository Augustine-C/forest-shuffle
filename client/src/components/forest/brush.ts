export const brushSize = 512;
export const grainSize = 256;

// A seamless tile of overlapping, bent filbert brush marks. Bake the dry tip,
// darker leading edge and ridges between bristles once, then let hardware
// mipmapping merge them at normal play distance.
function brushPixels() {
  let state = 3089;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const n = brushSize;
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
        const j = 4*(((cy+y)&(n-1))*n+((cx+x)&(n-1)));
        const value = tone + 19*(brush-.5) - 22*v + (edge<.14 ? 24 : 0);
        data[j] += (value-data[j])*a;
        data[j+1] += (hue-data[j+1])*a;
        data[j+2] += (brush*255-data[j+2])*a;
        // Pigment catches on the tooth of the paper at the edge of a stroke.
        data[j+3] += ((edge < .13 ? 224 : 97)-data[j+3])*a;
      }
    }
  }
  return data;
}

// One tile of deterministic, independently filtered noise bands. Mipmaps keep
// the fine strands and bark fissures stable on distant trees and phone screens.
function grainPixels() {
  const n = grainSize;
  const pixels = new Uint8Array(n*n*4);
  let state = 7714;
  const white = Float32Array.from({length:n*n},()=>{
    state = (Math.imul(state,1664525)+1013904223)>>>0;
    return state / 4294967296;
  });
  const noise = (x:number,y:number,period:number) => {
    const a = Math.floor(x), b = Math.floor(y);
    const mask = period-1;
    const i = a&mask, j = (a+1)&mask, k = n*(b&mask), l = n*((b+1)&mask);
    const u = (x-a)**2*(3-2*(x-a)), v = (y-b)**2*(3-2*(y-b));
    return (white[k+i]*(1-u)+white[k+j]*u)*(1-v)+(white[l+i]*(1-u)+white[l+j]*u)*v;
  };
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const i = y*n+x;
    let broad = 0;
    for(let size=8,weight=.49;size<=256;size*=2,weight*=.52) {
      broad+=noise(x*size/n,y*size/n,size)*weight;
    }
    pixels[4*i] = white[i]*255;
    pixels[4*i+1] = broad*255;
    pixels[4*i+2] = noise(x/16,y/16,16)*255;
    // The fourth channel is combed in one direction, with small breaks in each hair.
    const strand = y+3.3*Math.sin(2*Math.PI*x/n)+2*noise(x/32,y/32,8);
    pixels[4*i+3] = 255*(.65*noise(x/16,strand,256)+.35*noise(x/4,strand,256));
  }
  return pixels;
}

export function bakePaint() {
  return { brush: brushPixels(), grain: grainPixels() };
}
