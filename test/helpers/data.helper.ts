import { currentSiteCode } from './tc-filter.helper';

export function parseNumber(inputText: string): number {
  return Number(inputText.match(/\d+/)?.[0] ?? 0);
}

// "$1,234.56" / "1.234,56" → comparable digit string
export function normalizePriceDigits(priceText: string): string {
  return (priceText ?? '').replace(/[\s.,]/g, '').toLowerCase();
}

// "1,250 pts" / "0 Points" / "0 P" → 1250 / 0 / 0 (-1 when there is no number)
export function parsePoints(pointsText: string): number {
  const digits = (pointsText ?? '').replace(/\D/g, '');
  return digits ? Number(digits) : -1;
}

/** The phone with its last digit raised by `step` (9 + 1 → 0), so the length and format stay valid. */
export function raiseLastDigit(phone: string, step: number): string {
  const lastDigit = Number(phone.slice(-1));
  return phone.slice(0, -1) + String((lastDigit + step) % 10);
}

/** True when normalized prices contain each other. */
export function pricesMatch(actual: string, expected: string): boolean {
  const a = normalizePriceDigits(actual);
  const b = normalizePriceDigits(expected);
  return Boolean(a) && Boolean(b) && (a.includes(b) || b.includes(a));
}

// "$1,234.56" -> 1234.56
export function parsePriceToNumber(priceText: string): number {
  const normalized = priceText.replace(/[^0-9.-]/g, '');
  const value = Number.parseFloat(normalized);
  return Number.isNaN(value) ? 0 : value;
}

/** Every price in the text as a number, in order ("£47.20/mo. or £1,699.00" → [47.2, 1699], "45.990.000 VND" → [45990000]). */
export function parsePriceValues(priceText: string): number[] {
  const text = (priceText ?? '').replace(/[\s  ]+/g, '');
  return (text.match(/[\d٫٬]+(?:[.,][\d٫٬]+)*/g) ?? []).map((token) => {
    let price = token.replace(/٬/g, '').replace(/٫/g, '.');
    if (price.includes(',') && price.includes('.')) {
      // The later separator is the decimal one: 2.399,95 / 1,299.95
      price = price.lastIndexOf(',') > price.lastIndexOf('.') ? price.replace(/\./g, '').replace(',', '.') : price.replace(/,/g, '');
    } else if (price.includes(',')) {
      price = /,\d{2}$/.test(price) ? price.replace(',', '.') : price.replace(/,/g, '');
    } else if (price.includes('.')) {
      price = /\.\d{2}$/.test(price) ? price : price.replace(/\./g, '');
    }
    return Number(price);
  });
}

/** Amounts written with a currency ("NT$300", "AED 500", "Rp850.000"); numbers without one (model "S26") are skipped. */
export function parseCurrencyAmounts(text: string): number[] {
  // A space can also split thousands ("R 1 500")
  const amount = '[\\d\\u066B\\u066C]+(?:[.,][\\d\\u066B\\u066C]+|[\\s\\u00A0\\u202F]\\d{3}(?!\\d))*';
  const currency = '\\$|€|£|¥|₩|₱|₫|₹|₪|⃁|円|Rp|RM|AED|د\\.إ|SAR|ر\\.س|VND|đ|Kč|Ft|lei|zł|kr|TL|₺|฿|S\\/|\\bR';
  // ID writes large amounts with a word: "Rp1 juta" = 1,000,000, "Rp500 ribu" = 500,000
  const units: Record<string, number> = { juta: 1000000, ribu: 1000 };
  const pattern = new RegExp(`(?:${currency})\\s?(${amount})(?:\\s?([Jj]uta|[Rr]ibu)\\b)?|(${amount})\\s?(?:${currency})`, 'g');
  return [...(text ?? '').matchAll(pattern)].map((match) => {
    const unit = units[(match[2] ?? '').toLowerCase()];
    // Before a unit word the comma is a decimal: "1,5 juta" = 1,500,000
    return unit ? Number(match[1].replace(',', '.')) * unit : parsePriceValues(match[1] ?? match[3])[0];
  });
}

// Symbols written next to a price; "NT$" still counts. Arabic: AED د.إ, SAR ر.س, QAR ر.ق, KWD د.ك, BHD د.ب, OMR ر.ع, EGP ج.م, JOD د.ا, MAD د.م
const PRICE_SYMBOL = '\\$|€|£|¥|₩|₱|₫|₹|₪|⃁|﷼|円|฿|₺|₴|₸|₡|₲|د\\.إ|ر\\.س|ر\\.ق|د\\.ك|د\\.ب|ر\\.ع|ج\\.م|د\\.ا|د\\.م';
// Letter currencies, upper-case codes so "try" or "all" stay words
const PRICE_CODE =
  'Kč|Ft|lei|zł|kr|лв\\.?|din\\.?|Bs\\.?|đ|S\\/|Rp|rp|R|' +
  'AED|SAR|QAR|KWD|BHD|OMR|EGP|JOD|MAD|TND|DZD|TRY|TL|PLN|CZK|HUF|RON|BGN|SEK|NOK|DKK|CHF|GBP|UAH|KZT|MYR|RM|SGD|HKD|TWD|CNY|' +
  'JPY|INR|IDR|PHP|THB|AUD|NZD|CAD|MXN|BRL|ARS|CLP|COP|PEN|ZAR|ILS|VND|vnd|USD|usd|EUR|eur|KRW|krw';
// The currency must touch the number; a code also needs a word edge, so "Ekran" / "đồng hồ" are not prices
const PRICE_PATTERN = new RegExp(
  `(?:${PRICE_SYMBOL})\\s?\\d|\\d\\s?(?:${PRICE_SYMBOL})|(?:^|[^\\p{L}])(?:${PRICE_CODE})\\s?\\d|\\d\\s?(?:${PRICE_CODE})(?![\\p{L}])`,
  'u'
);

/** True when the text is a price: a number next to a currency, or NL/BE whole euros "1.609,-". */
export function isPriceLabel(text: string): boolean {
  const value = text ?? '';
  return /^\d{1,3}(?:[.\s]?\d{3})*,-$/m.test(value) || PRICE_PATTERN.test(value);
}

/** First price line, preferring a bare price over a badge such as "Save £110" ("Save £110 / £389.00 / £499.00"). */
export function pickPriceLine(lines: string[]): string | undefined {
  const priceLines = lines.filter((line) => isPriceLabel(line));
  // Currency codes are at most 3 letters, so a 4+ letter word marks a badge
  return priceLines.find((line) => !/\p{L}{4,}/u.test(line)) ?? priceLines[0];
}

/** Price in a (multi-line) text: the price line is picked first, else the first number (BE "1409"); NaN when there is no number. */
export function parsePrice(text: string): number {
  const lines = (text ?? '').split(/\r?\n/).map((line) => line.trim());
  // "1609,-" → "1609", CH "1’299.00" → "1299.00"
  const line = (pickPriceLine(lines) ?? text ?? '').replace(/,-$/, '').replace(/(\d)['’](\d)/g, '$1$2');
  return parsePriceValues(line)[0] ?? NaN;
}

/** True when two prices are the same amount (to the cent). */
export function isSamePrice(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.005;
}

// 1234.56 -> "$1,234.56"
export function formatNumberToPrice(value: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(value);
}

/** lowercase, unify apostrophe variants, collapse whitespace. */
// "  Samsung's  Galaxy " -> "samsung's galaxy"
export function normalizeText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[‘’‚‛′`´'ʼ`]/g, "'")
    .replace(/\s+/g, ' ');
}

/** Words that must NOT immediately follow a match (e.g. "Galaxy S26" ≠ "Galaxy S26 Ultra"). */
const TOKEN_EXTENSION_WORDS = new Set([
  'ultra', 'fe', 'plus', '+', 'classic', 'edge', 'pro', 'max', 'slim', 'flip', 'fold',
  'ألترا', 'الترا', 'إف', 'إي',
]);

const TOKEN_BOUNDARIES = new Set([' ', ',', '\n', '\t', '(', ')', '-', '–', '—', '|', '·', '•']);

/** target must appear in text as a whole token, not as a prefix of a longer name. */
// isExactTokenMatch("galaxy s26 ultra", "galaxy s26") -> false / isExactTokenMatch("galaxy s26", "galaxy s26") -> true
export function isExactTokenMatch(text: string, target: string): boolean {
  if (!text || !target) return false;

  const idx = text.indexOf(target);
  if (idx < 0) return false;

  if (idx > 0 && !TOKEN_BOUNDARIES.has(text[idx - 1])) return false;

  const end = idx + target.length;
  if (end === text.length) return true;
  if (!TOKEN_BOUNDARIES.has(text[end])) return false;

  const nextToken = text.slice(end).trim().split(/[\s\-–—,(|·•]+/)[0] ?? '';
  if (!nextToken) return true;
  if (/^\d/.test(nextToken) || /^\p{Sc}/u.test(nextToken)) return true;
  return !TOKEN_EXTENSION_WORDS.has(nextToken.toLowerCase());
}

/** Removes a marker substring (and surrounding parens) from text. */
// stripMarkerText("galaxy z fold8 (samsung.com only)", "samsung.com only") -> "galaxy z fold8"
export function stripMarkerText(text: string, marker: string): string {
  if (!text || !marker) return text ?? '';
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .replace(new RegExp(`\\(?\\s*${escaped}\\s*\\)?`, 'g'), ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** lowercase, remove everything but letters/digits — for comparing values with inconsistent spacing/punctuation. */
// removeNonWordChars("512 GB | 12 GB") -> "512gb12gb"
export function removeNonWordChars(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** "256GB" | "256 GB" | "256 Go" → amount + gb/tb/mb. */
export function parseStorageSize(raw: string): { amount: string; unit: 'gb' | 'tb' | 'mb' } | undefined {
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)\s*(gb|tb|mb|go|to)\b/i);
  if (!match) {
    return undefined;
  }
  const unitRaw = match[2].toLowerCase();
  const unit = unitRaw === 'go' || unitRaw === 'gb' ? 'gb' : unitRaw === 'to' || unitRaw === 'tb' ? 'tb' : 'mb';
  return { amount: match[1], unit };
}

/** CSS / display variants: spaced or not, GB↔Go, TB↔To. */
export function storageLabelVariants(raw: string): string[] {
  const parsed = parseStorageSize(raw);
  if (!parsed) {
    const compact = raw.replace(/\s+/g, '');
    return [...new Set([raw.trim(), compact])];
  }
  const units = parsed.unit === 'gb' ? ['GB', 'Go'] : parsed.unit === 'tb' ? ['TB', 'To'] : ['MB'];
  const variants: string[] = [];
  for (const unit of units) {
    variants.push(`${parsed.amount}${unit}`, `${parsed.amount} ${unit}`);
  }
  return variants;
}

/** Unify FR Go/To with GB/TB after stripping spaces/punctuation. */
export function normalizeStorageAlnum(text: string): string {
  return removeNonWordChars(text).replace(/go/g, 'gb').replace(/to/g, 'tb');
}

/** Chip text may include a price line ("256GB\\n$1,199.99") — keep the capacity token only. */
export function pickStorageLabel(raw: string): string {
  const match = raw.match(/(\d+(?:\.\d+)?)\s*(gb|tb|mb|go|to)\b/i);
  return match ? match[0].replace(/\s+/g, ' ').trim() : raw.trim();
}

/** Summary/chip text may be "256 GB", "256GB", or "256 Go". */
export function storageCapacityMatches(actual: string, expected: string): boolean {
  const a = normalizeStorageAlnum(actual);
  const b = normalizeStorageAlnum(expected);
  return Boolean(a) && Boolean(b) && (a.includes(b) || b.includes(a));
}

type ColorMap = Record<string, string>;

/** Per-site color name overrides. "common" applies to both device types; "watch"/"mobile" override it. */
const SITE_COLOR_MAPS: Record<string, { common?: ColorMap; watch?: ColorMap; mobile?: ColorMap }> = {
  SE: { common: { 'Titanium Silverblue': 'Titanium Silverblue' } },
  CN: { watch: { Black: '月陨黑', White: '星系白', Silver: '远空银', Graphite: '岩影灰', Cream: '云凝白' } },
  TW: { common: { Jetblack: 'Jet Black', Coralred: 'Coral Red' } },
  IT: { common: { Jetblack: 'Jet black', Coralred: 'Coral Red' } },
  CL: { common: { 'Silver Shadow': 'Silver  Shadow', Silver: 'Plata', Black: 'Negro' } },
  HK: { watch: { Graphite: '黑', Silver: '銀', White: '白', Black: '黑' } },
  PL: {
    common: { Lavender: 'Levander' },
    watch: { Graphite: 'Grafitowy', Silver: 'Srebrny', Black: 'Czarny', White: 'Biały', Cream: 'Kremowy' },
  },
  CA_FR: {
    common: { Cream: 'cream' },
    watch: { Black: 'Noir', White: 'Blanc', Silver: 'Argenté' },
  },
  ES: { watch: { Graphite: 'Gris Oscuro', Silver: 'Plateado', Black: 'Negro', White: 'Blanco' } },
  FR: {
    watch: { Silver: 'Argent', Black: 'Noir', White: 'Blanc', Cream: 'Crème' },
  },
  PT: { watch: { Graphite: 'Grafite', Silver: 'Prateado', Black: 'Preto', White: 'Branco', Cream: 'Creme' } },
  MX: { watch: { Graphite: 'Grafito', Silver: 'Plata' } },
  TR: { watch: { Silver: 'Gümüş', Graphite: 'Koyu Gri', Black: 'Siyah', White: 'Beyaz' } },
};

/**
 * Watch Ultra (SM-L7 SKUs) has its own color-naming scheme, unrelated to SITE_COLOR_MAPS above.
 * "default" always applies first — every site needs the short→full name expansion below, even
 * sites with no further override — then a site entry, if any, overrides on top of it.
 */
const WATCH_ULTRA_COLOR_MAPS: Record<string, ColorMap> = {
  default: {
    'Absolute White': 'Titanium White',
    Gray: 'Titanium Gray',
    Blue: 'Titanium Blue',
    Silver: 'Titanium Silver',
  },
  // Both "Gray" and the already-expanded "Titanium Gray" are mapped since our data stores the
  // expanded form, but keep the raw short form covered too.
  AU: { 'Titanium Gray': 'Titanium Grey', Gray: 'Titanium Grey' },
  UK: { 'Titanium Gray': 'Titanium Grey' },
  CN: {
    'Absolute White': '钛瓷白',
    Gray: '钛岩灰',
    Blue: '钛屿蓝',
    Silver: '钛铂银',
    'Titanium Silver': '钛霜银',
    'Titanium Gray': '钛影灰',
  },
  HK: { 'Absolute White': '鈦金白', Gray: '鈦金灰', Blue: '鈦金藍', Silver: '鈦金銀' },
  CA_FR: {
    Gray: 'Gris titane',
    Blue: 'Bleu titane',
    Silver: 'Argenté titane',
    'Titanium Silver': 'Argent titane',
    'Titanium Gray': 'Gris titane',
  },
  ES: {
    'Absolute White': 'Blanco Titanio',
    Blue: 'Azul Titanio',
    Silver: 'Plateado Titanio',
    'Titanium Gray': 'Gris Titanio',
    'Titanium Silver': 'Plateado Titanio',
  },
  PL: {
    'Absolute White': 'Tytanowy biały',
    Gray: 'Tytanowy szary',
    Blue: 'Tytanowy niebieski',
    Silver: 'Tytanowy srebrny',
    'Titanium Gray': 'Tytanowy szary',
    'Titanium Silver': 'Tytanowy srebrny',
  },
  FR: {
    'Absolute White': 'Blanc Titane',
    Gray: 'Gris Titane',
    Blue: 'Bleu Titane',
    Silver: 'Argent Titane',
    'Titanium Gray': 'Noir Titane',
    'Titanium Silver': 'Argent Titane',
  },
  PT: {
    'Absolute White': 'Branco Titânio',
    Gray: 'Cinzento',
    Blue: 'Azul Titânio',
    Silver: 'Prateado',
    'Titanium Gray': 'Cinzento',
    'Titanium Silver': 'Prateado',
  },
  SG: { 'Titanium Gray': 'Titanium Grey', Gray: 'Titanium Grey' },
  MX: { Gray: 'Gris Titanio', Blue: 'Azul Titanio', Silver: 'Plata Titanio' },
  TR: { Gray: 'Gri Titanyum', Blue: 'Mavi Titanyum', Silver: 'Titanyum' },
};

function isWatchUltraSku(sku: string): boolean {
  return sku.toUpperCase().includes('SM-L7');
}

function mergeColorMaps(...maps: (ColorMap | undefined)[]): ColorMap {
  return Object.assign({}, ...maps);
}

/** Maps a raw binding color (e.g. "Gray") to what's actually shown on screen for this site/device/SKU. */
export function resolveDisplayColor(
  color: string,
  sku: string,
  deviceKind: 'phone' | 'watch',
  site: string = currentSiteCode()
): string {
  const siteCode = site.toUpperCase();

  if (isWatchUltraSku(sku)) {
    const map = mergeColorMaps(WATCH_ULTRA_COLOR_MAPS.default, WATCH_ULTRA_COLOR_MAPS[siteCode]);
    return map[color] ?? color;
  }

  const siteMap = SITE_COLOR_MAPS[siteCode];
  const deviceType = deviceKind === 'watch' ? 'watch' : 'mobile';
  const map = mergeColorMaps(siteMap?.common, siteMap?.[deviceType]);
  return map[color] ?? color;
}

export function findFirstSpecialCharIndex(str: string, chars: string[]): number {
  let minIndex = -1;
  for (const char of chars) {
    const idx = str.indexOf(char);
    if (idx !== -1 && (minIndex === -1 || idx < minIndex)) {
      minIndex = idx;
    }
  }
  return minIndex;
}

/**
 * Arabic spelling of model words on SA / AE_AR names (after normalizeArabic: alef forms unified, no diacritics).
 * Seen on device: fold, ultra (SA "جالاكسي زد فولد8 ألترا" / "إلترا"), a (SA "جالاكسي إيه 08"), s (SA "إس 26" / "اس 25"),
 * edge (SA "اس 25 ادج"), flip. The rest are the usual spellings, not yet seen.
 */
const ARABIC_MODEL_WORDS: Record<string, string> = {
  galaxy: 'جالاكسي',
  z: 'زد',
  fold: 'فولد',
  ultra: 'الترا',
  a: 'ايه',
  flip: 'فليب',
  s: 'اس',
  tab: 'تاب',
  watch: 'ووتش|واتش',
  buds: 'بادز',
  ring: 'رينج|رينغ',
  pro: 'برو',
  plus: 'بلس',
  edge: 'ادج|ايدج',
  classic: 'كلاسيك',
  book: 'بوك',
};

/** Unifies alef forms and drops diacritics/tatweel, so "ألترا" and "الترا" compare equal. */
function normalizeArabic(text: string): string {
  return text.replace(/[أإآٱ]/g, 'ا').replace(/[ً-ٰٟـ]/g, '');
}

export function normalizeProductName(rawProductData: string | null | undefined): string {
  if (!rawProductData) return '';

  // Split into lines
  const originalLines = rawProductData.split('\n');

  // Filter out marketing/brand lines
  const filteredLines = originalLines.filter((line) => {
    const trimmed = line?.trim();
    if (!trimmed) return false;

    // Condition 1: All-uppercase
    const isAllUpper = /^[A-Z0-9\s]+$/.test(trimmed);

    // Condition 2: Starts with special character (non-alphanumeric, Unicode-aware)
    const startsWithSpecialChar = /^[^\p{L}\p{N}]/u.test(trimmed);

    // Remove if marketing-like
    return !(isAllUpper || startsWithSpecialChar);
  });

  if (filteredLines.length === 0) {
    console.log('======filteredLines.isEmpty========');
    return '';
  }

  // Choose the line to normalize
  let productName: string;

  if (filteredLines.length >= 3) {
    // Case: 3 or more lines → always use the second line
    productName = filteredLines[1].toLowerCase().trim();
  } else if (filteredLines.length === 2) {
    const firstLine = filteredLines[0].toLowerCase().trim();
    const secondLine = filteredLines[1].toLowerCase().trim();

    const firstHasDigit = /\d/.test(firstLine);
    const secondHasDigit = /\d/.test(secondLine);

    if (firstHasDigit && !secondHasDigit) {
      // Case: Only the first line has digits → use the first line
      productName = firstLine;
    } else if (firstHasDigit && secondHasDigit) {
      // Case: Both lines have digits → use the second line
      productName = secondLine;
    } else if (!firstHasDigit && !secondHasDigit) {
      // Case: Neither line has digits → use the longer line
      productName = firstLine.length >= secondLine.length ? firstLine : secondLine;
    } else {
      // Fallback: use the second line
      productName = secondLine;
    }
  } else {
    // Case: Only one line available → use it directly
    productName = filteredLines[0].toLowerCase().trim();
  }

  // SA / AE_AR Arabic model words to English, so PF "جالاكسي إس 26 إلترا" compares with BC "Galaxy S26 Ultra"
  productName = normalizeArabic(productName)
    .split(' ')
    .map((word) => {
      const [, letters = '', rest = ''] = word.match(/^(\p{Script=Arabic}+)(.*)$/u) ?? [];
      const english = Object.keys(ARABIC_MODEL_WORDS).find((key) => ARABIC_MODEL_WORDS[key].split('|').includes(letters));
      return english ? english + rest : word;
    })
    .join(' ');

  let normalizedName = productName
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#34;|&quot;/gi, '"')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&');

  // Remove if "and" exists, truncate at "and"
  const andIdx = normalizedName.indexOf(' and ');
  if (andIdx >= 0) {
    normalizedName = normalizedName.substring(0, andIdx).trim();
  }

  // Remove leading "galaxy"
  if (normalizedName.startsWith('galaxy ')) {
    normalizedName = normalizedName.replace(/^galaxy\s*/, '');
  }

  // Remove memory info like 128GB, 1TB, 16 Go
  normalizedName = normalizedName.replace(/\d+(gb|tb|go)\b/i, '');

  // Remove trailing "..." or "…"
  normalizedName = normalizedName.replace(/(…|\.{3}).*$/, '');

  // Truncate at first special delimiter
  const cutIndex = findFirstSpecialCharIndex(normalizedName, ['(', ',', ':']);
  if (cutIndex > -1) {
    normalizedName = normalizedName.substring(0, cutIndex);
  }

  // Remove whitespace, pipes, and quotes
  normalizedName = normalizedName.replace(/[\s\u00A0|'"]+/g, '').trim();

  console.log('[normalizeProductName] Normalized productName:', normalizedName);

  return normalizedName;
}

/** Two normalized product names match when either contains the other (both must be non-empty). */
export function productNameMatches(expected: string | null | undefined, actual: string | null | undefined): boolean {
  const a = (expected ?? '').replace(/\s+/g, '').toLowerCase();
  const b = (actual ?? '').replace(/\s+/g, '').toLowerCase();
  return Boolean(a) && Boolean(b) && (a.includes(b) || b.includes(a));
}

/**
 * True when the text (product name, suggestion, …) contains every word of the keyword; "galaxy" and the series letter "z" are not required.
 * "Galaxy Z Fold8 Ultra" → fold8 + ultra, "Galaxy Z Flip8" → flip8, "Galaxy S26 Ultra" → s26 + ultra.
 * A word also matches its Arabic spelling (SA/AE_AR): "جالاكسي زد فولد8 ألترا", "جالاكسي إيه 08", suggestion "اس 26".
 * An Arabic keyword ("جالاكسي إس") works the same way: "جالاكسي"/"زد" are not required, "إس" matches "اس" or English "s".
 */
export function matchesKeyword(value: string, keyword: string): boolean {
  const text = normalizeArabic(normalizeText(value));
  const normalizedKeyword = normalizeArabic(normalizeText(keyword));
  const tokens = normalizedKeyword.split(' ').filter((token) => token && !['galaxy', 'z', 'جالاكسي', 'زد'].includes(token));
  if (!tokens.length) return text.includes(normalizedKeyword);
  return tokens.every((token) => {
    // Model tokens ("s", "s26", "fold8", "a08") start a word, and a lone letter is not followed by another letter, so "s"
    // does not match inside "classic". A partial model number matches (SEARCH_07 "S2" → "S26").
    // Plain words stay a contains check: "watch" in "smartwatch", "手表" in "三星手表", "ساعة" in "الساعة", "reloj" in "relojes".
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isModel = /^[a-z]\d*\+?$|^[a-z]+\d+\+?$/.test(token);
    const found = isModel
      ? new RegExp(`(?<![\\p{L}\\d])${escaped}${/^[a-z]$/.test(token) ? '(?!\\p{L})' : ''}`, 'u').test(text)
      : text.includes(token);
    if (found) return true;
    // Arabic keyword word → its English word on an English card: "اس" → "s" in "galaxy s25"
    const english = Object.keys(ARABIC_MODEL_WORDS).find((word) => ARABIC_MODEL_WORDS[word].split('|').includes(token));
    if (english) return new RegExp(`\\b${english}(?![a-z])`).test(text);
    const [, letters, digits, plus] = token.match(/^([a-z]*)(\d*)(\+?)$/) ?? [];
    const arabic = letters !== undefined ? ARABIC_MODEL_WORDS[letters] : undefined;
    if (!arabic || (!letters && !digits)) return false;
    // "fold8" → "فولد8" / "فولد 8", "s26+" → "إس 26+", "s2" → "إس 26"
    return new RegExp(`(?:${arabic})${digits ? `\\s?${digits}` : ''}${plus ? '\\d*\\+' : ''}`).test(text);
  });
}
