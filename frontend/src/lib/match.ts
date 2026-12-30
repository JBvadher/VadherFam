/**
 * Spelling-tolerant matching in Gujarati and English, for every list that is searched in the browser.
 *
 *   match(text, query) -> 2 what was typed is there
 *                         1 likely: sounds the same (Hemant / Himant / Haimant / હેમંત) or one typing slip away
 *                         0 no
 *
 * The server's backend/src/handlers/matching.py follows the same rules (and translit.py the same spelling); both
 * are tested against backend/reference/match_cases.json, so change them together.
 */
export const EXACT = 2, LIKELY = 1, NO = 0;
export type Hit = 0 | 1 | 2;

const zip = (a: string, b: string) => Object.fromEntries(a.split(" ").map((x, i) => [x, b.split(" ")[i]])) as Record<string, string>;
const CONS = zip(
  "ક ખ ગ ઘ ઙ ચ છ જ ઝ ઞ ટ ઠ ડ ઢ ણ ત થ દ ધ ન પ ફ બ ભ મ ય ર લ ળ વ શ ષ સ હ",
  "k kh g gh n ch chh j z n t th d dh n t th d dh n p f b bh m y r l l v sh sh s h",
);
const VOWELS = zip("અ આ ઇ ઈ ઉ ઊ એ ઐ ઓ ઔ ઋ ઍ ઑ", "a a i i u u e ai o au ru e o");
const MATRAS = zip("\u0ABE \u0ABF \u0AC0 \u0AC1 \u0AC2 \u0AC7 \u0AC8 \u0ACB \u0ACC \u0AC3 \u0AC5 \u0AC9", "a i i u u e ai o au ru e o");
const DIGITS = "૦૧૨૩૪૫૬૭૮૯";
const HALANT = "\u0ACD";
const GUJ = /[\u0A80-\u0AFF]/;

type Unit = { onset: string; vowel: string; implicit: boolean; tail: string; conjunct: boolean };

function wordToLatin(w: string): string {
  const units: Unit[] = [];
  const add = (onset: string, vowel = "", implicit = false, conjunct = false) => units.push({ onset, vowel, implicit, tail: "", conjunct });
  let i = 0, pending = "";
  while (i < w.length) {
    const ch = w[i], nxt = w[i + 1] ?? "";
    if (ch in CONS) {
      if (nxt === HALANT) {
        pending += CONS[ch];
        i += 2;
        continue;
      }
      const conjunct = !!pending, onset = pending + CONS[ch];
      pending = "";
      if (nxt in MATRAS) {
        add(onset, MATRAS[nxt], false, conjunct);
        i += 2;
      } else {
        add(onset, "a", true, conjunct);
        i += 1;
      }
      continue;
    }
    if (ch in VOWELS) {
      add(pending, VOWELS[ch]);
      pending = "";
    } else if (ch === "\u0A82" || ch === "\u0A81") {
      if (units.length) units[units.length - 1].tail += "n";
    } else if (ch === "\u0A83") {
      if (units.length) units[units.length - 1].tail += "h";
    } else {
      add(pending + (DIGITS.includes(ch) ? String(DIGITS.indexOf(ch)) : ch));
      pending = "";
    }
    i += 1;
  }
  if (pending) add(pending);
  const last = units.length - 1;
  const gone = units.map(() => false);
  if (last > 0 && units[last].implicit && !units[last].tail) gone[last] = true;
  for (let k = last - 1; k > 0; k--) {
    const u = units[k], prev = units[k - 1], next = units[k + 1];
    if (!u.implicit || u.tail || u.conjunct || !u.onset) continue;
    if (prev.vowel && !gone[k - 1] && next.onset && next.vowel && !gone[k + 1]) gone[k] = true;
  }
  return units
    .map((u, k) => u.onset + (gone[k] ? "" : u.vowel) + (u.tail === "n" && /^[pbm]/.test(units[k + 1]?.onset ?? "") ? "m" : u.tail))
    .join("");
}

function looseKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/ee|ii/g, "i")
    .replace(/oo|uu/g, "u")
    .replace(/aa/g, "a")
    .replace(/ai/g, "ay")
    .replace(/w/g, "v")
    .replace(/(.)\1+/g, "$1");
}

/** Lower case, Gujarati digits as 0-9, and none of the invisible joiners phones put inside Gujarati words. */
export function clean(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[\u200b-\u200d\ufeff]/g, "").replace(/[૦-૯]/g, (d) => String(DIGITS.indexOf(d)));
}

const words = (text: string) => clean(text).split(/[^a-z0-9\u0A80-\u0AFF]+/).filter(Boolean);

function sound(word: string): string {
  let s = word.replace(/[^a-z]/g, "");
  s = s.replace(/gny|dny|jny|gy|jn/g, "gn");
  s = s.replace(/chh/g, "C").replace(/ch/g, "C").replace(/ph/g, "f").replace(/x/g, "ks");
  s = s.replace(/([bcdgjkstz])h/g, "$1");
  s = s.replace(/ck/g, "k").replace(/[cq]/g, "k").replace(/w/g, "v").replace(/z/g, "j").replace(/C/g, "c");
  s = s.replace(/([kgtdpbmnvsj])r[iu](?=[a-z])/g, "$1ri");
  s = s.replace(/y(?![aeiou])/g, "i").replace(/a?[ei]+/g, "i").replace(/a?[ou]+/g, "u");
  s = s.replace(/n(?=[pb])/g, "m").replace(/(.)\1+/g, "$1");
  return s.length > 3 && s.endsWith("a") ? s.slice(0, -1) : s;
}

const SUFFIX = /^(.{3,}?)(bhai|bhay|sinhji|singhji|sinh|singh|kumar|ben|bahen|behn|kumari)$/;
const WOMAN = ["ben", "bahen", "behn", "kumari"];
type Forms = { loose: string; sound: string; stem: string; woman: boolean | null };
const cache = new Map<string, Forms>();

function forms(word: string): Forms {
  let f = cache.get(word);
  if (!f) {
    const latin = GUJ.test(word) ? wordToLatin(word).toLowerCase() : word;
    const m = latin.match(SUFFIX);
    f = { loose: looseKey(latin), sound: sound(latin), stem: sound(m ? m[1] : latin), woman: m ? WOMAN.includes(m[2]) : null };
    if (cache.size > 60000) cache.clear();
    cache.set(word, f);
  }
  return f;
}

const otherEnding = (a: Forms, b: Forms) => a.woman !== null && b.woman !== null && a.woman !== b.woman; // Hemantbhai isn't Hemantben
const bones = (s: string) => s.replace(/a/g, "");

function soundsLike(q: Forms, w: Forms): boolean {
  if (q.sound.length < 3 || w.sound.length < 3 || q.sound[0] !== w.sound[0] || otherEnding(q, w)) return false;
  if (q.sound === w.sound || (q.sound.length >= 4 && w.sound.startsWith(q.sound))) return true;
  if (q.stem.length < 3 || w.stem.length < 3) return false;
  return q.stem === w.stem || (bones(q.stem).length >= 3 && bones(q.stem) === bones(w.stem));
}

/** One slip: a letter missing, extra or swapped, or a wrong vowel. Another consonant is another name (Ramesh, Rakesh). */
function typo(q: Forms, w: Forms): boolean {
  const a = q.stem, b = w.stem, n = Math.min(a.length, b.length);
  if (otherEnding(q, w) || n < 4 || Math.abs(a.length - b.length) > 1 || a[0] !== b[0] || a === b) return false;
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return "aiu".includes(a[i]) && "aiu".includes(b[i]);
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** Many texts searched together. Build once per list (useMemo), then call search for each query. */
export class MatchIndex {
  private rows: { text: string; words: Set<string> }[];
  private vocab: Set<string>;

  constructor(texts: string[]) {
    this.vocab = new Set();
    this.rows = texts.map((t) => {
      const ws = new Set(words(t));
      ws.forEach((w) => this.vocab.add(w));
      return { text: `${clean(t)} | ${[...new Set([...ws].map((w) => forms(w).loose))].join(" ")}`, words: ws };
    });
  }

  /** For each text, in order: 2 exact, 1 likely, 0 no. An empty query matches everything. */
  search(query: string): Hit[] {
    const out: Hit[] = this.rows.map(() => EXACT);
    for (const tok of clean(query).split(/\s+/).filter(Boolean).slice(0, 6)) {
      const loose = looseKey(GUJ.test(tok) ? wordToLatin(tok) : tok);
      const exact = this.rows.map((r) => r.text.includes(tok) || (!!loose && r.text.includes(loose)));
      const parts = words(tok);
      let near = new Set<string>();
      if (parts.length === 1 && !/^\d+$/.test(parts[0])) {
        const q = forms(parts[0]);
        near = new Set([...this.vocab].filter((w) => soundsLike(q, forms(w))));
        if (!near.size && !exact.includes(true)) near = new Set([...this.vocab].filter((w) => typo(q, forms(w))));
      }
      const like = (r: { words: Set<string> }) => near.size > 0 && [...near].some((w) => r.words.has(w));
      this.rows.forEach((r, i) => (out[i] = Math.min(out[i], exact[i] ? EXACT : like(r) ? LIKELY : NO) as Hit));
    }
    return out;
  }
}

/** One text against one query. For a whole list, MatchIndex or rank is faster and also catches typing slips better. */
export function match(text: string, query: string): Hit {
  return new MatchIndex([text]).search(query)[0];
}

/** The rows that match, sure matches first; `likely` marks the similar spellings. */
export function rank<R>(rows: R[], textOf: (r: R) => string, query: string): { row: R; likely: boolean }[] {
  const hits = new MatchIndex(rows.map(textOf)).search(query);
  return [EXACT, LIKELY].flatMap((want) => rows.filter((_, i) => hits[i] === want).map((row) => ({ row, likely: want === LIKELY })));
}
