import type { LangCode } from './types';

export function formatINR(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.round(Math.abs(amount));
  const str = abs.toString();
  if (str.length <= 3) return `${sign}₹${str}`;
  const lastThree = str.slice(-3);
  const rest = str.slice(0, -3);
  const formattedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${sign}₹${formattedRest},${lastThree}`;
}

export function numberToWords(amount: number, lang: LangCode = 'hi'): string {
  const n = Math.round(amount);
  if (n <= 0) return 'Zero';
  if (lang === 'en') {
    return `${enWords(n)} rupees`;
  }
  // Hinglish/Indic spoken-style Indian words for high-value readback ("Das hazaar paanch sau rupaye")
  const parts: string[] = [];
  let rem = n;
  if (rem >= 100000) {
    const lakh = Math.floor(rem / 100000);
    parts.push(`${hiSmall(lakh)} lakh`);
    rem %= 100000;
  }
  if (rem >= 1000) {
    const th = Math.floor(rem / 1000);
    parts.push(`${hiSmall(th)} hazaar`);
    rem %= 1000;
  }
  if (rem >= 100) {
    const h = Math.floor(rem / 100);
    parts.push(`${hiSmall(h)} sau`);
    rem %= 100;
  }
  if (rem > 0) {
    parts.push(hiSmall(rem));
  }
  const suffix = lang === 'kn' ? 'rupayi' : lang === 'ta' ? 'rubai' : 'rupaye';
  return `${parts.join(' ')} ${suffix}`;
}

const HI_NUMS: Record<number, string> = {
  1: 'ek', 2: 'do', 3: 'teen', 4: 'chaar', 5: 'paanch', 6: 'chhe', 7: 'saat', 8: 'aath', 9: 'nau', 10: 'das',
  11: 'gyarah', 12: 'barah', 13: 'terah', 14: 'chaudah', 15: 'pandrah', 16: 'solah', 17: 'satrah', 18: 'atharah', 19: 'unnees',
  20: 'bees', 25: 'pachchees', 30: 'tees', 40: 'chaalis', 50: 'pachaas', 60: 'saath', 70: 'sattar', 80: 'assi', 90: 'nabbe',
};

function hiSmall(n: number): string {
  if (HI_NUMS[n]) return HI_NUMS[n];
  if (n < 100) {
    const tens = Math.floor(n / 10) * 10;
    const ones = n % 10;
    if (HI_NUMS[tens] && HI_NUMS[ones]) {
      return `${HI_NUMS[tens]} ${HI_NUMS[ones]}`;
    }
  }
  return String(n);
}

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function enSmall(n: number): string {
  if (n < 20) return EN_ONES[n] ?? String(n);
  if (n < 100) return `${EN_TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + EN_ONES[n % 10] : ''}`;
  return `${EN_ONES[Math.floor(n / 100)]} hundred${n % 100 ? ' ' + enSmall(n % 100) : ''}`;
}

function enWords(n: number): string {
  const parts: string[] = [];
  let rem = n;
  if (rem >= 100000) {
    parts.push(`${enSmall(Math.floor(rem / 100000))} lakh`);
    rem %= 100000;
  }
  if (rem >= 1000) {
    parts.push(`${enSmall(Math.floor(rem / 1000))} thousand`);
    rem %= 1000;
  }
  if (rem > 0) parts.push(enSmall(rem));
  return parts.join(' ');
}

const UNIT_WORDS: Record<string, number> = {
  // Hindi / Marathi / Hinglish
  ek: 1, yek: 1, one: 1, ondu: 1, onnu: 1,
  do: 2, don: 2, two: 2, eradu: 2, rendu: 2,
  teen: 3, tin: 3, three: 3, mooru: 3, moonu: 3,
  chaar: 4, char: 4, four: 4, naalku: 4, naalu: 4,
  paanch: 5, panch: 5, paach: 5, five: 5, aidu: 5, anju: 5,
  chhe: 6, che: 6, saha: 6, six: 6, aaru: 6,
  saat: 7, sat: 7, seven: 7, elu: 7, yelu: 7, ezhu: 7,
  aath: 8, ath: 8, eight: 8, entu: 8, ettu: 8,
  nau: 9, nav: 9, nine: 9, ombattu: 9, ombadhu: 9,
  das: 10, daha: 10, ten: 10, hattu: 10, paththu: 10, pathu: 10,
  gyarah: 11, eleven: 11, barah: 12, twelve: 12, terah: 13, thirteen: 13,
  chaudah: 14, fourteen: 14, pandrah: 15, fifteen: 15,
  bees: 20, vis: 20, twenty: 20, ippattu: 20, irubadhu: 20, irupadhu: 20,
  pachchees: 25, twentyfive: 25,
  tees: 30, tis: 30, thirty: 30, muppattu: 30, muppadhu: 30,
  chaalis: 40, chalis: 40, forty: 40, nalavattu: 40, naarpadhu: 40,
  pachaas: 50, pachas: 50, pannaas: 50, fifty: 50, aivattu: 50, aimbadhu: 50, aimbathu: 50,
  saath: 60, sath: 60, sixty: 60, aravattu: 60, arubadhu: 60,
  sattar: 70, seventy: 70, eppattu: 70, ezhubadhu: 70,
  assi: 80, eighty: 80, embattu: 80, enbadhu: 80,
  nabbe: 90, ninety: 90, tombattu: 90, thonnooru: 90,
  // Direct compound words in Kannada / Tamil / Marathi
  shambhar: 100, nooru: 100, nuru: 100,
  innuru: 200, inooru: 200, iranooru: 200, irunooru: 200,
  munnuru: 300, munnooru: 300,
  nalnuru: 400, nannooru: 400,
  ainuru: 500, ainooru: 500,
  aarnuru: 600,
  elnuru: 700,
  entnuru: 800,
  ombainuru: 900,
  saavira: 1000, aayiram: 1000,
};

const MULTIPLIERS: Record<string, number> = {
  sau: 100,
  so: 100,
  hundred: 100,
  she: 100,
  hazaar: 1000,
  hajar: 1000,
  thousand: 1000,
  saavira: 1000,
  aayiram: 1000,
  lakh: 100000,
  lakhs: 100000,
};

export function extractAmount(rawText: string): number | null {
  if (!rawText) return null;
  // Normalize currency markers & punctuation
  const cleaned = rawText
    .toLowerCase()
    .replace(/₹/g, ' ')
    .replace(/\b(rs\.?|rupaye|rupayi|rupees|rupee|rupaya|rupiye)\b/gi, ' ')
    .replace(/[,]/g, '');

  // 1. Check fractional Hindi phrases first: dhedh sau (150), dhai sau (250), saade X sau/hazaar
  if (/\b(dhedh|dedh)\s*(sau|so|hundred)\b/.test(cleaned)) {
    return 150;
  }
  if (/\b(dhai|adayi)\s*(sau|so|hundred)\b/.test(cleaned)) {
    return 250;
  }
  const saadeMatch = cleaned.match(/\bsaade\s+([a-z0-9]+)\s*(sau|so|hazaar|hajar)\b/);
  if (saadeMatch) {
    const base = UNIT_WORDS[saadeMatch[1]] ?? Number(saadeMatch[1]);
    const mult = MULTIPLIERS[saadeMatch[2]];
    if (Number.isFinite(base) && mult) {
      return Math.round((base + 0.5) * mult);
    }
  }
  const dhedhHazaar = cleaned.match(/\b(dhedh|dedh)\s*(hazaar|hajar)\b/);
  if (dhedhHazaar) return 1500;
  const dhaiHazaar = cleaned.match(/\b(dhai)\s*(hazaar|hajar)\b/);
  if (dhaiHazaar) return 2500;

  // 2. Check numeric digits (supports negative detection too, e.g. -50 or 500)
  const digitMatches = cleaned.match(/-?\d+(?:\.\d+)?/g);
  if (digitMatches && digitMatches.length > 0) {
    // Check if followed by multiplier word e.g. "5 hundred" or "2 hazaar"
    const m = cleaned.match(/(-?\d+)\s*(sau|so|hundred|hazaar|hajar|thousand|lakh)/);
    if (m) {
      const base = parseInt(m[1], 10);
      const mult = MULTIPLIERS[m[2]] ?? 1;
      return base * mult;
    }
    const parsed = Math.round(parseFloat(digitMatches[0]));
    if (Number.isFinite(parsed)) return parsed;
  }

  // 3. Parse spoken number word sequences
  const tokens = cleaned.replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let foundAny = false;

  for (const tok of tokens) {
    if (tok in UNIT_WORDS) {
      const val = UNIT_WORDS[tok];
      if (val >= 100) {
        current += val;
      } else {
        current += val;
      }
      foundAny = true;
    } else if (tok in MULTIPLIERS) {
      const mult = MULTIPLIERS[tok];
      if (current === 0) current = 1;
      if (mult >= 1000) {
        total += current * mult;
        current = 0;
      } else {
        current = current * mult;
      }
      foundAny = true;
    } else if (foundAny && tok !== 'and' && tok !== 'aur') {
      // End of contiguous number phrase
      break;
    }
  }

  if (!foundAny) return null;
  const result = total + current;
  return result > 0 ? result : null;
}
