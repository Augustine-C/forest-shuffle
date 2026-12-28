import {
  BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping
} from 'three';

// One tile of deterministic, independently filtered noise bands. Mipmaps keep
// the fine strands and bark fissures stable on distant trees and phone screens.
function surfaceTexture() {
  const n = 256;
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
  const texture = new DataTexture(pixels,n,n);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export const texture = surfaceTexture();
export const sunDirection = new Vector3(-9.8,11,-4.95);

// Both the skydome and the distance haze share the same horizon and sun.
const atmosphere = `
  uniform vec3 toSun;
  vec3 horizon(vec3 dir) {
    float glow = max(0.,dot(dir,toSun));
    return vec3(.47,.56,.51)+vec3(.53,.37,.16)*pow(glow,3.);
  }
`;
// The sky and the last painted layer share one horizon. Shafts follow
// the solar plane so orbiting past a gap cannot expose a fog seam.
export const paintedAir = `
  vec3 aerialWash(vec3 surface,vec3 dir,vec3 sun,float haze,float depth) {
    float low = 1.-smoothstep(-.12,.19,dir.y);
    vec3 air = mix(vec3(.018,.096,.117),vec3(.088,.242,.28),haze);
    air += vec3(.022,.049,.038)*low;
    float glow = max(0.,dot(dir,sun));
    vec3 plane = normalize(cross(sun,vec3(-.17,0.,1.)));
    float u = dot(dir,plane)/max(.45,dot(dir,cross(sun,plane)));
    float shaft = 1.-smoothstep(.012,.046,abs(u+.31));
    shaft += .68*(1.-smoothstep(.003,.012,abs(u+.372)));
    shaft += .42*(1.-smoothstep(.01,.045,abs(u+.237)));
    shaft += .23*(1.-smoothstep(.003,.015,abs(u+.194)));
    shaft += .34*(1.-smoothstep(.036,.17,abs(u+.32)));
    vec3 light = vec3(1.,.52,.16)*shaft*1.69*pow(glow,2.85)*(1.-smoothstep(.72,.96,glow));
    light += vec3(4.1,2.03,.34)*pow(glow,7.7);
    // A warm break in the upper foliage. Keep the tree line cool below it.
    light += vec3(2.41,1.27,.24)*pow(glow,3.4)*smoothstep(.09,.41,dir.y);
    // Compress the brightest rays together to preserve the amber hue.
    light /= 1.+.78*max(0.,light.r-.59);
    return mix(surface,air,haze)+light*smoothstep(3.,18.,depth);
  }
`;
export function skydome() {
  const material = new ShaderMaterial({
    side:BackSide,depthWrite:false,
    uniforms:{toSun:{value:sunDirection.clone().normalize()}},
    vertexShader:`
      varying vec3 look;
      void main() {
        look = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader:atmosphere+paintedAir+`
      varying vec3 look;
      void main() {
        vec3 dir = normalize(look);
        vec3 sky = mix(horizon(dir),vec3(.21,.437,.62),smoothstep(.07,.82,dir.y));
        sky += vec3(.72,.64,.49)*pow(max(0.,dot(dir,toSun)),23.);
        sky = aerialWash(sky,dir,toSun,1.,49.);
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  });
  return new Mesh(new SphereGeometry(49,32,16),material);
}
