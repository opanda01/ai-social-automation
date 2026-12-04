// Senaryoyu seslendirir ve kelime zamanlı altyazı için zamanları çıkarır (§10.3, adım 3).
//
//   npm run seslendir -- --senaryo out/psikoloji/2026-11-29-diyojen/senaryo.json
//   npm run seslendir -- --senaryo packages/video/samples/psy-story-01.json
//
// Çıktı (senaryonun klasörüne): sesli.json (render'a girer) + ses-raporu.json
// Ses dosyaları: packages/video/public/tts/<niş>/<video>/<sahne>.wav
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { HikayeScript } from '@ro/pipeline/formats/hikaye-anlatimi';
import { ScriptSchema } from '@ro/pipeline/script';
import { ROOT } from '../paths.js';
import { providerFor } from '../providers.js';
import { voiceScript } from '../voice-script.js';

const { values: a } = parseArgs({
  options: {
    senaryo: { type: 'string' },
    nis: { type: 'string', default: 'psikoloji' },
    saglayici: { type: 'string', default: 'piper' },
    ses: { type: 'string' },
  },
});
if (!a.senaryo) fail('--senaryo gerekli (senaryo JSON dosyasının yolu)');
const input = resolve(process.env.INIT_CWD ?? process.cwd(), a.senaryo);
if (!existsSync(input)) fail(`Dosya yok: ${input}`);

const parsed = ScriptSchema.safeParse(JSON.parse(readFileSync(input, 'utf8')));
if (!parsed.success) fail(`Senaryo şemaya uymuyor:\n${parsed.error.issues.map((i) => `- ${i.path.join('.')} ${i.message}`).join('\n')}`);
const script = parsed.data;

// Çıktı klasörü: senaryo zaten out/<niş>/<video>/ içindeyse orası; değilse yeni klasör
const outRoot = join(ROOT, 'out', a.nis);
const inOut = !relative(outRoot, dirname(input)).startsWith('..');
const videoDir = inOut ? dirname(input) : join(outRoot, `${new Date().toISOString().slice(0, 10)}-${slugify(script.title)}`);
mkdirSync(videoDir, { recursive: true });
const slug = basename(videoDir);

const provider = providerFor(a.saglayici, a.ses ?? null);
console.log(`Seslendiriliyor: "${script.title}" · ${provider.id}/${provider.voiceId}`);
if (!provider.publishable) console.log(`! Ses lisansı: ${provider.license} → bu video YAYINLANAMAZ (yalnızca deneme).`);

const res = await voiceScript({ script, niche: a.nis, slug, provider, musicFile: 'sfx/psy-lir-dongu.wav', log: console.log });

const fmt = res.script.formatId === 'hikaye-anlatimi' ? HikayeScript.safeParse(res.script) : ScriptSchema.safeParse(res.script);
if (!fmt.success) res.issues.push(...fmt.error.issues.map((i) => i.message));

writeFileSync(join(videoDir, 'sesli.json'), JSON.stringify(res.script, null, 2) + '\n');
writeFileSync(join(videoDir, 'ses-raporu.json'), JSON.stringify({ voice: res.script.voice, scenes: res.scenes, issues: res.issues }, null, 2) + '\n');

const total = res.script.scenes.reduce((t, s) => t + s.durationSec, 0);
const matched = res.scenes.reduce((t, s) => t + s.matchedWords, 0);
const words = res.scenes.reduce((t, s) => t + s.totalWords, 0);
console.log(`\nToplam süre: ${total.toFixed(1)} sn · kelime eşleşmesi: ${matched}/${words} (%${((matched / words) * 100).toFixed(0)}) · müzik düzeyi: ${res.script.voice!.musicVolume}`);
console.log(res.issues.length ? `Sorunlar:\n${res.issues.map((i) => `  ✗ ${i}`).join('\n')}` : '✓ Format kurallarına uyuyor');
console.log(`\nSesli senaryo: ${join(videoDir, 'sesli.json')}`);
console.log(`Render: cd packages/video && npx remotion render src/index.ts PsyStory "${join(videoDir, 'video.mp4')}" --props="${join(videoDir, 'sesli.json')}"`);

function slugify(s: string) {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i̇: 'i', ö: 'o', ş: 's', ü: 'u' };
  return s
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => map[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}
