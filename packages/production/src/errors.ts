/**
 * Hata metni. Bazı hatalar mesajsız gelir (ör. Postgres'e bağlanamayınca AggregateError + ECONNREFUSED);
 * o durumda iç hatalar ve kod yazılır ki uyarı boş gitmesin.
 */
export function errorText(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const inner = e instanceof AggregateError ? e.errors.map((x) => errorText(x)).filter(Boolean) : [];
  const code = (e as { code?: string }).code;
  const parts = [e.message, ...new Set(inner), code && !e.message.includes(code) ? `(${code})` : ''].filter(Boolean);
  const text = parts.join(' · ');
  if (/ECONNREFUSED/.test(text) && /5432/.test(text)) return `${text} → veritabanına bağlanılamadı; Docker Desktop açık mı? (npm run db:up)`;
  if (text) return text;
  // Mesajsız hata (ör. Remotion'dan gelen ZodError): doğrulama maddeleri ya da yığının ilk satırları
  const issues = (e as { issues?: { path?: unknown[]; message?: string }[] }).issues;
  if (issues?.length) return `${e.name}: ${issues.map((i) => `${(i.path ?? []).join('.') || 'girdi'}: ${i.message}`).join('; ')}`;
  const stack = e.stack?.split('\n').slice(0, 4).join(' | ').trim();
  return stack && stack !== e.name ? stack.slice(0, 500) : e.name;
}
