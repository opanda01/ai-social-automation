// Builds the niche file for the user's own topic. JSON is valid YAML, so no escaping rules are needed.

/** File-safe name; the "my-" prefix keeps the file out of git. */
export function nicheSlug(name) {
  const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  const base = name
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => map[c])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `my-${base || 'niche'}`;
}

const DEFAULT_RULES = ['No invented facts, statistics or quotes', 'Do not copy other creators', 'No medical, legal or financial advice'];

export function buildNiche({ name, about, tone, avoid, language, timezone }) {
  const rules = avoid.split(';').map((r) => r.trim()).filter(Boolean);
  return {
    slug: nicheSlug(name),
    name,
    status: 'pilot',
    language,
    timezone,
    account: { handle: null, type: 'CREATOR' },
    originality: about,
    voice: { tts: 'none', voiceId: null },
    aiLabelDefault: true,
    tone: tone || 'Clear and friendly',
    brand: { colors: ['#14161F', '#F4F1EA'], font: 'Inter Tight', rules: [] },
    redLines: [...rules, ...DEFAULT_RULES],
    formats: [
      {
        id: 'anlatim',
        name: 'Explainer',
        template: 'psy-story',
        durationSec: [25, 40],
        hook: 'A short question that makes people curious',
        beats: ['hook', 'explanation', 'key point', 'question'],
      },
    ],
    schedule: { postsPerDay: 1, slots: ['12:30', '19:00'], rotateSlots: true },
    budget: { monthlyUsd: 20 },
    scoring: { originality: 3, demand: 3, producibility: 4, lowRisk: 3, copyright: 4 },
    sources: [],
  };
}
