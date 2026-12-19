/** Which drawing a step card shows: `drawing` when given, otherwise picked from keywords in the card text (English and Turkish). */

export const DRAWINGS = ['no-phone', 'mail', 'two-ways', 'time', 'school', 'calendar', 'language', 'money', 'work', 'home', 'question', 'not-on-list', 'suitcase', 'document'] as const;
export type DrawingName = (typeof DRAWINGS)[number];

// Order matters: the more specific rule comes first
const RULES: [DrawingName, RegExp][] = [
  ['no-phone', /\bphone|telefon/],
  ['not-on-list', /not on (the )?list|listesinde yok|listede yok/],
  ['suitcase', /suitcase|luggage|holiday|travel|bavul|tatil/],
  ['two-ways', /two (appointments|ways|routes|paths)|iki (randevu|yol|ayrı)|karıştır/],
  ['mail', /e-?mail|e-?posta|in writing|yazılı/],
  ['time', /\d+\s*(day|month|year|week|hour|gün|ay|yıl|hafta|saat)|\bdeadline|süre(?!li)/],
  ['calendar', /appointment|booking|\bdate\b|randevu|tarih/],
  ['language', /english|german|language|\b[abc][12]\b|almanca|ingilizce|\bdil/],
  ['school', /school|university|student|college|okul|üniversite|öğrenci/],
  ['money', /fee|price|cost|payment|account|euro|[€$£₺]|ücret|hesap|ödeme|harç|para/],
  ['work', /\bwork|\bjob|employer|çalış|\biş\b|işveren/],
  ['home', /\bhome\b|house|rent|family|\bev\b|konut|kira|aile/],
];

export function pickDrawing(title: string, text: string, wanted?: string): DrawingName {
  if (wanted && (DRAWINGS as readonly string[]).includes(wanted)) return wanted as DrawingName;
  // The title first: it says what the card is about; the text may mention side topics
  for (const part of [title, text]) {
    // A Turkish dotted capital I leaves a combining dot after lowercasing; drop it
    const m = part.toLowerCase().replace(/\u0307/g, '');
    const hit = RULES.find(([, re]) => re.test(m));
    if (hit) return hit[0];
  }
  return 'document';
}
