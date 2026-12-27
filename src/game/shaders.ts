/** Periodic procedural noise, sampled in stationary world space. */
export const glslNoise = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoiseP(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 i0 = mod(i, period);
  vec2 i1 = mod(i + 1.0, period);
  float a = hash12(vec2(i0.x, i0.y));
  float b = hash12(vec2(i1.x, i0.y));
  float c = hash12(vec2(i0.x, i1.y));
  float d = hash12(vec2(i1.x, i1.y));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbmP(vec2 p, float period) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoiseP(p, period);
    p *= 2.0;
    period *= 2.0;
    a *= 0.5;
  }
  return v;
}
float vnoise(vec2 p) { return vnoiseP(p, 4096.0); }
`;

export const rimPars = /* glsl */ `
uniform vec3 uRimColor;
uniform float uRimPower;
uniform float uRimStrength;
uniform vec3 uRimLightDirection;
`;
export const rimApply = /* glsl */ `
{
  vec3 rimV = normalize(vViewPosition);
  float rimF = pow(1.0 - clamp(dot(rimV, normal), 0.0, 1.0), uRimPower);
  rimF *= 0.22 + 0.78 * smoothstep(-0.5, 0.7, dot(normal, normalize(uRimLightDirection)));
  totalEmissiveRadiance += uRimColor * rimF * uRimStrength;
}
`;

export const sssPars = /* glsl */ `
uniform vec3 uSunDirView;
uniform vec3 uSunColor;
uniform vec3 uSSSColor;
uniform float uSSSDistortion;
uniform float uSSSPower;
uniform float uSSSScale;
uniform float uSSSAmbient;
uniform float uSSSThickness;
`;
export const sssApply = /* glsl */ `
{
  vec3 sV = normalize(vViewPosition);
  vec3 sL = normalize(uSunDirView);
  vec3 sH = normalize(sL + normal * uSSSDistortion);
  float sDot = pow(clamp(dot(sV, -sH), 0.0, 1.0), uSSSPower) * uSSSScale;
  float thick = uSSSThickness;
  float backLight = smoothstep(-0.2, 0.85, dot(-normal, sL));
  totalEmissiveRadiance += (sDot * backLight + uSSSAmbient) * thick * uSSSColor * uSunColor * sqrt(max(diffuseColor.rgb, vec3(0.001)));
}
`;

/* ------------------------------------------------------------------ */
/*  Water: planar reflection + caustics + fresnel                      */
/* ------------------------------------------------------------------ */
export const glslCaustics = /* glsl */ `
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
// distance between the two nearest animated Voronoi seeds (bright where cells meet = caustic web)
float voronoiEdge(vec2 p, float t) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(i + g);
      o = 0.5 + 0.45 * sin(t + 6.2831853 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
    }
  }
  return sqrt(f2) - sqrt(f1);
}
float caustics(vec2 p, float t) {
  float e1 = voronoiEdge(p, t);
  float e2 = voronoiEdge(p * 1.8 + 7.3, -t * 1.3);
  float c1 = 1.0 - smoothstep(0.0, 0.22, e1);
  float c2 = 1.0 - smoothstep(0.0, 0.28, e2);
  c1 *= c1;
  c2 *= c2;
  return clamp(c1 * 0.75 + c2 * 0.45 + c1 * c2, 0.0, 1.5);
}
`;

export const particleVertex = /* glsl */ `
attribute float aSize;
attribute float aLife;
attribute vec3 aColor;
attribute float aGrow;
attribute float aAlpha;
varying float vLife;
varying float vAlpha;
varying vec3 vColor;
uniform float uPixelRatio;
void main() {
  vLife = aLife;
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float size = aSize * (1.0 + (1.0 - aLife) * aGrow);
  gl_PointSize = size * uPixelRatio * (220.0 / max(-mv.z, 1.0));
  gl_Position = projectionMatrix * mv;
}
`;
export const particleFragment = /* glsl */ `
uniform sampler2D uMap;
varying float vLife;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  float fade = smoothstep(0.0, 0.15, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
  gl_FragColor = vec4(vColor, tex.a * fade * vAlpha);
  if (gl_FragColor.a < 0.003) discard;
}
`;

/* ------------------------------------------------------------------ */
/*  Volumetric fog (postprocessing Effect)                             */
/* ------------------------------------------------------------------ */
export const volumetricFogFragment = /* glsl */ `
uniform mat4 uProjInv;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform float uDensity;
uniform float uHeightFalloff;
uniform float uFogTime;
uniform float uFogSteps;
uniform sampler2D uNoise;

float hgPhase(float cosT, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(1.0 + g2 - 2.0 * g * cosT, 1.5));
}
float fogNoise(vec3 p) {
  float n1 = texture2D(uNoise, p.xz * (12.0 / 1024.0) + vec2(uFogTime * 0.02, 0.0)).r;
  float n2 = texture2D(uNoise, p.xy * (30.0 / 1024.0) + vec2(0.0, uFogTime * 0.015)).g;
  float n3 = texture2D(uNoise, p.zx * (4.0 / 1024.0) + vec2(uFogTime * 0.005)).b;
  return n1 * 0.5 + n2 * 0.25 + n3 * 0.25;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 view = uProjInv * clip;
  view.xyz /= view.w;
  vec3 worldPos = (uCamWorld * vec4(view.xyz, 1.0)).xyz;
  vec3 ray = worldPos - uCamPos;
  float sceneDist = length(ray);
  vec3 rayDir = ray / max(sceneDist, 1e-4);
  bool sky = depth > 0.99999;
  float maxDist = sky ? 650.0 : min(sceneDist, 650.0);

  const int STEPS = 20;
  float marchEnd = min(maxDist, 420.0);
  float stepLen = marchEnd / uFogSteps;
  float jitter = fract(sin(dot(uv * 1000.0, vec2(12.9898, 78.233))) * 43758.5453 + uFogTime * 7.0);
  float cosT = dot(rayDir, normalize(uSunDir));
  float phase = hgPhase(cosT, 0.5) * 1.6 + 0.12;
  float transmittance = 1.0;
  vec3 scattered = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    if (float(i) >= uFogSteps) break;
    float t = (float(i) + jitter) * stepLen;
    vec3 p = uCamPos + rayDir * t;
    float heightF = exp(-max(p.y, 0.0) * uHeightFalloff);
    float n = fogNoise(p);
    float dens = uDensity * heightF * (0.3 + 1.4 * n * n);
    float absorb = exp(-dens * stepLen);
    vec3 light = uFogColor * 0.55 + uSunColor * phase * 0.4;
    scattered += transmittance * (1.0 - absorb) * light;
    transmittance *= absorb;
  }
  // distant haze beyond the march (analytic)
  if (maxDist > marchEnd) {
    float far = exp(-(maxDist - marchEnd) * uDensity * 0.12);
    vec3 light = uFogColor * 0.55 + uSunColor * phase * 0.4;
    scattered += transmittance * (1.0 - far) * light;
    transmittance *= far;
  }
  vec3 col = inputColor.rgb * transmittance + scattered;
  // sun glow haze in the sky direction
  if (sky) {
    float sunDisk = pow(clamp(cosT, 0.0, 1.0), 220.0);
    col += uSunColor * sunDisk * 0.8 * transmittance;
  }
  outputColor = vec4(col, inputColor.a);
}
`;
