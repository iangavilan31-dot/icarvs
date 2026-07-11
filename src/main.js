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

// Sample a plate into COUNT particles. Background = flat cream (detected
// from the corners), so anything that isn't background is the figure.
function samplePlate(img, count) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, w, h).data;

  const corner = (x, y) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const cs = [corner(4, 4), corner(w - 5, 4), corner(4, h - 5), corner(w - 5, h - 5)];
  const bg = [0, 1, 2].map(k => cs.reduce((s, c) => s + c[k], 0) / 4);

  const cand = [];
  const step = 2;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const d = Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]);
      if (d > 60) cand.push(x, y, r, g, b);
    }
  }
  const n = cand.length / 5;
  if (n === 0) throw new Error('plate sampled to zero particles');

  const scale = 175 / w;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let j = 0; j < count; j++) {
    const k = (j % n) * 5;
    const jitter = j >= n ? 1.2 : 0;
    const x = cand[k], y = cand[k + 1];
    const r = cand[k + 2] / 255, g = cand[k + 3] / 255, b = cand[k + 4] / 255;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    pos[j * 3] = (x - w / 2) * scale + (Math.random() - 0.5) * jitter;
    pos[j * 3 + 1] = -(y - h / 2) * scale + (Math.random() - 0.5) * jitter;
    pos[j * 3 + 2] = (luma - 0.5) * 26 + (Math.random() - 0.5) * 5;
    col[j * 3] = Math.pow(r, 2.2);
    col[j * 3 + 1] = Math.pow(g, 2.2);
    col[j * 3 + 2] = Math.pow(b, 2.2);
  }
  return { pos, col };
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
  let a, b;
  try {
    const [imgA, imgB] = await Promise.all([loadImage(PLATE_A), loadImage(PLATE_B)]);
    a = samplePlate(imgA, COUNT);
    b = samplePlate(imgB, COUNT);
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
  geo.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  geo.setAttribute('aPosB', new THREE.BufferAttribute(b.pos, 3));
  geo.setAttribute('aColA', new THREE.BufferAttribute(a.col, 3));
  geo.setAttribute('aColB', new THREE.BufferAttribute(b.col, 3));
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

  window.addEventListener('scroll', () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    target = max > 0 ? window.scrollY / max : 0;
  }, { passive: true });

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
