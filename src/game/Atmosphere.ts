import * as THREE from "three";
import { makeRng } from "./textures";
import { surfaceMap } from "./Landscape";

function noiseVolume() {
  const size = 48,
    rng = makeRng(1729),
    grid = new Float32Array(32 ** 3);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  const sample = (x: number, y: number, z: number) => {
    const a = Math.floor(x),
      b = Math.floor(y),
      c = Math.floor(z);
    let u = x - a,
      v = y - b,
      w = z - c;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    w = w * w * (3 - 2 * w);
    let n = 0;
    for (let dz = 0; dz < 2; dz++)
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++)
          n +=
            grid[
              ((a + dx) & 31) + 32 * ((b + dy) & 31) + 1024 * ((c + dz) & 31)
            ] *
            (dx ? u : 1 - u) *
            (dy ? v : 1 - v) *
            (dz ? w : 1 - w);
    return n;
  };
  const data = new Uint8Array(size ** 3);
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const k = 32 / size;
        data[x + y * size + z * size * size] = Math.round(
          sample(x * k, y * k, z * k) * 255,
        );
      }
  const t = new THREE.Data3DTexture(data, size, size, size);
  t.format = THREE.RedFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export class Atmosphere {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  constructor(scene: THREE.Scene, sun: THREE.Vector3) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uVolume: { value: noiseVolume() },
        uDome: { value: surfaceMap("basin-panorama") },
        uSun: { value: sun },
        uTime: { value: 0 },
        uClouds: { value: 1 },
        uCloudSteps: { value: 18 },
      },
      vertexShader: `varying vec3 vRay; void main(){vec4 world=modelMatrix*vec4(position,1.);vRay=world.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*world;gl_Position.z=gl_Position.w*.999999;}`,
      fragmentShader: `precision highp sampler3D;
      varying vec3 vRay; uniform sampler3D uVolume;uniform sampler2D uDome; uniform vec3 uSun;uniform float uTime;uniform float uClouds;uniform float uCloudSteps;
      float density(vec3 p){
        float h=(p.y-130.)/146.;float profile=smoothstep(0.,.2,h)*(1.-smoothstep(.57,1.,h));
        vec3 q=(p+vec3(uTime*1.8,0.,uTime*.52))*.00018;
        float n=texture(uVolume,q).r*.58+texture(uVolume,q*2.03+vec3(.24,.31,0.)).r*.29+texture(uVolume,q*4.09).r*.13;
        return smoothstep(.47,.71,n)*profile*.7;
      }
      void main(){
        vec3 rd=normalize(vRay);float up=max(rd.y,0.);float sunDot=max(dot(rd,uSun),0.);
        vec3 sky=mix(vec3(1.15,.85,.59),vec3(.19,.33,.48),pow(up,.43));
        vec2 domeUV=vec2(.48+atan(rd.z,rd.x)/3.14159265,clamp(.5+asin(clamp(rd.y,-1.,1.))*.49,.002,.998));
        vec3 plate=texture2D(uDome,domeUV).rgb*1.48;
        sky=mix(sky,plate,max(1.-smoothstep(.025,.14,rd.y),uClouds*.92));
        sky+=vec3(1.,.63,.29)*(pow(sunDot,20.)*.23+pow(sunDot,1200.)*7.);
        float tr=1.;vec3 sum=vec3(0.);
        if(uClouds>.5 && rd.y>.055){
          float a=max(0.,(130.-cameraPosition.y)/rd.y),b=min(4500.,(276.-cameraPosition.y)/rd.y);
          float stepLen=max(0.,b-a)/uCloudSteps;
          float stagger=fract(dot(gl_FragCoord.xy,vec2(.75487766,.56984029)));
          for(int i=0;i<18;i++){
            if(float(i)>=uCloudSteps)break;
            vec3 p=cameraPosition+rd*(a+(float(i)+.25+stagger*.5)*stepLen);float d=density(p);
            if(d>.003){
              float sunlight=exp(-density(p+uSun*32.)*2.3-density(p+uSun*68.)*1.6);
              vec3 light=mix(vec3(.17,.2,.24),vec3(1.16,.95,.73),sunlight);
              light+=vec3(1.,.65,.27)*pow(sunDot,10.)*.5*sunlight;
              float absorb=exp(-d*stepLen*.013);sum+=tr*(1.-absorb)*light;tr*=absorb;
              if(tr<.018)break;
            }
          }
        }
        gl_FragColor=vec4(mix(sky,sky*tr+sum,smoothstep(.055,.19,up)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 12), mat);
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  update(position: THREE.Vector3, time: number) {
    this.mesh.position.copy(position);
    this.mesh.material.uniforms.uTime.value = time;
  }
  clouds(on: boolean) {
    this.mesh.material.uniforms.uClouds.value = +on;
  }
}
