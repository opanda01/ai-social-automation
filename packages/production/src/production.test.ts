import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { loadNiches } from '@ro/core';
import { ROOT } from '@ro/tts';
import { manualChecklist, parseCallback, parseManualCallback } from './notify.js';
import { localDate, nextSlot, pickFormat, zonedTime } from './plan.js';
import { decodeGrayPng, splitPngs } from './probe.js';
import { SIMILARITY_LIMIT, similarity } from './similarity.js';

const psy = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === 'psikoloji')!;
const TZ = 'Europe/Istanbul';

test('aynı/çok yakın konu eşiği geçer, farklı konu geçmez', () => {
  assert.ok(similarity('Sokrates ve baldıran zehri', 'Sokrates ve Baldıran Zehri!') >= SIMILARITY_LIMIT);
  assert.ok(similarity('Baldıran zehri ve Sokrates', 'Sokrates ve baldıran zehri') >= SIMILARITY_LIMIT, 'kelime sırası önemsiz');
  assert.ok(similarity('Sokrates ve baldıran zehri', 'Thales ve zeytin presleri') < 0.4);
  assert.ok(similarity('Diyojen ve İskender', "Diyojen'in fenerle insan araması") < SIMILARITY_LIMIT, 'aynı kişi farklı hikâye elenmez');
});

test('format: dün kullanılan tekrar edilmez; tek hazır format varsa not düşülür', () => {
  const first = pickFormat(psy, null);
  assert.equal(first.formatId, 'mit-mi-gercek-mi'); // YAML sırasındaki ilk hazır format
  assert.equal(first.note, undefined);
  // Psikolojide iki hazır format: dönüşümlü
  assert.equal(pickFormat(psy, 'hikaye-anlatimi').formatId, 'mit-mi-gercek-mi');
  assert.equal(pickFormat(psy, 'mit-mi-gercek-mi').formatId, 'hikaye-anlatimi');
  // AI çiftte tek hazır format: dünküyle aynı olur ve not düşülür
  const cift = loadNiches(join(ROOT, 'niches')).find((n) => n.slug === 'ai-cift')!;
  const again = pickFormat(cift, 'mesajlasma');
  assert.equal(again.formatId, 'mesajlasma');
  assert.match(again.note!, /Only /);
});

test('saat dilimi: İstanbul 12:30 = 09:30 UTC; yerel gün doğru', () => {
  assert.equal(zonedTime('2026-12-01', '12:30', TZ).toISOString(), '2026-12-01T09:30:00.000Z');
  assert.equal(localDate(new Date('2026-11-30T22:30:00Z'), TZ), '2026-12-01', 'UTC 22:30 İstanbul\'da ertesi gün');
});

test('yaz saati olan dilimde de doğru (Berlin, yaz/kış)', () => {
  assert.equal(zonedTime('2026-07-01', '12:00', 'Europe/Berlin').toISOString(), '2026-07-01T10:00:00.000Z');
  assert.equal(zonedTime('2026-12-01', '12:00', 'Europe/Berlin').toISOString(), '2026-12-01T11:00:00.000Z');
});

test('sıradaki yayın saati: en az 30 dk sonrası, günde 1 yayın sınırı', () => {
  const sch = { postsPerDay: 1, slots: ['12:30', '19:00', '22:00'], rotateSlots: true };
  // 1 Aralık 10:00 İstanbul → aynı gün 12:30
  assert.equal(nextSlot(sch, TZ, new Date('2026-12-01T07:00:00Z')).toISOString(), '2026-12-01T09:30:00.000Z');
  // 12:15 → 12:30'a 15 dk var (30 dk sınırı) → 19:00
  assert.equal(nextSlot(sch, TZ, new Date('2026-12-01T09:15:00Z')).toISOString(), '2026-12-01T16:00:00.000Z');
  // O gün zaten 1 yayın var → ertesi gün 12:30
  assert.equal(nextSlot(sch, TZ, new Date('2026-12-01T07:00:00Z'), { '2026-12-01': 1 }).toISOString(), '2026-12-02T09:30:00.000Z');
});

test('Telegram buton verisi: yalnızca beklenen biçim kabul edilir', () => {
  const id = '3f2a8c1e-0b6d-4c7a-9e21-5d4f6a7b8c9d';
  assert.deepEqual(parseCallback(`onay:${id}`), { decision: 'onay', variantId: id });
  assert.deepEqual(parseCallback(`red:${id}`), { decision: 'red', variantId: id });
  assert.equal(parseCallback(`sil:${id}`), null);
  assert.equal(parseCallback(`onay:${id}; DROP TABLE`), null);
  assert.equal(parseCallback(undefined), null);
  // Elle yayın butonları ayrı biçimde; karar butonlarıyla karışmaz
  assert.deepEqual(parseManualCallback(`yukledim:${id}`), { action: 'yukledim', publicationId: id });
  assert.deepEqual(parseManualCallback(`ertele:${id}`), { action: 'ertele', publicationId: id });
  assert.equal(parseManualCallback(`onay:${id}`), null);
  assert.equal(parseCallback(`yukledim:${id}`), null);
  assert.ok(`yukledim:${id}`.length <= 64); // Telegram callback_data sınırı
});

test('elle yayın kontrol listesi: AI etiketi adımı yalnızca gerekince var', () => {
  const m = { publicationId: 'p', handle: 'example_account', videoPath: 'v.mp4', caption: 'c', aiLabel: true };
  assert.match(manualChecklist(m), /"AI label" ON/);
  assert.doesNotMatch(manualChecklist({ ...m, aiLabel: false }), /AI etiketi/);
  assert.match(manualChecklist(m), /@example_account/);
});

/** 8 bit gri PNG üretir (her satır farklı filtre türüyle) — çözücüyü test etmek için. */
function makeGrayPng(w: number, h: number, px: number[], filters: number[]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]); // CRC denetlenmiyor
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  const raw: number[] = [];
  for (let y = 0; y < h; y++) {
    const f = filters[y % filters.length]!;
    raw.push(f);
    for (let x = 0; x < w; x++) {
      const v = px[y * w + x]!;
      const a = x > 0 ? px[y * w + x - 1]! : 0;
      const b = y > 0 ? px[(y - 1) * w + x]! : 0;
      const c = x > 0 && y > 0 ? px[(y - 1) * w + x - 1]! : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]!;
      raw.push((v - pred) & 0xff);
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))]);
}

test('PNG çözücü 5 filtre türünü de doğru çözer; art arda PNG\'ler bölünür', () => {
  const w = 8, h = 5;
  const px = Array.from({ length: w * h }, (_, i) => (i * 37 + (i % 3) * 91) % 256);
  const png = makeGrayPng(w, h, px, [0, 1, 2, 3, 4]);
  assert.deepEqual([...decodeGrayPng(png)], px);
  const dark = makeGrayPng(w, h, new Array(w * h).fill(3), [1]);
  const parts = splitPngs(Buffer.concat([png, dark, png]));
  assert.equal(parts.length, 3);
  assert.ok([...decodeGrayPng(parts[1]!)].every((v) => v === 3));
});

test('mesajsız hata metni boş kalmaz: doğrulama maddeleri yazılır', async () => {
  const { errorText } = await import('./errors.js');
  const e = Object.assign(new Error(''), { name: 'ZodError', issues: [{ path: [], message: 'Total length must be 20-40 s, got 19.7 s' }] });
  assert.equal(errorText(e), 'ZodError: girdi: Total length must be 20-40 s, got 19.7 s');
});
