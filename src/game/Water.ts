import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { glslCaustics, glslNoise } from "./shaders";
import { LAKE_Y, lakeCenterZ } from "./Landscape";

export class DesertLake {
  mesh: Reflector;
  material: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, sun: THREE.Vector3, high: boolean) {
    const geometry = new THREE.PlaneGeometry(190, 366, 1, 1);
    const shader = {
      name: "DeadwaterLake",
      uniforms: {
        color: { value: new THREE.Color(0xffffff) },
        tDiffuse: { value: null },
        textureMatrix: { value: new THREE.Matrix4() },
        uTime: { value: 0 },
        uSun: { value: sun },
        uReflect: { value: 1 },
        uCaustics: { value: 1 },
        uFlow: { value: 1 },
        uCenter: { value: -165 },
      },
      vertexShader: `uniform mat4 textureMatrix;varying vec4 vMirror;varying vec3 vWorld;void main(){
      vMirror=textureMatrix*vec4(position,1.);vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uTime,uReflect,uCaustics,uCenter,uFlow;uniform vec3 uSun;varying vec4 vMirror;varying vec3 vWorld;
      ${glslNoise}\n${glslCaustics}
      void main(){
        vec2 p=vWorld.xz;float s=165.-(p.y-uCenter);
        float r=length(vec2((p.x-113.+7.*sin(s*.023))/78.,(s-165.)/167.))+.038*sin(p.x*.061+s*.08)+.023*cos(s*.129);
        if(r>1.014)discard;
        float depth=max(0.,4.2*(1.-min(1.,r*r*r)));
        // A localized inlet current advects waves and glints into the still basin.
        float flow=exp(-pow(abs((p.x-145.-9.*sin(s*.025))/19.),2.))*smoothstep(120.,295.,s);
        float time=uTime*uFlow;vec2 q=p+vec2(flow*time*.55,-flow*time*1.42);
        float phase=vnoise(q*.044)*2.5;
        float a=dot(q,vec2(.49,.29))+time*.86+phase,b=dot(q,vec2(-.31,.91))-time*1.03+phase*.6;
        vec2 slope=vec2(.49,.29)*cos(a)*.027+vec2(-.31,.91)*cos(b)*.021;
        slope+=vec2(.9,.35)*cos(dot(q,vec2(1.47,.58))+time*1.3)*.012;
        float distant=smoothstep(10.,180.,length(cameraPosition-vWorld));
        slope+=(vnoise(q*3.1+time*.16)-.5)*vec2(.014,.019)*(1.-distant);
        vec3 N=normalize(vec3(-slope.x,1.,-slope.y)),V=normalize(cameraPosition-vWorld);
        float fres=.0204+.9796*pow(1.-max(dot(V,N),0.),5.);
        vec2 uv=clamp(vMirror.xy/max(vMirror.w,.001)+N.xz*.028,vec2(.001),vec2(.999));
        vec3 refl=uReflect>.5?texture2D(tDiffuse,uv).rgb:mix(vec3(.29,.4,.44),vec3(.73,.64,.5),1.-max(V.y,0.));
        float pathLength=depth/max(.12,dot(V,N));
        vec3 absorb=exp(-pathLength*vec3(.73,.34,.24));
        float ca=uCaustics>.5?caustics(q*.97+slope*1.9,time*.42):0.;
        vec3 bed=vec3(.31,.225,.13)*(.64+.36*vnoise(q*2.1))*(1.+ca*.45*exp(-depth*.9));
        vec3 body=bed*absorb+vec3(.021,.089,.096)*(1.-absorb);
        float spec=pow(max(dot(reflect(-uSun,N),V),0.),360.);
        vec3 col=mix(body,refl*vec3(.82,.88,.89),clamp(fres,.025,.95))+vec3(1.75,1.25,.67)*spec;
        float foam=(1.-smoothstep(.03,.18,depth))*(.4+.6*sin(s*1.25+time*1.7));
        col=mix(col,vec3(.45,.44,.36),max(0.,foam)*.12);
        gl_FragColor=vec4(col,smoothstep(-.025,.18,depth));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    };
    this.mesh = new Reflector(geometry, {
      shader,
      textureWidth: high ? 512 : 256,
      textureHeight: high ? 512 : 256,
      multisample: 0,
      clipBias: 0.0015,
    });
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(113, LAKE_Y, -165);
    this.material = this.mesh.material as THREE.ShaderMaterial;
    this.material.transparent = true;
    const mirror = this.mesh.onBeforeRender.bind(this.mesh);
    this.mesh.onBeforeRender = (...args) => {
      if (this.material.uniforms.uReflect.value > 0.5) mirror(...args);
    };
    scene.add(this.mesh);
  }
  update(z: number, t: number) {
    this.mesh.position.z = lakeCenterZ(z);
    this.material.uniforms.uCenter.value = this.mesh.position.z;
    this.material.uniforms.uTime.value = t;
  }
  settings(reflect: boolean, caustic: boolean, shaders: boolean) {
    this.material.uniforms.uReflect.value = +reflect;
    this.material.uniforms.uCaustics.value = +caustic;
    this.material.uniforms.uFlow.value = +shaders;
  }
}
