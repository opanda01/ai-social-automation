import { z } from 'zod';

/**
 * Zod → Claude structured outputs JSON şeması.
 * API'nin desteklemediği kısıtları (min/max uzunluk, sayı sınırları, dizi sınırları, default)
 * şemadan çıkarır ve modelin görmesi için açıklamaya yazar. Asıl denetim yine zod ile, yanıt gelince yapılır.
 * oneOf (discriminatedUnion) → anyOf; her nesnede additionalProperties: false.
 */
export function toClaudeSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { io: 'output', unrepresentable: 'throw' }) as Record<string, unknown>;
  delete json.$schema;
  return clean(json) as Record<string, unknown>;
}

const LIMITS: Record<string, (v: unknown) => string> = {
  minLength: (v) => `en az ${v} karakter`,
  maxLength: (v) => `en fazla ${v} karakter`,
  minimum: (v) => `en az ${v}`,
  maximum: (v) => `en fazla ${v}`,
  exclusiveMinimum: (v) => `${v}'den büyük`,
  exclusiveMaximum: (v) => `${v}'den küçük`,
  minItems: (v) => `en az ${v} öğe`,
  maxItems: (v) => `en fazla ${v} öğe`,
  multipleOf: (v) => `${v}'in katı`,
};
const DROP = ['default', 'pattern', 'uniqueItems', 'minProperties', 'maxProperties', 'propertyNames'];

function clean(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(clean);
  if (!node || typeof node !== 'object') return node;
  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const notes: string[] = [];

  if (src.additionalProperties && typeof src.additionalProperties === 'object') {
    throw new Error('Serbest anahtarlı nesne (z.record) structured outputs ile kullanılamaz; alanları tek tek tanımla');
  }
  if ('prefixItems' in src) throw new Error('Demet (z.tuple) structured outputs ile kullanılamaz; z.array kullan');

  for (const [k, v] of Object.entries(src)) {
    if (k in LIMITS) notes.push(LIMITS[k]!(v));
    else if (DROP.includes(k)) continue;
    else if (k === 'oneOf') out.anyOf = clean(v);
    else if ((k === 'properties' || k === '$defs' || k === 'definitions') && v && typeof v === 'object') {
      // Buradaki anahtarlar alan adıdır, şema kelimesi değil: yalnızca değerleri temizle
      out[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([name, sub]) => [name, clean(sub)]));
    }
    else out[k] = clean(v);
  }
  if (out.type === 'object') {
    out.additionalProperties = false;
    if (!out.properties) out.properties = {};
  }
  if (notes.length) out.description = [out.description, `(${notes.join(', ')})`].filter(Boolean).join(' ');
  return out;
}
