import { DepthTexture, ShaderMaterial, Vector2, WebGLRenderTarget,
  type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Desktop close-ups keep the subject in focus and soften the woodland behind it.
// Read the depth attachment directly to avoid rendering all the geometry twice.
export function portraitLens(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const target = new WebGLRenderTarget(1,1,{depthTexture:new DepthTexture(1,1), samples:2});
  const uniforms = {
    frame:{value:target.texture},
    depthMap:{value:target.depthTexture},
    planes:{value:new Vector2(camera.near,camera.far)},
    distanceToSubject:{value:1},
    aspect:{value:1},
    closeUp:{value:0},
  };
  const glass = new ShaderMaterial({
    uniforms,
    depthWrite:false, depthTest:false,
    vertexShader:`
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      #include <packing>
      varying vec2 coord;
      uniform sampler2D frame, depthMap;
      uniform float aspect, distanceToSubject, closeUp;
      uniform vec2 planes;
      float viewDepth(vec2 p) {
        return -perspectiveDepthToViewZ(texture2D(depthMap,p).r,planes.x,planes.y);
      }
      // Paired depth samples cancel a flat slope. Suppress contributions from
      // unrelated foreground silhouettes and favor small creases at contact.
      float contact(float z) {
        float occlusion = 0.;
        vec2 axis = vec2(1.,0.);
        for (int i=0;i<6;i++) {
          float scale = .0022+.002*float(i);
          vec2 d = axis*vec2(1./aspect,1.)*scale;
          vec2 depth = (z-vec2(viewDepth(coord+d),viewDepth(coord-d)))/(scale*z);
          vec2 w = 1.-smoothstep(vec2(2.),vec2(7.),abs(depth));
          occlusion += dot(w,clamp(depth-.095,-1.,1.));
          axis = mat2(.36236,.93204,-.93204,.36236)*axis;
        }
        return 1.-clamp(occlusion*.07,0.,.36);
      }
      void main() {
        float z = viewDepth(coord);
        float radius = mix(.0036*smoothstep(1.38,2.65,z/distanceToSubject),
                           .011*smoothstep(1.15,2.55,z/distanceToSubject), closeUp);
        vec4 color = texture2D(frame,coord);
        if(radius > .0002) {
          int count = closeUp>0. ? 22 : 8;
          for(int k=1;k<=count;k++){
            float angle = float(k)*2.39996;
            vec2 delta = vec2(cos(angle)/aspect,sin(angle))*sqrt(float(k)/float(count));
            color += texture2D(frame,coord+delta*radius);
          }
          color /= float(count+1);
        } else {
          color.rgb *= contact(z);
        }
        vec2 edge = coord-.5;
        color.rgb *= 1.035-.45*dot(edge,edge);
        gl_FragColor = color;
        #include <colorspace_fragment>
      }`
  });
  const quad = new FullScreenQuad(glass);
  return {
    render(scene:Scene, distance:number, close:boolean) {
      uniforms.closeUp.value=close?1:0;
      target.setSize(renderer.domElement.width,renderer.domElement.height);
      uniforms.aspect.value=camera.aspect;
      uniforms.distanceToSubject.value=distance;
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() {
      glass.dispose();
      quad.dispose();
      target.dispose();
    }
  };
}
