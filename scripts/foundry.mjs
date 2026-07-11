// ICARVS foundry — build-time image pipeline. Runs ONCE on the dev machine;
// the API key never ships to the client. Generates the master photoreal plate,
// then EDITS the same plate down the abstraction ladder so composition stays
// locked across states.
//
//   npm run foundry            -> spike: 00-photo + 01-marble
//   npm run foundry -- --full  -> full ladder: + 02-facet + 03-wire
//   npm run foundry -- --force -> regenerate even if files exist

import { writeFile, readFile, access } from 'node:fs/promises';
import path from 'node:path';

const KEY = process.env.OPENAI_API_KEY;
if (!KEY) {
  console.error('OPENAI_API_KEY is not set. Aborting — the foundry needs it.');
  process.exit(1);
}

const OUT = path.resolve(import.meta.dirname, '..', 'public', 'plates');
const SIZE = '1536x1024';
const QUALITY = process.env.FOUNDRY_QUALITY || 'medium';
const FORCE = process.argv.includes('--force');
const FULL = process.argv.includes('--full');

const MASTER_PROMPT = `Photorealistic cinematic photograph of Icarus: a young man with very large outstretched wings of white and tawny feathers, seen from behind at three-quarter angle, head tilted up. He occupies the lower half of the frame. High above him, a perfectly flat matte terracotta-red circular sun disc. The entire background is one solid flat pale cream color (hex EFE9DC) — no sky, no clouds, no gradient, no texture, just flat cream. Soft window light from the left, muted natural palette: bone, olive, umber, warm skin. Hyper-detailed individual feathers and skin pores, shot on medium format film. Massive negative space around the figure. No text.`;

const LADDER = [
  {
    file: '01-marble.png',
    prompt: 'Keep the exact same composition, camera angle, pose, framing, red sun disc and flat cream background. Transform the man and his wings into a single monolithic white Carrara marble statue: every feather carved from stone, matte museum finish, subtle chisel marks, soft directional light. Nothing else changes.',
  },
  {
    file: '02-facet.png',
    prompt: 'Keep the exact same composition, camera angle, pose, framing, red sun disc and flat cream background. Reduce the marble statue into matte bone-white faceted low-poly geometry: large flat triangular planes, no surface detail, like an early 3D scan. Nothing else changes.',
    from: '01-marble.png',
  },
  {
    file: '03-wire.png',
    prompt: 'Keep the exact same composition, camera angle, pose, framing, red sun disc and flat cream background. Reduce the faceted figure to a minimal thin dark-ink wireframe line drawing of the same silhouette on the flat cream background, like a technical contour study. Nothing else changes.',
    from: '02-facet.png',
  },
];

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function saveB64(b64, file) {
  const p = path.join(OUT, file);
  await writeFile(p, Buffer.from(b64, 'base64'));
  console.log('  saved', file, (b64.length * 0.75 / 1024 / 1024).toFixed(1) + 'MB');
}

async function generate(prompt, file) {
  const p = path.join(OUT, file);
  if (!FORCE && await exists(p)) { console.log('  skip (exists)', file); return; }
  console.log('generating', file, '...');
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-image-1', prompt, size: SIZE, quality: QUALITY, n: 1 }),
  });
  if (!res.ok) throw new Error(`generations ${res.status}: ${await res.text()}`);
  const json = await res.json();
  await saveB64(json.data[0].b64_json, file);
}

async function edit(fromFile, prompt, file) {
  const p = path.join(OUT, file);
  if (!FORCE && await exists(p)) { console.log('  skip (exists)', file); return; }
  console.log('editing', fromFile, '->', file, '...');
  const buf = await readFile(path.join(OUT, fromFile));
  const form = new FormData();
  form.append('model', 'gpt-image-1');
  form.append('image', new Blob([buf], { type: 'image/png' }), fromFile);
  form.append('prompt', prompt);
  form.append('size', SIZE);
  form.append('quality', QUALITY);
  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`edits ${res.status}: ${await res.text()}`);
  const json = await res.json();
  await saveB64(json.data[0].b64_json, file);
}

const t0 = Date.now();
await generate(MASTER_PROMPT, '00-photo.png');
const steps = FULL ? LADDER : LADDER.slice(0, 1);
for (const s of steps) {
  await edit(s.from || '00-photo.png', s.prompt, s.file);
}
console.log(`foundry done in ${((Date.now() - t0) / 1000).toFixed(0)}s (quality=${QUALITY})`);
