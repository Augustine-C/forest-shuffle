import {
  DoubleSide, MeshLambertMaterial, Vector4, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms,
} from 'three';
import { paintedAir, sunDirection } from './surfaces.ts';
import { brushMap, grainMap } from './paintMaps.ts';
import atelier from '../../data/atelier.json' with { type: 'json' };

// Grass and woodland use world coordinates. Animal markings use
// gltfpack's 14-bit bind positions, before skinning, so they never swim.
function pigment(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.grainMap = {value: grainMap};
  shader.uniforms.brushMap = {value: brushMap};
  shader.uniforms.sunAxis = {value: sunDirection.clone().normalize()};
  const coords = 'varying vec3 pWorld; varying vec3 pRest;\n';
  shader.vertexShader = coords + shader.vertexShader.replace('#include <project_vertex>', `
    vec4 place = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      place = instanceMatrix * place;
    #endif
    pWorld = (modelMatrix * place).xyz;
    pRest = position / 16383.;
    #include <project_vertex>
  `);
  shader.fragmentShader = coords + `
    ${paintedAir}
    uniform sampler2D grainMap, brushMap;
    uniform vec3 sunAxis;
  ` + shader.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <colorspace_fragment>', `
    #ifdef USE_FOG
      vec3 direction = normalize(pWorld-cameraPosition);
      float haze = smoothstep(fogNear,fogFar+5.,vFogDepth);
      gl_FragColor.rgb = aerialWash(gl_FragColor.rgb,direction,sunAxis,haze,vFogDepth);
    #endif
    #include <colorspace_fragment>
  `);
}

// The UV outline sits just inside each curved blade. Asymmetric lobes break
// up the profile. Pressure and dry pigment change the edge of the brush.
const leafMargin = `
  float t = clamp(panel.x,0.,1.);
  float shoulder = sqrt(max(0.,4.*t*(1.-t)));
  // Stagger the bays on either side of the rib. Maple has deeper
  // divisions and birch tapers sooner, with a finely toothed edge.
  float arch = shoulder*(.84+.12*t-(.32+.41*form.y)*pow(t,5.));
  float phase = t+(.32*form.z-.16)*across+.05*stroke.g;
  float lobeA = 1.-smoothstep(.0,.046+.076*form.z,abs(phase-(.38+.29*form.x)));
  float lobeB = 1.-smoothstep(.0,.034+.05*form.x,abs(phase-(.708+.13*form.y)));
  float cut = (.034+.22*form.y)*lobeA+(.019+.196*form.z)*lobeB;
  if (leafStyle == 1) cut = .36*lobeA+.29*lobeB+.088*abs(sin(14.*phase));
  else if (leafStyle == 2) cut = .32*lobeA+.24*lobeB+.08*abs(sin(15.*phase));
  else if (leafStyle == 3) cut = cut*.4+.095*fract(9.*phase)+.18*t*t;
  float contour = arch*(1.-cut+.085*dry.r+.047*stroke.g);
  float margin = contour*.42-fan;
  float pixel = clamp(fwidth(margin),.001,.071);

  if (mapped>.5) {
    if (margin<0.) discard;
    float edgePaint = 1.-smoothstep(.002,.021+pixel,margin);
    daub += edgePaint*(.23+.31*stroke.r)*(1.-smoothstep(.028,.064,pixel));
    // Broken side veins follow the sweep of the wash, with softer tips.
    float sideVein = abs(fract((3.3+form.x*2.7)*(t-(.49+.47*form.y)*fan+.025*dry.r)+.13*across)-.5);
    float vein = (1.-smoothstep(.012,.084,sideVein))*(1.-smoothstep(.01,.033,pen));
    daub += vein*(.118+.14*stroke.g)*(1.-smoothstep(.11,.35,fan));
  }
`;

export function paintSurface(material:MeshStandardMaterial, key:string, frost = { value: 0 }, cutaway = { value: 0 }) {
  const tree = material.name === 'Leaf';
  const scalloped = tree && 'perch' in (atelier[key as keyof typeof atelier] ?? {});
  const bird = material.name === 'Plumage';
  material.roughness = 1;
  // Compile once per paint treatment, even in a forest of many species.
  const treatment = scalloped ? 'canopy' : tree ? 'floor' : 'body';
  material.customProgramCacheKey = () => 'atelier-' + treatment;
  material.onBeforeCompile = shader => {
    pigment(shader);
    // The painted rigs normally bind each vertex to one joint. Skip the
    // other three bone texture reads, retaining support for blended weights.
    shader.vertexShader = shader.vertexShader.replace('#include <skinbase_vertex>', `
      #ifdef USE_SKINNING
        mat4 boneMatX = getBoneMatrix(skinIndex.x);
        mat4 boneMatY = mat4(0.), boneMatZ = mat4(0.), boneMatW = mat4(0.);
        if (any(notEqual(skinWeight.yzw,vec3(0.)))) {
          boneMatY = getBoneMatrix(skinIndex.y);
          boneMatZ = getBoneMatrix(skinIndex.z);
          boneMatW = getBoneMatrix(skinIndex.w);
        }
      #endif
    `);
    // One screen-space mask for every layer of bark, leaves and residents.
    // Ordinary alpha blending would stack hundreds of leaves back to opaque.
    shader.uniforms.cutaway = cutaway;
    shader.fragmentShader = 'uniform float cutaway;\n' + shader.fragmentShader;
    if (tree) {
      shader.vertexShader = 'varying vec2 panel;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\npanel = uv;');
      shader.uniforms.frost = frost;
      shader.fragmentShader = 'varying vec2 panel; uniform float frost;\n' + shader.fragmentShader;
      if (scalloped) {
        const style = key==='Sycamore' ? 1 : key==='Oak' ? 2 : key==='Birch' || key==='Linden' ? 3 : 0;
        shader.uniforms.leafStyle = { value:style };
        shader.fragmentShader = 'uniform int leafStyle;\n' + shader.fragmentShader;
      }
    } else {
      // Sweep, bend and brush scale vary per coat, without another program.
      const stroke = bird ? new Vector4(.58,.17,.81,1.27) : new Vector4(key==='RedFox' ? .34 : .27,.36,1.34,1.67);
      shader.uniforms.coatStroke = { value:stroke };
      shader.fragmentShader = 'uniform vec4 coatStroke;\n' + shader.fragmentShader;
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      #ifdef OPAQUE
        float coverage = opacity;
        if (cutaway > 0.) coverage *= smoothstep(.84 * cutaway, cutaway, vViewPosition.z);
        if (coverage < 1.) {
          float noise = fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056,.00583715))));
          if (coverage <= noise) discard;
        }
      #endif
      vec3 p = pRest;
      float leaf = 0.;
      ${tree ? `
        // Leaf UVs run from stem to tip. The second band unwraps the bark
        // around each limb, including the exposed, nearly horizontal perch.
        float mapped = step(0.,panel.x)*(1.-step(1.5,panel.x));
        float bark = step(1.5,panel.x);
        // Each leaf occupies a single UV row. Vary its silhouette, rib
        // pressure and brush origin without a lookup texture or time noise.
        float row = ${scalloped ? 'floor(panel.y)*mapped' : '0.'};
        vec3 form = fract(vec3(.43,.73,.24)+row*vec3(.618,.387,.213));
        float across = panel.y-row-.5;
        float fan = abs(across);
        leaf = (1.-bark)*smoothstep(.002,.032,diffuseColor.g-diffuseColor.r*.82);
        ${scalloped ? 'leaf = max(mapped,leaf);' : ''}
        vec2 grain = vec2(p.y-.25*p.z, p.x+.62*p.z+.037*sin(18.*p.y));
        vec2 uvPaint = mix(grain*vec2(2.1,4.1),panel.yx*vec2(2.,1.),bark);
        vec2 wash = vec2(panel.x-.72*fan,across+.064*sin(4.*panel.x+form.z*4.));
        uvPaint = mix(uvPaint,wash*vec2(.27,.245)+p.xz*1.62+form.xy,mapped);
      ` : `
        // Change the sweep angle gradually over the shoulder and rump.
        float sweep = coatStroke.x;
        float bend = coatStroke.y * sin(p.x*5.2+p.z*1.9);
        vec2 uvPaint = vec2(p.x+.32*p.z,p.y-sweep*p.x+.43*p.z+.15*bend);
        uvPaint *= coatStroke.zw;
      `}
      vec4 stroke = texture2D(brushMap,uvPaint)-.5;
      vec3 dry = texture2D(brushMap,uvPaint*2.38+.2).rgb-.5;
      float strength = smoothstep(.004,.06,max(diffuseColor.r,diffuseColor.g));
      float daub = (.78*stroke.r+.28*dry.r+.075*stroke.b+.24*stroke.a)*strength;
      ${tree ? `
        // Broad, opaque half-tones with a broken ochre rib. Let the line
        // disappear below pixel size instead of sparkling at a distance.
        float pen = max(.005,fwidth(across));
        float rib = 1.-smoothstep(.003,.015+.52*pen,abs(across+.026*stroke.g));
        rib *= smoothstep(.01,.19,panel.x)*(1.-smoothstep(.34+.34*form.z,.94,panel.x));
        rib *= smoothstep(.07,.67,form.y+.43*dry.r);
        rib *= 1.-smoothstep(.026,.091,pen);
        float lobe = smoothstep(-.032,.06,across+.085*dry.r);
        float glaze = smoothstep(-.07,.13,stroke.r+.12*dry.r);
        daub = mix(daub,.22*stroke.r+.125*dry.r+.14*(glaze-.5)+.14*stroke.a
          +.128*(lobe-.5)-rib*.47,mapped);
        diffuseColor.rgb *= 1.+vec3(.25,.028,-.21)*(glaze-.5)*mapped;
        ${scalloped ? leafMargin : ''}
      ` : ''}
      diffuseColor.rgb *= 1.+daub + vec3(.24,.06,-.29)*stroke.g*strength;
    `).replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec3 albedo = diffuseColor.rgb;
      ${scalloped ? `
        // Moss becomes deeper and cooler in the crevices at soil level.
        float foot = 1.-smoothstep(.025,.33,pWorld.y+.19*stroke.r+.075*dry.r);
        vec3 moss = mix(vec3(.035,.056,.017),vec3(.18,.205,.03),glaze);
        albedo = mix(albedo,moss,bark*foot*.82);
        // Concentrate the sun in a handful of warm strokes. Let reflected
        // blue-green show through the cool, shadowed mass of the crown.
        float warm = smoothstep(.096,.52,albedo.r);
        vec3 sunwash = mix(vec3(.82,.99,.97),vec3(1.1,.94,.69),warm);
        albedo *= mix(vec3(1.),sunwash,leaf);
        if (leafStyle == 1) albedo *= mix(vec3(1.),vec3(1.27,1.19,1.),mapped);
      ` : ''}
      vec3 incident = reflectedLight.directDiffuse / max(vec3(.002),albedo);
      float power = dot(incident,vec3(.34,.5,.16));
      float brushLight = power + daub*.41;
      float planes = .32*smoothstep(.115,.2,brushLight) + .59*smoothstep(.42,.52,brushLight)
                   + .49*smoothstep(.97,1.11,brushLight);
      vec3 keyLight = vec3(1.27,.97,.61)*mix(power,planes,.72);
      vec3 toLight = mat3(viewMatrix)*sunAxis;
      float back = max(dot(normal,toLight),0.);
      float rim = pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),2.25);
      float outline = smoothstep(.145,.445,rim*back+.09*daub);
      // Let the painted values describe the foliage, with diffuse light
      // passing through it. Avoid a separate glint on every tiny folded tip.
      keyLight = mix(keyLight,vec3(1.06,.82,.43)*(.07+.62*power),leaf);
      outline *= 1.-.92*leaf;
      reflectedLight.directDiffuse = albedo * keyLight;
      reflectedLight.indirectDiffuse = albedo * (vec3(.455,.48,.59) + .17*normal.y);
      reflectedLight.indirectDiffuse += vec3(1.,.51,.1)*outline*.76;
      reflectedLight.indirectDiffuse += albedo*vec3(.11,.17,.15)*leaf;
      // Color reflected from the turf at the base of pale stems and feet.
      vec3 bounce = mix(vec3(.37,.44,.26),vec3(1.),smoothstep(.0,.096,pWorld.y));
      reflectedLight.indirectDiffuse *= bounce;
      reflectedLight.directDiffuse *= bounce;
      ${scalloped ? `
        reflectedLight.indirectDiffuse += leaf*vec3(.001,.006,.004)*(1.-warm);
        reflectedLight.indirectDiffuse *= 1.-foot*(.11+.63*bark);
        reflectedLight.directDiffuse *= 1.-.62*foot*bark;
        // Chilled upper planes catch the first snow. Keep vertical trunks
        // and lower leaf faces dark enough to show each silhouette.
        float incline = dot(normal,mat3(viewMatrix)*vec3(0.,1.,0.));
        float ledge = smoothstep(.24,.8,abs(incline)+.33*stroke.r+.16*dry.g);
        float settle = smoothstep(.51,1.,frost) * ledge * leaf * smoothstep(1.,3.4,pWorld.y);
        vec3 rime = mix(vec3(.17,.28,.38),vec3(.69,.76,.82),smoothstep(.09,.54,power+daub*.43));
        reflectedLight.indirectDiffuse += rime*settle*.81;
        reflectedLight.directDiffuse *= 1.-.61*settle;
      ` : ''}
      reflectedLight.directSpecular *= .06;
    `);
  };
}

export function paintedGround(frost: { value: number }, aerial: { value: number }) {
  const material = new MeshLambertMaterial();
  material.onBeforeCompile = shader => {
    pigment(shader);
    shader.uniforms.frost = frost;
    shader.uniforms.aerial = aerial;
    shader.fragmentShader = 'uniform float frost, aerial;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = pWorld.xz;
      vec2 slope = vec2(p.x-.51*p.y,p.y-.13*p.x);
      vec3 brush = texture2D(brushMap,slope*vec2(.145,.128)).rgb-.5;
      vec3 dry = texture2D(brushMap,slope*vec2(.49,.36)).rgb-.5;
      float field = texture2D(grainMap,slope*vec2(.038,.062)).g;
      float pool = texture2D(grainMap,slope*vec2(.094,.173)).g;
      float shade = mix(field,pool,.34)+.19*brush.r+.13*dry.r
        + .053*cos(slope.y*4.8-3.4+3.2*field+1.8*brush.g);
      float sun = smoothstep(.588,.632,shade);
      // Broken glades in the grass, with a sunlit break near the root flare.
      float path = abs(slope.y-.67+.17*sin(p.x+.4) + .45*dry.r+.51*brush.r);
      sun = max(sun,(1.-smoothstep(.11,.29,path))*smoothstep(.24,.45,pool+.11*brush.r));
      vec3 ground = mix(vec3(.028,.062,.036),vec3(.078,.124,.036),smoothstep(.34,.55,shade));
      // Exposed warm earth threads between cool moss on the raised banks.
      float earth = smoothstep(.5,.72,pool-.14*dry.g+.38*brush.b);
      ground = mix(ground,vec3(.158,.093,.038),.66*earth);
      ground = mix(ground,vec3(.44,.34,.068),sun);
      float bank = smoothstep(.02,.43,pWorld.y+.062*brush.g);
      ground *= mix(vec3(1.),vec3(.56,.86,.89),bank);
      float stipple = texture2D(brushMap,p*vec2(.47,.22)+.19).g-.5;
      // Break the hoarfrost into the same brushwork as the turf. Retain the
      // warmer glints and leave dark gaps below trees for contact shadows.
      float dew = smoothstep(.43,.62,shade+.12*stipple-.22*dry.r);
      vec3 ice = mix(vec3(.26,.39,.49),vec3(.83,.85,.82),sun);
      ground = mix(ground,ice,dew*smoothstep(.48,1.,frost)*.86);
      ground += frost*vec3(.002,.013,.038);
      // Cool the high banks outside the level, playable plots.
      float shadeEdge = aerial*smoothstep(.07,1.35,pWorld.y+.24*brush.g);
      ground = mix(ground,vec3(.014,.052,.046)+ground*vec3(.14,.31,.4),shadeEdge);
      diffuseColor.rgb = ground*(.94+.61*brush.r+.24*dry.r+.31*stipple);
    `);
  };
  return material;
}

// Rock, earth and shallow water share one brush texture. Use local height
// for cracks and world coordinates for lichen, so neighboring stones differ.
export function paintedBank(kind: 'rock' | 'mound' | 'pond') {
  const material = new MeshLambertMaterial({vertexColors:true});
  material.customProgramCacheKey = () => 'bank-'+kind;
  material.onBeforeCompile = shader => {
    pigment(shader);
    const water = kind==='pond';
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 uv = pWorld.xz + vec2(.25,.56)*pWorld.y;
      vec3 grain = texture2D(brushMap,uv*vec2(.9,1.3)).rgb-.5;
      vec3 fleck = texture2D(brushMap,uv*vec2(2.7,3.1)+.37).rgb-.5;
      float height = pRest.y*16383.;
      ${water ? `
        float sky = texture2D(brushMap,uv*vec2(.41,2.7)+.14*grain.r).g;
        float ripple = smoothstep(.57,.72,sky+.13*fleck.r);
        diffuseColor.rgb += ripple*vec3(.19,.29,.28)*smoothstep(.005,.048,diffuseColor.b);
        diffuseColor.rgb *= .83+.59*grain.r;
      ` : `
        float moss = smoothstep(.086,.27,grain.g+.47*fleck.r);
        float strata = height+.22*grain.g+.15*fleck.r;
        float seam = 1.-smoothstep(.004,.037,abs(fract(strata*2.)-.42));
        diffuseColor.rgb *= (.91+.94*grain.r+.62*fleck.r)*(1.-.38*seam);
        diffuseColor.rgb *= mix(.27,1.,smoothstep(.02,.88,strata));
        ${kind==='rock' ? 'diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.112,.139,.035),.84*moss);' : ''}
      `}
    `);
  };
  return material;
}

export function paintedGrass(frost: { value: number }) {
  const material = new MeshLambertMaterial({side:DoubleSide,vertexColors:true});
  material.onBeforeCompile = shader => {
    pigment(shader);
    shader.uniforms.frost = frost;
    shader.fragmentShader = 'uniform float frost;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec2 uv = vec2(pWorld.x+.43*pWorld.z,pWorld.y-.48*pWorld.z);
      vec3 dab = texture2D(brushMap,uv*.74).rgb-.5;
      reflectedLight.directDiffuse *= .23;
      reflectedLight.indirectDiffuse = diffuseColor.rgb * vec3(.59,.71,.57)
        * (.85+1.07*dab.r+.28*dab.b+.67*smoothstep(.025,.19,pWorld.y));
      float ice = smoothstep(.51,1.,frost)*smoothstep(.05,.24,diffuseColor.g+.09*dab.r);
      reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,vec3(.39,.51,.59),ice*.72);
    `);
  };
  return material;
}

export function paintedGrove(aerial: { value: number }) {
  const material = new MeshLambertMaterial({side:DoubleSide,vertexColors:true});
  material.onBeforeCompile = shader => {
    pigment(shader);
    shader.uniforms.aerial = aerial;
    shader.vertexShader = 'uniform float aerial; attribute float margin; varying float tip;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntip = margin; transformed.y *= 1. - .56 * aerial;');
    shader.fragmentShader = 'varying float tip;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 uv = vec2(pWorld.x+pWorld.z*.61,pWorld.y+.37*pWorld.z);
      // Turn the broad strokes as they climb the forest layers.
      uv.y += .22*sin(1.7*uv.x+.89*uv.y);
      vec3 pigment = texture2D(brushMap,uv*vec2(.20,.245)).rgb-.5;
      vec3 detail = texture2D(brushMap,uv*vec2(.61,.51)).rgb-.5;
      // Break up the straight edges of distant wood in world space. Short
      // vertical strokes are fixed to the trunk during camera movement.
      vec3 stain = texture2D(brushMap,uv.yx*vec2(.083,.34)).rgb-.5;
      // Reserve a solid heart for each volume. Surround it with the ragged
      // border of a wet brush, keeping the strokes fixed as the camera glides.
      float silhouette = .78+1.23*pigment.g+.47*detail.r;
      if (tip > silhouette || (tip<0. && stain.g+.44*detail.g<-.338)) discard;
      float mark = smoothstep(.01,.18,pigment.r+.29*detail.g);
      float lit = smoothstep(.21,.83,tip)*mark;
      float foliage = smoothstep(.003,.12,tip);
      diffuseColor.rgb *= .84+foliage*(1.05*pigment.r+.34*detail.r+.38*mark);
      diffuseColor.rgb += lit * mix(vec3(.083,.051,.013),vec3(.006,.019,.017),smoothstep(.6,1.7,pWorld.y));
      diffuseColor.rgb *= mix(.38,1.,smoothstep(.0,.42,pWorld.y+.23*detail.r));
    `).replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      reflectedLight.directDiffuse *= .32;
      reflectedLight.indirectDiffuse += diffuseColor.rgb*.68;
      if (tip<0.) {
        // Let the blue veil show through trunks in patches, strongest
        // near the brush line. Keep the edges of successive layers distinct.
        float low = 1.-smoothstep(.28,2.96,pWorld.y+1.5*pigment.g);
        float veil = clamp(.39+.35*low+.79*stain.r+.4*pigment.g,.16,.89);
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,
          vec3(.047,.144,.166),veil);
      }
    `);
  };
  return material;
}
