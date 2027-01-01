import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function solarDirection(lat, lon, date) {
  const day = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000);
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600 + lon / 15;
  const gamma = 2 * Math.PI / 365 * (day - 1 + (hour - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const latR = THREE.MathUtils.degToRad(lat);
  const hourAngle = THREE.MathUtils.degToRad(15 * (hour - 12));
  const east = -Math.cos(decl) * Math.sin(hourAngle);
  const north = Math.cos(latR) * Math.sin(decl) - Math.sin(latR) * Math.cos(decl) * Math.cos(hourAngle);
  const up = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(hourAngle);
  return new THREE.Vector3(east, Math.max(-0.08, up), -north).normalize();
}

const skyVertex = `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const skyFragment = `
precision highp float;
varying vec3 vDirection;
uniform vec3 uSun;
uniform float uTime;
uniform float uCloud;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDirection);
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 horizon = vec3(0.73, 0.78, 0.80);
  vec3 zenith = vec3(0.12, 0.29, 0.48);
  float daylight = smoothstep(-0.12, 0.22, uSun.y);
  vec3 sky = mix(vec3(0.025, 0.035, 0.075), mix(horizon, zenith, pow(h, 0.65)), daylight);
  float sunDot = max(dot(d, normalize(uSun)), 0.0);
  float disc = pow(sunDot, 850.0);
  float halo = pow(sunDot, 14.0);
  vec2 cloudUV = vec2(atan(d.z, d.x) * 0.55, d.y * 3.0);
  float cloudField = fbm(cloudUV * 5.0 + vec2(uTime * 0.006, uTime * 0.001));
  float cloudMask = smoothstep(0.48, 0.72, cloudField + (1.0 - d.y) * 0.08) * uCloud * smoothstep(-0.05, 0.12, d.y);
  vec3 cloudColor = mix(vec3(0.26, 0.30, 0.36), vec3(0.92, 0.91, 0.86), daylight);
  vec3 color = mix(sky, cloudColor, cloudMask * 0.82);
  color += vec3(1.0, 0.68, 0.38) * halo * 0.24 * daylight;
  color += vec3(1.0, 0.83, 0.62) * disc * 1.8 * daylight;
  color = mix(color, vec3(0.78, 0.72, 0.68), pow(1.0 - abs(d.y), 9.0) * 0.18);
  gl_FragColor = vec4(color, 1.0);
}
`;

export function createRenderPipeline(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance',
    alpha: false, depth: true, stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const mobile = matchMedia('(max-width: 800px)').matches || (navigator.hardwareConcurrency || 4) <= 6;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.35 : 1.8));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9aaeb9);
  scene.fog = new THREE.FogExp2(0x9aaeb9, 0.00165);
  const hemisphere = new THREE.HemisphereLight(0xd9e8ff, 0x514a3e, 1.05);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffe4c0, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -100, right: 100, top: 100, bottom: -100, near: 1, far: 350 });
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  sun.target.position.set(0, 0, 0);
  scene.add(sun.target);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    vertexShader: skyVertex, fragmentShader: skyFragment,
    uniforms: { uSun: { value: new THREE.Vector3(0.2, 0.8, -0.4) }, uTime: { value: 0 }, uCloud: { value: 0.48 } },
    side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false,
  }));
  sky.renderOrder = -1000;
  scene.add(sky);

  let lastSunUpdate = -10;
  let lastLat = 46.15985;
  let lastLon = -60.18466;
  function update(lat, lon, elapsedSeconds = 0, now = new Date()) {
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      lastLat = lat; lastLon = lon;
    }
    sky.material.uniforms.uTime.value = elapsedSeconds;
    if (elapsedSeconds - lastSunUpdate >= 2) {
      const direction = solarDirection(lastLat, lastLon, now);
      sky.material.uniforms.uSun.value.copy(direction);
      sun.position.copy(direction).multiplyScalar(150);
      const daylight = smooth(-0.08, 0.2, direction.y);
      const golden = Math.exp(-Math.pow((direction.y - 0.08) / 0.13, 2));
      sun.intensity = 0.12 + daylight * (2.15 + golden * 1.15);
      sun.color.setRGB(1.0, 0.82 + golden * 0.12, 0.66 + daylight * 0.25);
      hemisphere.intensity = 0.32 + daylight * 0.88;
      const fogColor = new THREE.Color().setRGB(0.035 + daylight * 0.55, 0.045 + daylight * 0.61, 0.09 + daylight * 0.62);
      scene.fog.color.copy(fogColor);
      scene.background.copy(fogColor);
      scene.fog.density = 0.0012 + (1 - daylight) * 0.0012;
      lastSunUpdate = elapsedSeconds;
    }
  }
  return { renderer, scene, sun, update, mobile };
}
