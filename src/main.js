import * as THREE from 'three';

const COUNT = 130000;
const PLATE_A = '/plates/00-photo.png';
const PLATE_B = '/plates/01-marble.png';

const canvas = document.getElementById('stage');
const msg = document.getElementById('msg');
const tag = document.getElementById('tag');

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('missing ' + src));
    img.src = src;
  });
}

function readPixels(img) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  return { px: cx.getImageData(0, 0, w, h).data, w, h };
}

function bgColor(p) {
  const c = (x, y) => { const i = (y * p.w + x) * 4; return [p.px[i], p.px[i + 1], p.px[i + 2]]; };
  const cs = [c(4, 4), c(p.w - 5, 4), c(4, p.h - 5), c(p.w - 5, p.h - 5)];
  return [0, 1, 2].map(k => cs.reduce((s, v) => s + v[k], 0) / 4);
}

// One shared sampling grid across BOTH plates (composition is locked by the
// foundry, so pixel (x,y) is the same piece of figure in every state). A
// particle keeps its x/y across the morph and only trades color + relief —
// material transformation, not particle soup.
function buildParticles(imgA, imgB, count) {
  const A = readPixels(imgA), B = readPixels(imgB);
  const w = Math.min(A.w, B.w), h = Math.min(A.h, B.h);
  const bgA = bgColor(A), bgB = bgColor(B);

  const cand = [];
  const step = 2;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      const dA = Math.abs(A.px[i] - bgA[0]) + Math.abs(A.px[i + 1] - bgA[1]) + Math.abs(A.px[i + 2] - bgA[2]);
      const dB = Math.abs(B.px[i] - bgB[0]) + Math.abs(B.px[i + 1] - bgB[1]) + Math.abs(B.px[i + 2] - bgB[2]);
      if (Math.max(dA, dB) > 45) cand.push(x, y);
    }
  }
  const n = cand.length / 2;
  if (n === 0) throw new Error('plates sampled to zero particles');

  const scale = 175 / w;
  const posA = new Float32Array(count * 3), posB = new Float32Array(count * 3);
  const colA = new Float32Array(count * 3), colB = new Float32Array(count * 3);

  const lin = v => Math.pow(v / 255, 2.2);
  const luma = (px, i) => (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;

  const stride = Math.max(1, n / count);
  for (let j = 0; j < count; j++) {
    const k = (Math.floor(j * stride) % n) * 2;
    const extra = j * stride >= n ? 1.4 : 0;
    const jx = (Math.random() - 0.5) * (1.0 + extra);
    const jy = (Math.random() - 0.5) * (1.0 + extra);
    const x = cand[k], y = cand[k + 1];
    const wx = (x - w / 2 + jx) * scale;
    const wy = -(y - h / 2 + jy) * scale;
    const i = (y * w + x) * 4;

    posA[j * 3] = wx; posA[j * 3 + 1] = wy;
    posA[j * 3 + 2] = (luma(A.px, i) - 0.5) * 26 + (Math.random() - 0.5) * 5;
    posB[j * 3] = wx; posB[j * 3 + 1] = wy;
    posB[j * 3 + 2] = (luma(B.px, i) - 0.5) * 26 + (Math.random() - 0.5) * 5;

    colA[j * 3] = lin(A.px[i]); colA[j * 3 + 1] = lin(A.px[i + 1]); colA[j * 3 + 2] = lin(A.px[i + 2]);
    colB[j * 3] = lin(B.px[i]); colB[j * 3 + 1] = lin(B.px[i + 1]); colB[j * 3 + 2] = lin(B.px[i + 2]);
  }
  return { posA, posB, colA, colB };
}

const vert = /* glsl */`
  attribute vec3 aPosB;
  attribute vec3 aColA;
  attribute vec3 aColB;
  attribute float aRand;
  uniform float uT;
  uniform float uSize;
  varying vec3 vColor;
  void main() {
    float span = 0.38;
    float e = smoothstep(aRand * (1.0 - span), aRand * (1.0 - span) + span, uT);
    float k = e * (1.0 - e) * 4.0;
    vec3 p = mix(position, aPosB, e);
    p += k * vec3(
      sin(aRand * 43.0 + p.y * 0.13),
      cos(aRand * 91.0 + p.x * 0.11),
      sin(aRand * 17.0 + p.y * 0.07)
    ) * 15.0;
    vColor = mix(aColA, aColB, e);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = uSize * (160.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */`
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    if (dot(c, c) > 0.25) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

async function boot() {
  let built;
  try {
    const [imgA, imgB] = await Promise.all([loadImage(PLATE_A), loadImage(PLATE_B)]);
    built = buildParticles(imgA, imgB, COUNT);
  } catch (err) {
    msg.textContent = 'the foundry has not run.\n\nset OPENAI_API_KEY, then:\nnpm run foundry';
    console.error(err);
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0xEFE9DC, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 1, 600);
  camera.position.z = 170;

  const geo = new THREE.BufferGeometry();
  const rand = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) rand[i] = Math.random();
  geo.setAttribute('position', new THREE.BufferAttribute(built.posA, 3));
  geo.setAttribute('aPosB', new THREE.BufferAttribute(built.posB, 3));
  geo.setAttribute('aColA', new THREE.BufferAttribute(built.colA, 3));
  geo.setAttribute('aColB', new THREE.BufferAttribute(built.colB, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      uT: { value: 0 },
      uSize: { value: 2.4 * Math.min(window.devicePixelRatio, 1.5) },
    },
  });
  scene.add(new THREE.Points(geo, mat));

  let t = 0, target = 0;
  let mx = 0, my = 0;

  const updateTarget = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    target = max > 0 ? window.scrollY / max : 0;
  };
  window.addEventListener('scroll', updateTarget, { passive: true });
  updateTarget();
  t = target;

  window.addEventListener('pointermove', (e) => {
    mx = (e.clientX / window.innerWidth - 0.5);
    my = (e.clientY / window.innerHeight - 0.5);
  }, { passive: true });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const labels = [
    [0.02, 'gate 0 — scroll'],
    [0.25, 'the wax holds'],
    [0.6, 'the wax melts'],
    [0.92, 'marble'],
  ];

  renderer.setAnimationLoop(() => {
    t += (target - t) * 0.05;
    mat.uniforms.uT.value = t;
    camera.position.x += (mx * 6 - camera.position.x) * 0.04;
    camera.position.y += (-my * 4 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
    let text = labels[0][1];
    for (const [at, s] of labels) if (t >= at) text = s;
    if (tag.textContent !== text) tag.textContent = text;
    renderer.render(scene, camera);
  });
}

boot();
