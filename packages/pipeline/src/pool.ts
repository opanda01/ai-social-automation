import { z } from 'zod';
import { FORMAT_ID as HIKAYE, HikayeDraft, HikayeScript, draftIssues, draftToScript } from './formats/hikaye-anlatimi.js';
import { FORMAT_ID as MESAJ, MesajlasmaScript, SohbetDraft, sohbetIssues, sohbetToScript } from './formats/mesajlasma.js';
import { FORMAT_ID as MIT, MitDraft, MitScript, mitIssues, mitToScript } from './formats/mit-gercek.js';
import { ScriptSchema, type Script } from './script.js';

/**
 * Senaryo havuzu (yol haritası Faz 5): senaryolar Claude Code oturumunda yazılır, kod doğrular.
 * Dosya: niches/senaryolar/<niş>/<slug>.json
 *
 *   { "formatId": "hikaye-anlatimi", "taslak": { ...HikayeDraft... }, "kontrol": { ... } }   ← önerilen
 *   { "formatId": "...", "senaryo": { ...Script... }, "kontrol": { ... } }                   ← süreler elle
 *
 * "taslak": sahne süreleri koddan hesaplanır (LLM yolundaki draftToScript ile aynı), elle süre ayarı gerekmez.
 * "kontrol": yazım sırasında yapılan kırmızı çizgi kontrolünün notu (havuz modunda Haiku kontrolü yerine).
 */
export const PoolKontrol = z.object({
  /** Kontrolü kim/ne zaman yaptı (ör. "Claude Code, 2026-12-02"). */
  yapan: z.string(),
  /** niches/<niş>.yaml redLines maddelerinin her biri için tek satır sonuç. */
  kirmiziCizgiler: z.array(z.string()).min(1),
  /** Rivayet / tarihsel doğruluk notu. */
  notlar: z.string().optional(),
  /** Kanca yazım kuralı (docs/kanca-iyilestirme-plani.md): yazılan 3 adaydan seçilmeyen ikisi ve kalıbı. Seçilen kanca senaryonun kendisidir. */
  kancaAdaylari: z.array(z.string()).max(5).optional(),
});
export type PoolKontrol = z.infer<typeof PoolKontrol>;

export const PoolFile = z
  .object({
    formatId: z.string(),
    /** Konu listesindeki başlık (ör. konular/psikoloji.txt satırı). Boşsa senaryo başlığı konu olur. */
    konu: z.string().optional(),
    taslak: z.unknown().optional(),
    senaryo: z.unknown().optional(),
    kontrol: PoolKontrol,
  })
  .refine((f) => (f.taslak === undefined) !== (f.senaryo === undefined), { message: '"taslak" ya da "senaryo" alanlarından tam olarak biri olmalı' });

/** Format → render'a giren son senaryonun şeması (format kuralları dahil). */
const FORMAT_SCHEMAS: Record<string, z.ZodType<Script>> = {
  [HIKAYE]: HikayeScript as unknown as z.ZodType<Script>,
  [MESAJ]: MesajlasmaScript as unknown as z.ZodType<Script>,
  [MIT]: MitScript as unknown as z.ZodType<Script>,
};

/** "taslak" biçimi olan formatlar: taslak şeması → senaryo + ek kurallar. */
const DRAFTS: Record<string, { schema: z.ZodType; toScript: (d: never) => Script; issues: (d: never) => string[] }> = {
  [HIKAYE]: { schema: HikayeDraft, toScript: draftToScript as (d: never) => Script, issues: draftIssues as (d: never) => string[] },
  [MESAJ]: { schema: SohbetDraft, toScript: sohbetToScript as (d: never) => Script, issues: sohbetIssues as (d: never) => string[] },
  [MIT]: { schema: MitDraft, toScript: mitToScript as (d: never) => Script, issues: mitIssues as (d: never) => string[] },
};

export interface PoolParse {
  /** Konu başlığı (dosyadaki "konu" ya da senaryo başlığı). */
  konu?: string;
  script?: Script;
  kontrol?: PoolKontrol;
  issues: string[];
}

/** Havuz dosyasını okur, senaryoya çevirir ve format kurallarıyla doğrular. Ağ kullanmaz. */
export function parsePoolFile(json: unknown, allowedFormats: readonly string[]): PoolParse {
  const f = PoolFile.safeParse(json);
  if (!f.success) return { issues: f.error.issues.map((i) => `${i.path.join('.') || 'dosya'}: ${i.message}`) };
  const { formatId, taslak, senaryo, kontrol, konu } = f.data;
  if (!allowedFormats.includes(formatId)) return { issues: [`"${formatId}" bu nişte üretime hazır bir format değil (hazır: ${allowedFormats.join(', ') || 'yok'})`] };

  const issues: string[] = [];
  let script: unknown;
  if (taslak !== undefined) {
    const kind = DRAFTS[formatId];
    if (!kind) return { issues: [`"taslak" biçimi yalnızca ${Object.keys(DRAFTS).join(', ')} için var; bu formatta "senaryo" kullan`] };
    const d = kind.schema.safeParse(taslak);
    if (!d.success) return { issues: d.error.issues.map((i) => `taslak.${i.path.join('.')}: ${i.message}`) };
    issues.push(...kind.issues(d.data as never));
    script = kind.toScript(d.data as never);
  } else {
    script = senaryo;
  }

  const schema = FORMAT_SCHEMAS[formatId] ?? ScriptSchema;
  const s = schema.safeParse(script);
  if (!s.success) return { issues: [...issues, ...s.error.issues.map((i) => `${i.path.join('.') || 'senaryo'}: ${i.message}`)] };
  if (s.data.formatId !== formatId) issues.push(`senaryo.formatId "${s.data.formatId}", dosyada "${formatId}"`);
  if (s.data.voice) issues.push('senaryoda "voice" olmamalı (seslendirme sırasında eklenir)');
  return { script: s.data, kontrol, konu: (konu ?? s.data.title).trim(), issues };
}
