import {
  BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping,
  type Material, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms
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
    uniforms:{painted:{value:0},toSun:{value:sunDirection.clone().normalize()}},
    vertexShader:`
      varying vec3 look;
      void main() {
        look = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:atmosphere+paintedAir+`
      varying vec3 look;
      uniform float painted;
      void main() {
        vec3 dir = normalize(look);
        vec3 sky = mix(horizon(dir),vec3(.21,.437,.62),smoothstep(.07,.82,dir.y));
        sky += vec3(.72,.64,.49)*pow(max(0.,dot(dir,toSun)),23.);
        if (painted>0.) sky = aerialWash(sky,dir,toSun,1.,49.);
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  });
  return new Mesh(new SphereGeometry(49,32,16),material);
}
const coords = `
  varying vec3 vHabitat;
  varying vec3 vRest;
  varying vec2 vPanel;
`;

// Filter direct sunlight through a distant canopy. Project parallel to the sun
// so the same patch of light crosses grass, trunks and animals as they move.
export function woodlandLight(shader:WebGLProgramParametersWithUniforms) {
  shader.uniforms.toSun = {value:sunDirection.clone().normalize()};
  shader.uniforms.detailMap = {value:texture};
  shader.vertexShader = coords+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 habitat = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      habitat = instanceMatrix * habitat;
    #endif
    vHabitat = (modelMatrix * habitat).xyz;
    vRest = position / 16383.;
    vPanel = uv;
    #include <project_vertex>
  `);
  shader.fragmentShader = atmosphere+coords+'uniform sampler2D detailMap;\n'+shader.fragmentShader
    .replace('#include <fog_fragment>', '')
    .replace('#include <colorspace_fragment>',`
      #ifdef USE_FOG
        vec3 dir = normalize(vHabitat-cameraPosition);
        float haze = smoothstep(fogNear,fogFar,vFogDepth);
        vec3 mist = horizon(dir);
        // Integrate broad gaps in the canopy along the sightline. Fade in
        // beyond the focal habitat so the penumbra never obscures play.
        vec2 ahead = dir.xz-dir.y*toSun.xz/toSun.y;
        vec2 start = cameraPosition.xz-cameraPosition.y*toSun.xz/toSun.y;
        float shaft = 0.;
        for(int k=0;k<6;k++) {
          vec2 samplePos = start+ahead*(float(k)+.5)*(min(vFogDepth,20.)/6.);
          shaft += smoothstep(.42,.64,texture2D(detailMap,samplePos*.043).g);
        }
        mist *= .72+shaft*vec3(.175,.137,.088);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mist, haze);
      #endif
      #include <colorspace_fragment>
    `)
    .replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      #ifdef USE_FOG
        vec2 skyPos = vHabitat.xz - vHabitat.y*toSun.xz/toSun.y;
        vec4 canopy = texture2D(detailMap,skyPos*.043);
        float leaflets = texture2D(detailMap,skyPos*.17 + canopy.g*.027).g;
        float density = .54*canopy.g+.29*leaflets+.17*canopy.b;
        float sunlit = smoothstep(.345,.527,density);
        float exposed = smoothstep(.2,5.7,vHabitat.y);
        reflectedLight.directDiffuse *= mix(.18+.94*sunlit,1.,exposed);
        reflectedLight.directSpecular *= mix(.24+.76*sunlit,1.,exposed);
        reflectedLight.indirectDiffuse *= mix(.73+sunlit*.27,1.,exposed);
      #endif
    `);
}

export function naturalLight(material:Material) {
  material.onBeforeCompile = woodlandLight;
}

const coat = `
  // A continuous wrap around the flank, with a local projection on muzzle,
  // limbs and tail. Overlay fine guard hairs on a slightly coarser undercoat.
  vec3 p = vRest;
  vec2 hide = vPanel.x>=0. ? vPanel*vec2(1.,1.08) : vec2(p.x-.23*p.y,p.y+.47*p.z);
  float wave = texture2D(detailMap,hide*.48).g;
  hide.y += .034*wave+.006*sin(hide.x*27.+wave*5.);
  vec4 down = texture2D(detailMap,hide*vec2(1.4,1.36));
  vec4 hair = texture2D(detailMap,hide*vec2(2.12,3.15)+down.g*.012);
  float fibers = (down.a-.5)*.9+(hair.a-.5)*.83+(wave-.5)*.41;
  float fur = smoothstep(.002,.026,max(diffuseColor.r,diffuseColor.g));
  relief = fur*fibers*.66;
  diffuseColor.rgb *= 1.+fur*clamp(fibers,-.59,.8);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.28,.57,.15))),.105);
  roughnessFactor = mix(.24,.84,fur);
  sheen = .22*fur;
`;

const plumage = `
  float vane = step(0.,vPanel.x);
  vec2 feather = vPanel;
  float edge = abs(feather.x-.5)*2.;
  float rachis = (1.-smoothstep(.009,.042,edge))*(1.-smoothstep(.5,.98,feather.y));
  vec2 barbs = vec2(edge,feather.y-.16*edge+.044*edge*edge);
  vec4 grain = texture2D(detailMap,barbs*vec2(.09,.21));
  float down = texture2D(detailMap,vec2(vRest.y*1.6,vRest.x+vRest.z*.51)*2.25).a;
  float lines = (grain.a-.5)*1.12+(grain.g-.5)*.49+rachis*.29;
  float plumageMask = smoothstep(.001,.012,max(diffuseColor.r,diffuseColor.b));
  relief = mix((down-.5)*.38,lines*.68,vane)*plumageMask;
  diffuseColor.rgb *= 1.+mix((down-.5)*.58,lines,vane)*plumageMask;
  roughnessFactor = mix(.28,.73,plumageMask);
  sheen = plumageMask*.16;
`;

const botany = `
  float wood = step(1.6,vPanel.x);
  float blade = step(0.,vPanel.x)*(1.-wood);
  vec2 grain = vec2(vPanel.x-2.,vPanel.y);
  #ifdef SILVER_BARK
    grain = vec2(grain.y*1.8,grain.x*.52);
  #endif
  float wave = texture2D(detailMap,grain*vec2(1.,.37)).g;
  grain.x += .047*wave;
  float relief1 = texture2D(detailMap,grain*vec2(2.,.79)).g;
  vec4 ridges = texture2D(detailMap,grain*vec2(6.,1.67)+relief1*.088);
  float cracks = 1.-smoothstep(.30,.49,relief1*.57+ridges.g*.43);
  float bark = clamp(.45*(wave-.5)+1.31*(ridges.g-.5)+.42*(ridges.r-.5)-.62*cracks,-.74,.56);
  vec2 plan = vPanel;
  float mid = abs(plan.x-.5);
  float rib = 1.-smoothstep(.006,.028,mid);
  float branches = (plan.y-mid*.61-.098*sin(plan.y*4.))*37.;
  float veins = pow(max(0.,cos(branches)),17.)*(1.-smoothstep(.12,.5,mid));
  float pigment = texture2D(detailMap,plan*.24).g;
  float leaf = (.35*rib+.24*veins+(.5-pigment)*.44)*blade;
  float flecks = texture2D(detailMap,vRest.xy*5.+vRest.z*4.).g;
  float moss = wood*smoothstep(.45,.68,flecks)*(.26+.64*(1.-smoothstep(.02,.19,vRest.y)));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.132,.174,.05),moss);
  diffuseColor.rgb *= 1.+wood*bark+leaf+.23*(flecks-.5);
  relief = wood*bark*1.55+leaf*.37+(flecks-.5)*.16;
  transmissionLeaf = max(blade,(1.-wood)*smoothstep(.0,.04,diffuseColor.g-diffuseColor.r));
  roughnessFactor = mix(.93,.6,transmissionLeaf);
`;

export function finishSurface(material: MeshStandardMaterial,key:string) {
  const type = material.name;
  const detail = type==='Coat' ? coat : type==='Plumage' ? plumage : type==='Leaf' ? botany : '';
  material.customProgramCacheKey = ()=>type+(key==='Birch'?'-birch':'');
  material.onBeforeCompile = shader=>{
    woodlandLight(shader);
    if (!detail) return;
    if (key==='Birch') shader.defines = {...shader.defines,SILVER_BARK:1};
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float relief = 0., sheen = 0., transmissionLeaf = 0.;
      ${detail}
      // The local height field perturbs the view-space normal. The tangent
      // frame comes from screen derivatives, so moving bones retain their detail.
      vec3 dx = normalize(dFdx(-vViewPosition));
      vec3 dy = normalize(dFdy(-vViewPosition));
      vec3 tx = cross(dy,normal), ty = cross(normal,dx);
      float det = dot(dx,tx);
      vec3 gradient = dFdx(relief)*tx+dFdy(relief)*ty;
      normal = normalize(normal-sign(det)*gradient/max(.47,abs(det)));
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      float grazing = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      vec3 lit = reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
      reflectedLight.indirectDiffuse += grazing*sheen*(lit+vec3(.12,.095,.068));
      reflectedLight.indirectDiffuse += transmissionLeaf*diffuseColor.rgb*vec3(.27,.31,.13)*(.55+grazing);
    `);
  };
}
