// Gujarati script -> simple English spelling, so people can search "Mohanbhai Vadher".
// Uses a schwa-deletion rule so ધનશ્યામભાઈ becomes "Dhanshyambhai", not "Dhanashyaamabhaaii".

const CONS: Record<string, string> = {
  "ક": "k", "ખ": "kh", "ગ": "g", "ઘ": "gh", "ઙ": "n", "ચ": "ch", "છ": "chh", "જ": "j", "ઝ": "z", "ઞ": "n",
  "ટ": "t", "ઠ": "th", "ડ": "d", "ઢ": "dh", "ણ": "n", "ત": "t", "થ": "th", "દ": "d", "ધ": "dh", "ન": "n",
  "પ": "p", "ફ": "f", "બ": "b", "ભ": "bh", "મ": "m", "ય": "y", "ર": "r", "લ": "l", "ળ": "l", "વ": "v",
  "શ": "sh", "ષ": "sh", "સ": "s", "હ": "h",
};
const VOWELS: Record<string, string> = {
  "અ": "a", "આ": "a", "ઇ": "i", "ઈ": "i", "ઉ": "u", "ઊ": "u", "એ": "e", "ઐ": "ai", "ઓ": "o", "ઔ": "au", "ઋ": "ru", "ઍ": "e", "ઑ": "o",
};
const MATRAS: Record<string, string> = {
  "ા": "a", "િ": "i", "ી": "i", "ુ": "u", "ૂ": "u", "ે": "e", "ૈ": "ai", "ો": "o", "ૌ": "au", "ૃ": "ru", "ૅ": "e", "ૉ": "o",
};
const DIGITS = "૦૧૨૩૪૫૬૭૮૯";
const HALANT = "્";

type Unit = { onset: string; vowel: string; implicit: boolean; tail: string; conjunct?: boolean };

function word(w: string): string {
  const units: Unit[] = [];
  let i = 0;
  let pending = "";
  while (i < w.length) {
    const ch = w[i];
    if (CONS[ch]) {
      if (w[i + 1] === HALANT) { pending += CONS[ch]; i += 2; continue; }
      const onset = pending + CONS[ch];
      const conjunct = pending.length > 0;
      pending = "";
      const m = w[i + 1];
      if (m && MATRAS[m] !== undefined) { units.push({ onset, vowel: MATRAS[m], implicit: false, tail: "", conjunct }); i += 2; }
      else { units.push({ onset, vowel: "a", implicit: true, tail: "", conjunct }); i += 1; }
    } else if (VOWELS[ch] !== undefined) {
      units.push({ onset: pending, vowel: VOWELS[ch], implicit: false, tail: "" }); pending = ""; i += 1;
    } else if (ch === "ં" || ch === "ઁ") {
      if (units.length) units[units.length - 1].tail += "n";
      i += 1;
    } else if (ch === "ઃ") {
      if (units.length) units[units.length - 1].tail += "h";
      i += 1;
    } else if (DIGITS.includes(ch)) {
      units.push({ onset: pending + String(DIGITS.indexOf(ch)), vowel: "", implicit: false, tail: "" }); pending = ""; i += 1;
    } else {
      units.push({ onset: pending + ch, vowel: "", implicit: false, tail: "" }); pending = ""; i += 1;
    }
  }
  if (pending) units.push({ onset: pending, vowel: "", implicit: false, tail: "" });
  const deleted = new Array(units.length).fill(false);
  // final schwa
  const last = units.length - 1;
  if (last > 0 && units[last].implicit && !units[last].tail) deleted[last] = true;
  // medial schwa: V C [a] C V, right to left
  for (let k = last - 1; k >= 1; k--) {
    const u = units[k];
    if (!u.implicit || u.tail || u.conjunct) continue;
    const prev = units[k - 1];
    const next = units[k + 1];
    const prevHasVowel = !!prev.vowel && !deleted[k - 1];
    const nextIsCV = !!next.onset && !!next.vowel && !deleted[k + 1];
    if (prevHasVowel && nextIsCV && u.onset.length > 0) deleted[k] = true;
  }
  return units
    .map((u, k) => {
      let tail = u.tail;
      const next = units[k + 1];
      if (tail === "n" && next && /^[pbm]/.test(next.onset)) tail = "m";
      return u.onset + (deleted[k] ? "" : u.vowel) + tail;
    })
    .join("");
}

export function toLatin(text: string): string {
  if (!text) return "";
  return text
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part)) return part;
      const w = word(part);
      return w ? w[0].toUpperCase() + w.slice(1) : w;
    })
    .join("");
}

// Loose key for matching English spellings: "Jaydip", "Jaideep" and "Jaydeep" all match.
export function looseKey(text: string): string {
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
