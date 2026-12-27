/**
 * One spelling for the learner. The curated texts write Arabic names with scholarly marks
 * (al-Naẓm, Banāt Naʿsh) while the sky labels use plain letters (Al-Nazm, Banat Na'sh), so
 * a learner had to match two spellings of one name. The interface shows plain letters
 * everywhere, by the same rules as the labels (tools/catalogue, UFUQ_PLAIN_V1). Titles of
 * cited works keep their printed spelling.
 */
const COMBINING = /[\u0300-\u036f]/g;
const LETTER = /[A-Za-z\u00c0-\u024f\u1e00-\u1eff]/;
const NEEDS_WORK = /[\u00c0-\u024f\u1e00-\u1eff\u02be\u02bf]/;

export function plainLetters(text: string): string {
  if (!NEEDS_WORK.test(text)) return text;
  const kept = text.replace(/\u02be/g, '').replace(/\u02bf/g, (_mark, at: number) => {
    const before = text[at - 1] ?? '';
    const after = text[at + 1] ?? '';
    // Between two letters the ʿayn is an apostrophe; at the edge of a word it is dropped.
    return LETTER.test(before) && LETTER.test(after) ? "'" : '';
  });
  return kept.normalize('NFD').replace(COMBINING, '').normalize('NFC');
}

/** Applies plainLetters to every text of a response, leaving references as printed. */
export function inPlainLetters<T>(value: T): T {
  if (typeof value === 'string') return plainLetters(value) as T;
  if (Array.isArray(value)) {
    // Star arrays are numbers: thousands of entries that need no visit.
    if (typeof value[0] === 'number') return value;
    return value.map((item: unknown) => inPlainLetters(item)) as T;
  }
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        key === 'references' || key === 'attributions' ? item : inPlainLetters(item),
      ]),
    ) as T;
  return value;
}
