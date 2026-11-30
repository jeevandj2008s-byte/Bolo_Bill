import type { Customer } from './types';

export interface NameMatchCandidate {
  customer: Customer;
  score: number;
  matchedTerm: string;
}

export interface NameMatchResult {
  status: 'resolved' | 'ambiguous' | 'new_customer';
  customer: Customer | null;
  candidates: NameMatchCandidate[];
}

export function jaroWinkler(s1: string, s2: string): number {
  const a = s1.toLowerCase().trim();
  const b = s2.toLowerCase().trim();
  if (a === b) return 1.0;
  if (!a.length || !b.length) return 0.0;

  const matchDistance = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = new Array<boolean>(a.length).fill(false);
  const bMatches = new Array<boolean>(b.length).fill(false);

  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, b.length);
    for (let j = start; j < end; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = true;
      bMatches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0.0;

  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }

  const jaro =
    (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  const maxPrefix = Math.min(4, a.length, b.length);
  for (let i = 0; i < maxPrefix; i++) {
    if (a[i] === b[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Transliterates common Indian script characters/aspirations and builds
 * a Double-Metaphone-style phonetic key tuple [primary, secondary].
 */
export function transliterateIndian(input: string): string {
  const s = input
    .toLowerCase()
    .trim()
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/sh/g, 's')
    .replace(/chh/g, 'c')
    .replace(/zh/g, 'z')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/v/g, 'w')
    .replace(/[^a-z0-9\s]/g, '');
  return s;
}

export function doubleMetaphoneIndian(input: string): [string, string] {
  const word = transliterateIndian(input).replace(/\s+/g, '');
  if (!word) return ['', ''];

  let primary = '';
  let secondary = '';
  let i = 0;

  while (i < word.length && primary.length < 8) {
    const ch = word[i];
    const next = word[i + 1] ?? '';
    if (i === 0 && 'aeiou'.includes(ch)) {
      primary += 'A';
      secondary += 'A';
      i++;
      continue;
    }
    if ('aeiou'.includes(ch)) {
      i++;
      continue;
    }
    if (ch === next) {
      i++;
      continue;
    }
    if (ch === 'c') {
      if (next === 'h') {
        primary += 'X';
        secondary += 'X';
        i += 2;
      } else if ('eiy'.includes(next)) {
        primary += 'S';
        secondary += 'S';
        i++;
      } else {
        primary += 'K';
        secondary += 'K';
        i++;
      }
    } else if (ch === 'k' || ch === 'q') {
      primary += 'K';
      secondary += 'K';
      i++;
    } else if (ch === 'g' || ch === 'j') {
      primary += 'J';
      secondary += 'K';
      i++;
    } else if (ch === 's' || ch === 'z') {
      primary += 'S';
      secondary += ch === 'z' ? 'J' : 'S';
      i++;
    } else if (ch === 't' || ch === 'd') {
      primary += 'T';
      secondary += 'T';
      i++;
    } else if (ch === 'p' || ch === 'b' || ch === 'f') {
      primary += 'P';
      secondary += 'P';
      i++;
    } else if (ch === 'w' || ch === 'v') {
      primary += 'V';
      secondary += 'F';
      i++;
    } else if (ch === 'y') {
      primary += 'Y';
      secondary += 'A';
      i++;
    } else {
      primary += ch.toUpperCase();
      secondary += ch.toUpperCase();
      i++;
    }
  }
  return [primary, secondary];
}

function phoneticSimilarity(a: string, b: string): number {
  const [pa1, pa2] = doubleMetaphoneIndian(a);
  const [pb1, pb2] = doubleMetaphoneIndian(b);
  if (!pa1 || !pb1) return 0;
  if (pa1 === pb1 || pa1 === pb2 || pa2 === pb1) return 1.0;
  return jaroWinkler(pa1, pb1);
}

export function scoreCustomerMatch(query: string, customer: Customer): NameMatchCandidate {
  const qNorm = query.toLowerCase().trim();
  const terms: Array<{ text: string; isFullOrAlias: boolean }> = [
    { text: customer.name, isFullOrAlias: true },
    ...customer.aliases.map((a) => ({ text: a, isFullOrAlias: true })),
  ];
  const firstToken = customer.name.split(/\s+/)[0];
  if (firstToken && firstToken.toLowerCase() !== customer.name.toLowerCase()) {
    terms.push({ text: firstToken, isFullOrAlias: false });
  }

  let bestScore = 0;
  let bestTerm = customer.name;

  for (const { text: term, isFullOrAlias } of terms) {
    const tNorm = term.toLowerCase().trim();
    if (!tNorm) continue;
    if (qNorm === tNorm && isFullOrAlias) {
      return { customer, score: 1.0, matchedTerm: term };
    }
    const jw = jaroWinkler(qNorm, tNorm);
    const ph = phoneticSimilarity(qNorm, tNorm);
    let combined = 0.65 * jw + 0.35 * ph;

    if (!isFullOrAlias && qNorm === tNorm) {
      combined = 0.90; // First-name-only match leaves room for ambiguity check
    } else if (tNorm.startsWith(qNorm) && qNorm.length >= 4 && tNorm.length - qNorm.length <= 5) {
      combined = Math.max(combined, 0.89);
    }
    if (combined > bestScore) {
      bestScore = combined;
      bestTerm = term;
    }
  }

  return { customer, score: Number(bestScore.toFixed(4)), matchedTerm: bestTerm };
}

export function matchCustomerName(query: string, customers: Customer[]): NameMatchResult {
  const clean = query.trim();
  if (!clean) {
    return { status: 'new_customer', customer: null, candidates: [] };
  }

  const scored = customers
    .map((c) => scoreCustomerMatch(clean, c))
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return { status: 'new_customer', customer: null, candidates: [] };
  }

  const top = scored[0];
  const runnerUp = scored[1];
  const qLower = clean.toLowerCase();

  // Exact full-name or alias match wins when unambiguous
  if (top.score === 1.0 && (!runnerUp || runnerUp.score < 0.99)) {
    return { status: 'resolved', customer: top.customer, candidates: scored.slice(0, 3) };
  }

  // If query is a prefix of 2+ distinct customers (e.g., "Suresh" -> "Suresh Patil" & "Sureshbhai Shah")
  const prefixCollisions = scored.filter(
    (c) =>
      c.customer.name.toLowerCase().startsWith(qLower) ||
      c.customer.aliases.some((a) => a.toLowerCase().startsWith(qLower))
  );
  if (prefixCollisions.length >= 2 && qLower.length >= 4) {
    return {
      status: 'ambiguous',
      customer: null,
      candidates: prefixCollisions.slice(0, 2),
    };
  }

  // Spec section 8:
  // If best match >= 0.92 and runner-up is > 0.05 behind, auto-resolve.
  if (top.score >= 0.92 && (!runnerUp || top.score - runnerUp.score > 0.05)) {
    return { status: 'resolved', customer: top.customer, candidates: scored.slice(0, 3) };
  }

  // If two candidates are within 0.05 and top >= 0.72, disambiguate
  if (runnerUp && top.score >= 0.72 && top.score - runnerUp.score <= 0.05) {
    return { status: 'ambiguous', customer: null, candidates: [top, runnerUp] };
  }

  // Good single match >= 0.80 when no close runner-up
  if (top.score >= 0.80 && (!runnerUp || top.score - runnerUp.score > 0.05)) {
    return { status: 'resolved', customer: top.customer, candidates: scored.slice(0, 3) };
  }

  return { status: 'new_customer', customer: null, candidates: scored.slice(0, 2) };
}
