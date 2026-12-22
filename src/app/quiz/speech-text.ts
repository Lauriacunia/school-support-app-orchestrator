import type { PlayQuestion } from './quiz-engine';

const NUMERATORS: Record<number, string> = {
  1: 'um', 2: 'dois', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove', 10: 'dez',
};
// [singular, plural] for denominators 2..10.
const DENOMINATORS: Record<number, [string, string]> = {
  2: ['meio', 'meios'],
  3: ['terço', 'terços'],
  4: ['quarto', 'quartos'],
  5: ['quinto', 'quintos'],
  6: ['sexto', 'sextos'],
  7: ['sétimo', 'sétimos'],
  8: ['oitavo', 'oitavos'],
  9: ['nono', 'nonos'],
  10: ['décimo', 'décimos'],
};

function fractionToWords(numerator: number, denominator: number): string {
  const num = NUMERATORS[numerator];
  const den = DENOMINATORS[denominator];
  if (!num || !den) return `${numerator} sobre ${denominator}`;
  return `${num} ${numerator === 1 ? den[0] : den[1]}`;
}

/**
 * Rewrites text so the Portuguese voice reads it well (blanks, maths, fractions).
 * Only for speech: the on-screen text is never changed.
 */
export function toSpeech(text: string): string {
  return text
    .replace(/[«»]/g, '')
    .replace(/_+/g, ' espaço ')
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_m, n: string, d: string) => ` ${fractionToWords(Number(n), Number(d))} `)
    .replace(/(\d)\s*[×]\s*(?=\d)/g, '$1 vezes ')
    .replace(/(\d)\s*[÷]\s*(?=\d)/g, '$1 a dividir por ')
    .replace(/(\d)\s+:\s+(?=\d)/g, '$1 a dividir por ')
    .replace(/(\d)\s*\u2212\s*(?=\d)/g, '$1 menos ')
    .replace(/(\d)\s+-\s+(?=\d)/g, '$1 menos ')
    .replace(/\+/g, ' mais ')
    .replace(/=/g, ' igual a ')
    .replace(/(\d)\s*cm(?:²|2)(?![\p{L}\d])/gu, '$1 centímetros quadrados')
    .replace(/(\d)\s*cm(?![\p{L}\d])/gu, '$1 centímetros')
    // Parentheses holding only an accent mark, e.g. "O til ( ~ )": the mark itself is not read.
    .replace(/\(\s*[~´`^¨ˆ˜'’"]+\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/([([])\s+/g, '$1')
    .replace(/\s+([)\].,;:!?])/g, '$1')
    .trim();
}

/** What the read-aloud button says: the prompt, then the options. */
export function speechText(question: PlayQuestion): string {
  const prompt = toSpeech(question.prompt);
  const lead = /[.?!:]$/.test(prompt) ? prompt : `${prompt}.`;
  const options = question.options.map((o) => toSpeech(o.label).replace(/[.?!]+$/, '') + '.');
  return [lead, ...options].join(' ');
}
