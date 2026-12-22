import type { PlayQuestion } from './quiz-engine';
import { speechText, toSpeech } from './speech-text';

describe('toSpeech', () => {
  it('reads blanks as "espaço", in sentences and inside words', () => {
    expect(toSpeech('Vou ___ escola.')).toBe('Vou espaço escola.');
    expect(toSpeech('ta_bém')).toBe('ta espaço bém');
  });

  it('skips the guillemets', () => {
    expect(toSpeech('A palavra «casa» é grave.')).toBe('A palavra casa é grave.');
  });

  it('reads the maths symbols', () => {
    expect(toSpeech('7 × 8')).toBe('7 vezes 8');
    expect(toSpeech('42 : 6')).toBe('42 a dividir por 6');
    expect(toSpeech('503 − 247')).toBe('503 menos 247');
    expect(toSpeech('503 - 247')).toBe('503 menos 247');
    expect(toSpeech('3 + 4 = 7')).toBe('3 mais 4 igual a 7');
  });

  it('does not touch hyphens in words or times', () => {
    expect(toSpeech('guarda-chuva')).toBe('guarda-chuva');
    expect(toSpeech('às 10:30')).toBe('às 10:30');
  });

  it('reads centimetres only after a number', () => {
    expect(toSpeech('6 cm de lado')).toBe('6 centímetros de lado');
    expect(toSpeech('6cm')).toBe('6 centímetros');
    expect(toSpeech('9 cm²')).toBe('9 centímetros quadrados');
    expect(toSpeech('o cmd')).toBe('o cmd');
  });

  it('reads fractions in words', () => {
    expect(toSpeech('1/2')).toBe('um meio');
    expect(toSpeech('1/4')).toBe('um quarto');
    expect(toSpeech('3/8')).toBe('três oitavos');
    expect(toSpeech('Metade é 1/2 e 2/3 é maior')).toBe('Metade é um meio e dois terços é maior');
  });

  it('falls back to "N sobre D" outside the known range', () => {
    expect(toSpeech('1/12')).toBe('1 sobre 12');
    expect(toSpeech('15/4')).toBe('15 sobre 4');
  });
});

describe('toSpeech cleanup', () => {
  it('drops parentheses that only hold an accent mark', () => {
    expect(toSpeech('O til ( ~ ) assinala a nasalidade.')).toBe('O til assinala a nasalidade.');
    expect(toSpeech('O acento agudo (´) e o grave (`)')).toBe('O acento agudo e o grave');
  });

  it('keeps other parentheses, without stray spaces', () => {
    expect(toSpeech('Metade (1/2) do bolo')).toBe('Metade (um meio) do bolo');
    expect(toSpeech('Vou ___ .')).toBe('Vou espaço.');
    expect(toSpeech('Estão ___ ?')).toBe('Estão espaço?');
  });
});

describe('speechText', () => {
  const question: PlayQuestion = {
    type: 'multiple-choice',
    prompt: 'Completa: ta_bém',
    options: [
      { label: 'm', correct: true },
      { label: '6 cm', correct: false },
    ],
    correctIndex: 0,
  };

  it('reads the prompt with the blank, then each option', () => {
    expect(speechText(question)).toBe('Completa: ta espaço bém. m. 6 centímetros.');
  });

  it('ends the prompt with a full stop when it has no punctuation', () => {
    const q: PlayQuestion = {
      type: 'true-false',
      prompt: 'O cubo tem 6 faces',
      options: [
        { label: 'Verdadeiro', correct: true },
        { label: 'Falso', correct: false },
      ],
      correctIndex: 0,
    };
    expect(speechText(q)).toBe('O cubo tem 6 faces. Verdadeiro. Falso.');
  });
});
