/** Abbreviations whose trailing period is correct in Philippine names. */
const DOTTED = new Map([
  ['JR', 'Jr.'],
  ['SR', 'Sr.'],
  ['MA', 'Ma.'],
]);
const NUMERALS = new Set(['II', 'III', 'IV']);

const capitalise = (word: string) =>
  word
    .toLocaleLowerCase('en-PH')
    .replace(/(^|[-'’])(\p{L})/gu, (_m, lead: string, letter: string) => lead + letter.toLocaleUpperCase('en-PH'));

function sanitizeToken(token: string): string {
  // Two or more initials written together ("J.P.") stay together.
  if (/^(\p{L}\.){2,}$/u.test(token)) return token.toLocaleUpperCase('en-PH');

  return token
    .split('.')
    .filter(Boolean)
    .map((part) => {
      const upper = part.toLocaleUpperCase('en-PH');
      if (NUMERALS.has(upper)) return upper;
      const dotted = DOTTED.get(upper);
      // "Ma" without a period is a surname, not the abbreviation of Maria.
      if (dotted) return upper === 'MA' && !token.includes('.') ? 'Ma' : dotted;
      if (/^\p{L}$/u.test(part)) return `${upper}.`;
      return capitalise(part);
    })
    .join(' ');
}

/**
 * Repairs the formatting quirks Czeth exports: stray or doubled periods,
 * period-only placeholders, missing spaces after periods and ALL CAPS.
 * Periods on initials and on Jr./Sr./Ma. are kept.
 */
export function sanitizeName(...parts: string[]): string {
  return parts
    .join(' ')
    .normalize('NFC')
    .replace(/[,;]+/g, ' ')
    .replace(/\.{2,}/g, '.')
    .split(/\s+/)
    .filter((token) => /\p{L}/u.test(token))
    .map(sanitizeToken)
    .join(' ');
}

export function initials(fullName: string): string {
  const words = fullName.split(' ').filter(Boolean);
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? (words.at(-1)?.[0] ?? '') : '')).toUpperCase();
}

/** Masks every digit except the last `visible`. */
export function maskId(value: string, visible = 2): string {
  let remaining = value.replace(/\D/g, '').length;
  return value.replace(/\d/g, (digit) => (remaining-- > visible ? '•' : digit));
}
