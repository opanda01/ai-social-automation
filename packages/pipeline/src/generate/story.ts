import type { Niche } from '@ro/core';
import { LLMSchemaError, type LLMProvider } from '@ro/llm';
import { z } from 'zod';
import type { Script } from '../script.js';
import { FORMAT_ID, HikayeDraft, HikayeScript, draftIssues, draftToScript } from '../formats/hikaye-anlatimi.js';

/** Prompt değişince artır; content.prompt_version alanına yazılır (performansı sürümle karşılaştırmak için). */
export const STORY_PROMPT_VERSION = 'psy-story@1';

export function storySystemPrompt(niche: Niche): string {
  const format = niche.formats.find((f) => f.id === FORMAT_ID);
  if (!format) throw new Error(`Niche ${niche.slug} has no "${FORMAT_ID}" format`);
  const [minSec, maxSec] = format.durationSec;
  return `Sen "${niche.name}" Instagram hesabı için Türkçe Reels senaryosu yazan bir editörsün.

Hesabın tonu: ${niche.tone}
Hesabın özgün katkısı: ${niche.originality.trim()}

Kesin yasaklar:
${niche.redLines.map((r) => `- ${r}`).join('\n')}

Format: ${format.name} (${minSec}-${maxSec} sn). Tarihten ya da felsefeden kısa bir hikâye anlatılır, sonra gündelik hayata bağlanan bir psikoloji bulgusuyla kapanır.
Akış: ${format.beats.join(' → ')}
Örnek kanca: "${format.hook}"

Sahne sırası:
1. story-cover: kanca. Seslendirme en fazla 6 kelime; merak uyandırır, cevabı vermez.
2. 3-5 adet story-scene: hikâye ve dönüm noktası. Her 1,5-3 saniyede görsel değişsin diye sahneler kısa olsun.
3. 1 adet story-lesson: psikoloji bağlantısı.
4. story-question: izleyiciye iki seçenekli soru (yorum yazdırmak için).

Uzunluk: toplam seslendirme 85-105 kelime (Türkçe anlatımla yaklaşık ${minSec}-${maxSec - 2} sn). Kanca dışındaki her sahne 8-22 kelime.

Doğruluk kuralları:
- Kesin kaydı olmayan tarihî olayları "rivayete göre" ya da "anlatılır ki" diye anlat. Diyalog uydurma; rivayetteki sözü kullan, söz balonu (quote) seslendirmede geçen sözün birebir aynısı olsun.
- Psikoloji bağlantısı hakemli bir yayına dayanır ve claims içinde https://doi.org/... bağlantısıyla verilir. Yalnızca var olduğundan emin olduğun çalışmaları kullan. DOI'den emin değilsen o çalışmayı seçme, emin olduğun başka sağlam bir bulgu seç.
- Bulguyu abartma: ilişkisel bulgu için "ilişkili", "ortalamada" de; neden-sonuç gibi anlatma. Tekrarlanamamış (replikasyonu başarısız) bulguları kullanma.
- Rivayet için birincil antik kaynağın çevrimiçi metnini ver (ör. Perseus Digital Library, Wikisource, LacusCurtius).
- Teşhis, tedavi ya da tıbbi tavsiye yok. Gerçek kişileri psikolojik etiketle damgalama.

Biçim kuralları:
- Ekran metni (onScreenText) en fazla 7 kelime. Her sahnede zorunlu değil.
- artBrief: çizerin çizeceği sahneyi tek cümlede tarif et (sade çizgi karakterler, eski kâğıt zemin, gerçek fotoğraf yok).
- caption: ilk satır kancayı tekrarlar; ardından 1-2 cümle değer; ardından "Kaynak: ..." satırı; son satır "Seslendirme yapay zekâ ile üretildi."
- hashtags: en fazla 5, Türkçe, # ile.
- Başka hesapların metnini, başlığını ya da kurgusunu kopyalama; anlatım bizim olsun.`;
}

export interface StoryRequest {
  niche: Niche;
  topic: string;
  /** Editörün ek notu (ör. "Diyojen'in fener hikâyesini kullan"). */
  notes?: string;
  maxAttempts?: number;
}

export interface StoryResult {
  script: Script;
  draft: HikayeDraft;
  promptVersion: string;
  model: string;
  attempts: number;
  costUsd: number;
  /** Başarısız denemelerin sorunları (raporda görünür). */
  rejected: string[][];
}

/**
 * Konu → Hikâye Anlatımı senaryosu.
 * Sonnet taslak yazar; kod süreleri hesaplar ve format kurallarını denetler.
 * Sorun varsa sorun listesiyle bir kez daha denenir. Kaynak doğrulama ve kırmızı çizgi kontrolü ayrı adımdır.
 */
export async function generateStory(llm: LLMProvider, req: StoryRequest): Promise<StoryResult> {
  const system = storySystemPrompt(req.niche);
  const maxAttempts = req.maxAttempts ?? 2;
  const rejected: string[][] = [];
  let costUsd = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const feedback = rejected.length
      ? `\n\nÖnceki taslak şu sorunlar yüzünden reddedildi; bunları düzelterek baştan yaz:\n${rejected.at(-1)!.map((i) => `- ${i}`).join('\n')}`
      : '';
    const user = `Konu: ${req.topic}${req.notes ? `\nEditör notu: ${req.notes}` : ''}${feedback}`;

    let draft: HikayeDraft;
    let model: string;
    try {
      const res = await llm.generate({ tier: 'smart', promptVersion: STORY_PROMPT_VERSION, system, user, schema: HikayeDraft, maxTokens: 16000 });
      costUsd += res.costUsd;
      draft = res.data;
      model = res.model;
    } catch (e) {
      if (e instanceof LLMSchemaError) {
        rejected.push([`Şemaya uymayan çıktı: ${e.message}`]);
        continue;
      }
      throw e;
    }

    const issues = draftIssues(draft);
    const script = draftToScript(draft);
    const parsed = HikayeScript.safeParse(script);
    if (!parsed.success) issues.push(...parsed.error.issues.map((i) => i.message));

    if (!issues.length && parsed.success) {
      return { script: parsed.data, draft, promptVersion: STORY_PROMPT_VERSION, model, attempts: attempt, costUsd, rejected };
    }
    rejected.push(issues);
  }

  throw new StoryRejectedError(rejected, costUsd);
}

export class StoryRejectedError extends Error {
  constructor(
    readonly rejected: string[][],
    readonly costUsd: number,
  ) {
    super(`The script broke the rules in ${rejected.length} attempts:\n${rejected.map((r, i) => `${i + 1}. ${r.join(' | ')}`).join('\n')}`);
  }
}

/* --------------------------- Kırmızı çizgi kontrolü (Haiku) --------------------------- */

export const ReviewSchema = z.object({
  issues: z.array(
    z.object({
      severity: z.enum(['engel', 'uyari']).describe('engel: onaya gitmemeli; uyari: editör baksın'),
      sceneId: z.string().describe('İlgili sahne kimliği ya da "genel"'),
      text: z.string().describe('Sorun, tek cümle Türkçe'),
    }),
  ),
});
export type Review = z.infer<typeof ReviewSchema>;

/** Plan, "LLM kararı": kontrol işleri Haiku'da. Ucuz ikinci göz; insan onayının yerini almaz. */
export async function reviewStory(llm: LLMProvider, niche: Niche, script: Script) {
  const system = `Bir Instagram psikoloji hesabının senaryo denetçisisin. Senaryoyu yalnızca aşağıdaki kurallara göre denetle; üslup önerisi yazma.
Kurallar:
${niche.redLines.map((r) => `- ${r}`).join('\n')}
- Bilimsel bulgu abartılmamalı (ilişki neden-sonuç gibi anlatılmamalı, "kanıtlandı/kesin" gibi ifadeler yok).
- Kaydı belirsiz tarihî olay kesin olmuş gibi anlatılmamalı ("rivayete göre" vb. olmalı).
- Gerçek kişiye hakaret ya da psikolojik etiket yok.
Sorun yoksa issues boş dizi olsun.`;
  const user = JSON.stringify({ scenes: script.scenes.map((s) => ({ id: s.id, voiceover: s.voiceover, onScreenText: s.onScreenText, props: s.props })), caption: script.caption, claims: script.claims });
  return llm.generate({ tier: 'fast', promptVersion: 'psy-review@1', system, user, schema: ReviewSchema, maxTokens: 4000 });
}
