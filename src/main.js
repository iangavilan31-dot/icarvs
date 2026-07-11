import * as THREE from 'three';

const COUNT = window.innerWidth < 820 ? 60000 : 130000;
const PLATES = [
  '/plates/00-photo.png',
  '/plates/01-marble.png',
  '/plates/02-facet.png',
  '/plates/03-wire.png',
];
const CREAM_LIN = [0.874, 0.833, 0.712];

const canvas = document.getElementById('stage');
const msg = document.getElementById('msg');
const tag = document.getElementById('tag');
const chapter = document.getElementById('chapter');
const finale = document.getElementById('finale');
const rulerMark = document.getElementById('rulerMark');
const svL1 = document.getElementById('svL1');
const svT1 = document.getElementById('svT1');
const svL2 = document.getElementById('svL2');
const svT2 = document.getElementById('svT2');

const CHAPTERS = [
  'he built wings.',
  'they carved him.',
  'we scanned him.',
  'reduced him to line.',
  'only light remained.',
];
const ACTS = ['01 · flesh', '02 · marble', '03 · facet', '04 · wire', '05 · point'];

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

// One shared grid across every plate (the foundry locks composition, so pixel
// (x,y) is the same piece of figure in every state). Each particle keeps its
// x/y for all photographic states and only trades color + relief. Colors that
// sit close to that plate's own background are faded to the canvas cream, so
// background drift between plates never leaves a ghost stain.
// State 4 is procedural: the figure collapses to a small bone orb; the sun stays.
function buildParticles(imgs, count) {
  const plates = imgs.map(readPixels);
  const w = Math.min(...plates.map(p => p.w));
  const h = Math.min(...plates.map(p => p.h));
  const bgs = plates.map(bgColor);
  const S = plates.length;

  const diff = (p, bg, i) =>
    Math.abs(p.px[i] - bg[0]) + Math.abs(p.px[i + 1] - bg[1]) + Math.abs(p.px[i + 2] - bg[2]);

  const cand = [];
  const step = 2;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      let d = 0;
      for (let s = 0; s < S; s++) d = Math.max(d, diff(plates[s], bgs[s], i));
      if (d > 45) cand.push(x, y);
    }
  }
  const n = cand.length / 2;
  if (n === 0) throw new Error('plates sampled to zero particles');

  const scale = 175 / w;
  const pos = [], col = [];
  for (let s = 0; s < S + 1; s++) { pos.push(new Float32Array(count * 3)); col.push(new Float32Array(count * 3)); }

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

    for (let s = 0; s < S; s++) {
      const p = plates[s];
      pos[s][j * 3] = wx;
      pos[s][j * 3 + 1] = wy;
      pos[s][j * 3 + 2] = (luma(p.px, i) - 0.5) * 26 + (Math.random() - 0.5) * 5;
      const a = Math.min(1, Math.max(0, (diff(p, bgs[s], i) - 22) / 55));
      for (let c = 0; c < 3; c++) {
        const v = lin(p.px[i + c]);
        col[s][j * 3 + c] = CREAM_LIN[c] + (v - CREAM_LIN[c]) * a;
      }
    }

    // state S (point): sun particles hold; the figure becomes a bone orb.
    // Sun = red AND in the top band, so tawny feathers/skin don't get stranded.
    const pa = plates[0];
    const isSun = y < h * 0.35 &&
      pa.px[i] > 140 && pa.px[i] > pa.px[i + 1] * 1.5 && pa.px[i] > pa.px[i + 2] * 1.5;
    if (isSun) {
      pos[S][j * 3] = pos[0][j * 3];
      pos[S][j * 3 + 1] = pos[0][j * 3 + 1];
      pos[S][j * 3 + 2] = pos[0][j * 3 + 2];
      for (let c = 0; c < 3; c++) col[S][j * 3 + c] = col[0][j * 3 + c];
    } else {
      const u = Math.cbrt(Math.random()) * 5.5;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[S][j * 3] = -5 + u * Math.sin(ph) * Math.cos(th);
      pos[S][j * 3 + 1] = -26 + u * Math.sin(ph) * Math.sin(th);
      pos[S][j * 3 + 2] = u * Math.cos(ph);
      const tone = 0.72 + Math.random() * 0.12;
      col[S][j * 3] = tone; col[S][j * 3 + 1] = tone * 0.96; col[S][j * 3 + 2] = tone * 0.86;
    }
  }
  return { pos, col };
}

const vert = /* glsl */`
  attribute vec3 aPos1; attribute vec3 aPos2; attribute vec3 aPos3; attribute vec3 aPos4;
  attribute vec3 aCol0; attribute vec3 aCol1; attribute vec3 aCol2; attribute vec3 aCol3; attribute vec3 aCol4;
  attribute float aRand;
  uniform float uT;
  uniform float uSize;
  varying vec3 vColor;
  void main() {
    float tt = clamp(uT, 0.0, 3.999);
    float s = floor(tt);
    float f = tt - s;
    vec3 pa, pb, ca, cb;
    if (s < 0.5)      { pa = position; pb = aPos1; ca = aCol0; cb = aCol1; }
    else if (s < 1.5) { pa = aPos1;    pb = aPos2; ca = aCol1; cb = aCol2; }
    else if (s < 2.5) { pa = aPos2;    pb = aPos3; ca = aCol2; cb = aCol3; }
    else              { pa = aPos3;    pb = aPos4; ca = aCol3; cb = aCol4; }
    float span = 0.45;
    float e = smoothstep(aRand * (1.0 - span), aRand * (1.0 - span) + span, f);
    float k = e * (1.0 - e) * 4.0;
    vec3 p = mix(pa, pb, e);
    p += k * vec3(
      sin(aRand * 43.0 + p.y * 0.13),
      cos(aRand * 91.0 + p.x * 0.11),
      sin(aRand * 17.0 + p.y * 0.07)
    ) * 13.0;
    vColor = mix(ca, cb, e);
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
    const imgs = await Promise.all(PLATES.map(loadImage));
    built = buildParticles(imgs, COUNT);
  } catch (err) {
    msg.textContent = 'the foundry has not run.\n\nset OPENAI_API_KEY, then:\nnpm run foundry -- --full';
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
  geo.setAttribute('position', new THREE.BufferAttribute(built.pos[0], 3));
  for (let s = 1; s <= 4; s++) geo.setAttribute('aPos' + s, new THREE.BufferAttribute(built.pos[s], 3));
  for (let s = 0; s <= 4; s++) geo.setAttribute('aCol' + s, new THREE.BufferAttribute(built.col[s], 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      uT: { value: 0 },
      uSize: { value: 2.4 * Math.min(window.devicePixelRatio, 1.5) },
    },
  });
  const group = new THREE.Group();
  group.add(new THREE.Points(geo, mat));
  scene.add(group);

  // figure sits off-center right; the empty cream field on the left is the design
  function layout() {
    const aspect = window.innerWidth / window.innerHeight;
    const worldW = 117 * aspect;
    group.position.x = Math.min(34, Math.max(0, (worldW - 175) * 0.55));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    surveyLayout();
  }

  function surveyLayout() {
    const W = window.innerWidth, H = window.innerHeight;
    svL1.setAttribute('x1', W * 0.33); svL1.setAttribute('x2', W * 0.965);
    svL1.setAttribute('y1', H * 0.54); svL1.setAttribute('y2', H * 0.54);
    svT1.setAttribute('x', W * 0.33); svT1.setAttribute('y', H * 0.54 - 12);
    svL2.setAttribute('x1', W * 0.60); svL2.setAttribute('x2', W * 0.70);
    svL2.setAttribute('y1', H * 0.70); svL2.setAttribute('y2', H * 0.70);
    svT2.setAttribute('x', W * 0.70 + 10); svT2.setAttribute('y', H * 0.70 + 4);
  }

  let t = 0, target = 0;
  let mx = 0, my = 0;
  let curIdx = -1, swapping = false;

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

  window.addEventListener('resize', layout);
  layout();

  const clamp01 = v => Math.min(1, Math.max(0, v));

  function surveyUpdate(uT) {
    const k1in = clamp01((uT - 0.85) / 0.3), k1out = clamp01((2.15 - uT) / 0.3);
    const len1 = svL1.getAttribute('x2') - svL1.getAttribute('x1');
    svL1.setAttribute('stroke-dasharray', len1);
    svL1.setAttribute('stroke-dashoffset', len1 * (1 - k1in));
    const o1 = Math.min(k1in, k1out);
    svL1.style.opacity = o1; svT1.style.opacity = o1 * (k1in > 0.95 ? 1 : 0);

    const k2in = clamp01((uT - 1.85) / 0.3), k2out = clamp01((2.95 - uT) / 0.3);
    const len2 = svL2.getAttribute('x2') - svL2.getAttribute('x1');
    svL2.setAttribute('stroke-dasharray', len2);
    svL2.setAttribute('stroke-dashoffset', len2 * (1 - k2in));
    const o2 = Math.min(k2in, k2out);
    svL2.style.opacity = o2; svT2.style.opacity = o2 * (k2in > 0.95 ? 1 : 0);
  }

  function chapterUpdate(uT, endFade) {
    const idx = Math.min(4, Math.floor(uT + 0.5));
    if (idx !== curIdx && !swapping) {
      swapping = true;
      chapter.classList.add('out');
      setTimeout(() => {
        curIdx = idx;
        chapter.textContent = CHAPTERS[idx];
        tag.textContent = ACTS[idx];
        chapter.classList.remove('out');
        swapping = false;
      }, 280);
    }
    chapter.style.opacity = chapter.classList.contains('out') ? '' : String(1 - endFade);
  }

  renderer.setAnimationLoop(() => {
    t += (target - t) * 0.05;
    const uT = clamp01(t / 0.88) * 4;
    const endFade = clamp01((t - 0.90) / 0.07);
    mat.uniforms.uT.value = uT;
    camera.position.x += (mx * 6 - camera.position.x) * 0.04;
    camera.position.y += (-my * 4 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
    rulerMark.style.top = (t * 100).toFixed(2) + '%';
    finale.style.opacity = endFade;
    surveyUpdate(uT);
    chapterUpdate(uT, endFade);
    renderer.render(scene, camera);
  });
}

boot();
