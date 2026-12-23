import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { normalizeForMatch, normalizePathForMatch, validateContent, validateQuiz, validateStudyCards } from './validate-content.ts';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '__fixtures__/content');
const WEEK = '2026-09-21-portugues';

let tmp: string;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'validate-content-'));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const mc = { type: 'multiple-choice', prompt: 'P?', options: ['a', 'b'], answer: 1 };
const tf = { type: 'true-false', prompt: 'P?', answer: false, explanation: 'Porque sim.' };

interface Setup {
  quiz?: unknown | null;
  files?: string[];
  week?: Record<string, unknown>;
}

/** Writes a one-week content dir. `quiz: null` omits the quiz file. */
function makeContent({ quiz = { title: 'T', questions: [mc, tf] }, files = ['homework-solutions.html', 'extra-exercises.html'], week = {} }: Setup = {}): string {
  const dir = join(tmp, 'content');
  const weekDir = join(dir, 'weeks', WEEK);
  mkdirSync(weekDir, { recursive: true });
  writeFileSync(join(dir, 'subjects.json'), JSON.stringify([{ id: 'portugues', label: 'Português', color: 'pink' }]));
  writeFileSync(
    join(weekDir, 'week.json'),
    JSON.stringify({
      id: WEEK,
      subject: 'portugues',
      startDate: '2026-09-21',
      endDate: '2026-09-25',
      summary: ['Um ponto.'],
      homeworkSolutions: { file: 'homework-solutions.pdf', label: 'a.pdf' },
      extraExercises: { file: 'extra-exercises.pdf', label: 'b.pdf' },
      activities: [{ id: 'jogo', title: 'Jogo', file: 'quiz-jogo.json' }],
      ...week,
    }),
  );
  if (quiz !== null) writeFileSync(join(weekDir, 'quiz-jogo.json'), JSON.stringify(quiz));
  for (const f of files) writeFileSync(join(weekDir, f), 'x');
  return dir;
}

describe('validateQuiz', () => {
  const q = (question: unknown, title: unknown = 'T') => validateQuiz({ title, questions: [question] }, 'quiz.json');

  it('accepts valid questions', () => {
    expect(validateQuiz({ title: 'T', questions: [mc, tf] }, 'quiz.json')).toEqual([]);
  });
  it.each([
    ['non-object quiz', () => validateQuiz([], 'q'), 'must be an object'],
    ['missing title', () => q(mc, ''), '"title"'],
    ['empty questions', () => validateQuiz({ title: 'T', questions: [] }, 'q'), '"questions"'],
    ['unknown type', () => q({ ...tf, type: 'open' }), 'unknown "type"'],
    ['empty prompt', () => q({ ...tf, prompt: ' ' }), '"prompt"'],
    ['bad explanation', () => q({ ...tf, explanation: 3 }), '"explanation"'],
    ['one option', () => q({ ...mc, options: ['a'], answer: 0 }), '"options"'],
    ['five options', () => q({ ...mc, options: ['a', 'b', 'c', 'd', 'e'] }), '"options"'],
    ['answer out of range', () => q({ ...mc, answer: 2 }), '"answer"'],
    ['negative answer', () => q({ ...mc, answer: -1 }), '"answer"'],
    ['fractional answer', () => q({ ...mc, answer: 0.5 }), '"answer"'],
    ['true-false answer not boolean', () => q({ ...tf, answer: 'sim' }), '"answer" must be a boolean'],
  ])('rejects %s', (_name, run, text) => {
    const errors = run();
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join('\n')).toContain(text);
  });

  it('names the file and the question', () => {
    expect(q({ ...tf, answer: 1 })[0]).toContain('quiz.json (questions[0])');
  });
});

const card = {
  topic: 'Acentos',
  icon: '✏️',
  explanation: ['Uma frase.'],
  examples: ['café', 'avô'],
  parents: { commonMistakes: ['Erro.'], howToCheck: 'Verificar.', askTheChild: 'Porquê?' },
};

describe('validateStudyCards', () => {
  const cards = (c: unknown) => validateStudyCards({ cards: [c] }, 'study-cards.json');
  const without = (key: string) => Object.fromEntries(Object.entries(card).filter(([k]) => k !== key));

  it('accepts a full card, and a card with only the required fields', () => {
    expect(cards(card)).toEqual([]);
    expect(cards(without('parents'))).toEqual([]);
    expect(cards(without('icon'))).toEqual([]);
    // Variation selector, ZWJ sequence, skin tone and flag each count as one emoji.
    for (const icon of ['📖', '✏️', '👨‍👩‍👧', '👍🏽', '🇵🇹']) expect(cards({ ...card, icon })).toEqual([]);
    expect(cards({ ...card, parents: { howToCheck: 'Só isto.' } })).toEqual([]);
  });

  it.each([
    ['non-object file', () => validateStudyCards([], 'f'), 'must be an object'],
    ['unknown top-level key', () => validateStudyCards({ cards: [card], extra: 1 }, 'f'), 'unknown key "extra"'],
    ['no cards', () => validateStudyCards({ cards: [] }, 'f'), '"cards" must be a non-empty array'],
    ['non-object card', () => cards('x'), 'must be an object'],
    ['unknown card key', () => cards({ ...card, color: 'red' }), 'unknown key "color"'],
    ['missing topic', () => cards(without('topic')), '"topic" must be a non-empty string'],
    ['empty topic', () => cards({ ...card, topic: ' ' }), '"topic" must be a non-empty string'],
    ['long topic', () => cards({ ...card, topic: 'x'.repeat(41) }), 'at most 40 characters'],
    ['empty icon', () => cards({ ...card, icon: '' }), '"icon" must be a single emoji'],
    ['two emoji', () => cards({ ...card, icon: '✏️📖' }), '"icon" must be a single emoji'],
    ['text icon', () => cards({ ...card, icon: 'ab' }), '"icon" must be a single emoji'],
    ['one letter icon', () => cards({ ...card, icon: 'a' }), '"icon" must be a single emoji'],
    ['non-string icon', () => cards({ ...card, icon: 5 }), '"icon" must be a single emoji'],
    ['no explanation', () => cards({ ...card, explanation: [] }), '"explanation" must be an array with 1 to 3'],
    ['four explanations', () => cards({ ...card, explanation: ['a', 'b', 'c', 'd'] }), '"explanation"'],
    ['blank explanation', () => cards({ ...card, explanation: [' '] }), 'every item of "explanation"'],
    ['one example', () => cards({ ...card, examples: ['a'] }), '"examples" must be an array with 2 to 5'],
    ['six examples', () => cards({ ...card, examples: ['a', 'b', 'c', 'd', 'e', 'f'] }), '"examples"'],
    ['non-string example', () => cards({ ...card, examples: ['a', 2] }), 'every item of "examples"'],
    ['parents not an object', () => cards({ ...card, parents: 'x' }), '(parents): must be an object'],
    ['unknown parents key', () => cards({ ...card, parents: { tip: 'x' } }), '(parents): unknown key "tip"'],
    ['empty commonMistakes', () => cards({ ...card, parents: { commonMistakes: [] } }), '"commonMistakes" must be an array with 1 to 3'],
    ['four commonMistakes', () => cards({ ...card, parents: { commonMistakes: ['a', 'b', 'c', 'd'] } }), '"commonMistakes"'],
    ['howToCheck not a string', () => cards({ ...card, parents: { howToCheck: ['x'] } }), '"howToCheck"'],
    ['askTheChild not a string', () => cards({ ...card, parents: { askTheChild: 3 } }), '"askTheChild"'],
  ])('rejects %s', (_name, run, text) => {
    const errors = run();
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join('\n')).toContain(text);
  });

  it('names the file and the card index', () => {
    const errors = validateStudyCards({ cards: [card, { ...card, topic: '' }] }, 'study-cards.json');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('study-cards.json (cards[1])');
  });
});

describe('validateContent', () => {
  it('passes for valid content', () => {
    const report = validateContent({ contentDir: makeContent() });
    expect(report.errors).toEqual([]);
  });

  it('passes for a week without homeworkSolutions, but still checks it when present', () => {
    const dir = makeContent({ week: { homeworkSolutions: undefined }, files: ['extra-exercises.html'] });
    expect(validateContent({ contentDir: dir }).errors).toEqual([]);
    const missing = makeContent({ files: ['extra-exercises.html'] });
    expect(validateContent({ contentDir: missing }).errors.join('\n')).toContain('homeworkSolutions');
  });

  it('passes for the fixtures', () => {
    expect(validateContent({ contentDir: FIXTURES }).errors).toEqual([]);
  });

  it('errors when a subject image is missing or escapes content/', () => {
    for (const image of ['subjects/nope.webp', '../x.png']) {
      const dir = makeContent();
      writeFileSync(
        join(dir, 'subjects.json'),
        JSON.stringify([{ id: 'portugues', label: 'Português', color: 'pink', image }]),
      );
      const report = validateContent({ contentDir: dir });
      expect(report.errors.join('\n')).toContain((image.startsWith('..') ? 'inside content/' : 'not found'));
    }
  });

  it('validates study-cards.json when present and names the card', () => {
    const dir = makeContent();
    expect(validateContent({ contentDir: dir }).errors).toEqual([]);
    const path = join(dir, 'weeks', WEEK, 'study-cards.json');
    writeFileSync(path, JSON.stringify({ cards: [card, { ...card, examples: ['só um'] }] }));
    const errors = validateContent({ contentDir: dir }).errors.join('\n');
    expect(errors).toContain('study-cards.json (cards[1])');
    writeFileSync(path, '{ nope');
    expect(validateContent({ contentDir: dir }).errors.join('\n')).toContain('cannot read JSON');
    writeFileSync(path, JSON.stringify({ cards: [card] }));
    expect(validateContent({ contentDir: dir }).errors).toEqual([]);
  });

  it('errors when the quiz file is missing', () => {
    const report = validateContent({ contentDir: makeContent({ quiz: null }) });
    expect(report.errors.join('\n')).toContain('quiz-jogo.json" not found');
  });

  it('errors on an invalid quiz and on broken JSON', () => {
    const bad = validateContent({ contentDir: makeContent({ quiz: { title: 'T', questions: [{ ...tf, answer: 'x' }] } }) });
    expect(bad.errors.join('\n')).toContain('quiz-jogo.json (questions[0])');
    const dir = makeContent();
    writeFileSync(join(dir, 'weeks', WEEK, 'quiz-jogo.json'), '{ nope');
    expect(validateContent({ contentDir: dir }).errors.join('\n')).toContain('cannot read JSON');
  });

  it('reports week.json problems and keeps going', () => {
    const report = validateContent({ contentDir: makeContent({ week: { subject: 'nada' } }) });
    expect(report.errors.join('\n')).toContain('unknown subject "nada"');
  });

  it('errors when neither the pdf nor the html exists', () => {
    const report = validateContent({ contentDir: makeContent({ files: ['extra-exercises.html'] }) });
    expect(report.errors.join('\n')).toContain('neither "homework-solutions.pdf" nor its source "homework-solutions.html"');
  });

  it('warns when a pdf has no html source, and is fine with only html', () => {
    const report = validateContent({ contentDir: makeContent({ files: ['homework-solutions.pdf', 'extra-exercises.html'] }) });
    expect(report.errors).toEqual([]);
    expect(report.warnings.join('\n')).toContain('source "homework-solutions.html" is missing');
    expect(report.infos.join('\n')).toContain('"extra-exercises.pdf" not rendered yet');
  });

  describe('denylist', () => {
    const denylist = () => join(tmp, 'content-denylist.txt');

    it('skips with an info message when the file is missing', () => {
      const report = validateContent({ contentDir: makeContent(), denylistPath: denylist() });
      expect(report.errors).toEqual([]);
      expect(report.infos.join('\n')).toContain('skipping');
    });

    it('fails on a case-insensitive hit without printing the term', () => {
      const dir = makeContent();
      writeFileSync(join(dir, 'weeks', WEEK, 'homework-solutions.html'), '<p>ok</p>\n<p>Escola Secreta do Sul</p>');
      writeFileSync(denylist(), '# comment\n\nescola SECRETA\n');
      const report = validateContent({ contentDir: dir, denylistPath: denylist() });
      expect(report.errors).toHaveLength(1);
      expect(report.errors[0]).toContain('homework-solutions.html:2');
      expect(report.errors[0].toLowerCase()).not.toContain('secreta');
    });

    const hit = (body: string, term = 'Maria Silva') => {
      const dir = makeContent();
      writeFileSync(join(dir, 'weeks', WEEK, 'homework-solutions.html'), body);
      writeFileSync(denylist(), `${term}\n`);
      return validateContent({ contentDir: dir, denylistPath: denylist(), denylistExplicit: true }).errors;
    };

    it.each([
      ['NFD text vs NFC term', '<p>Jo\u0061\u0303o</p>', 'João'],
      ['NFC text vs NFD term', '<p>João</p>', 'Jo\u0061\u0303o'],
      ['named entities', '<p>Jo&atilde;o Concei&ccedil;&atilde;o</p>', 'João Conceição'],
      ['numeric entities', '<p>Jo&#227;o &#x43;onceição</p>', 'João Conceição'],
      ['NBSP', '<p>Maria\u00a0Silva</p>', 'Maria Silva'],
      ['&nbsp;', '<p>Maria&nbsp;&nbsp;Silva</p>', 'Maria Silva'],
    ])('matches %s', (_n, body, term) => {
      const errors = hit(body, term);
      expect(errors).toHaveLength(1);
      expect(errors[0]).not.toContain(term);
    });

    it.each([
      ['inline tag inside a word', '<p>Ma<b>ria</b> Silva</p>', 'Maria Silva'],
      ['inline tags between words', '<p>Maria<i> </i>Silva</p>', 'Maria Silva'],
      ['block tags between words', '<p>Maria</p><p>Silva</p>', 'Maria Silva'],
      ['tag between words without space', '<p>Nome<br>Apelido</p>', 'Nome Apelido'],
      ['tag with attributes spanning lines', '<span\n class="x">Ma</span><b>ria</b>', 'Maria'],
      ['zero-width space', '<p>Ma\u200bria</p>', 'Maria'],
      ['zero-width joiner and word joiner', '<p>Ma\u200dri\u2060a</p>', 'Maria'],
      ['BOM inside', '<p>Ma\ufeffria</p>', 'Maria'],
      ['soft hyphen', '<p>Ma\u00adria</p>', 'Maria'],
      ['&shy; entity', '<p>Ma&shy;ria</p>', 'Maria'],
    ])('matches %s', (_n, body, term) => {
      expect(hit(body, term)).toHaveLength(1);
    });

    it('matches tags removed in svg files too', () => {
      const dir = makeContent();
      writeFileSync(join(dir, 'weeks', WEEK, 'fig.svg'), '<svg><text>Ma<tspan>ria</tspan></text></svg>');
      writeFileSync(denylist(), 'Maria\n');
      const errors = validateContent({ contentDir: dir, denylistPath: denylist(), denylistExplicit: true }).errors;
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('fig.svg');
    });

    it('does not strip tags in non-markup files', () => {
      const dir = makeContent();
      writeFileSync(join(dir, 'weeks', WEEK, 'notes.txt'), 'Ma<b>ria');
      writeFileSync(denylist(), 'Maria\n');
      expect(validateContent({ contentDir: dir, denylistPath: denylist(), denylistExplicit: true }).errors).toEqual([]);
    });

    it('matches decoded json string values and names the file without the term', () => {
      const dir = makeContent();
      writeFileSync(join(dir, 'weeks', WEEK, 'quiz-jogo.json'), '{"title":"T","questions":[{"type":"true-false","prompt":"Jo\\u00e3o \\u0043onceição","answer":true}]}');
      writeFileSync(denylist(), 'João Conceição\n');
      const errors = validateContent({ contentDir: dir, denylistPath: denylist(), denylistExplicit: true }).errors;
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('quiz-jogo.json');
      expect(errors[0].toLowerCase()).not.toContain('conceição');
      expect(errors[0]).not.toMatch(/json:\d/);
    });

    it('matches a name split over two json array items', () => {
      const dir = makeContent({ quiz: { title: 'T', questions: [{ ...mc, options: ['Maria', 'Silva'] }] } });
      writeFileSync(denylist(), 'Maria Silva\n');
      expect(validateContent({ contentDir: dir, denylistPath: denylist(), denylistExplicit: true }).errors).toHaveLength(1);
    });

    it.each([
      ['nome-apelido.png', 'Nome Apelido'],
      ['nome_apelido.png', 'Nome Apelido'],
      ['Nome.Apelido.png', 'nome apelido'],
      ['NOME-apelido.png', 'Nome-Apelido'],
      ['Jo\u0061\u0303o-silva.png', 'João Silva'],
    ])('matches the file path %s', (name, term) => {
      const dir = makeContent();
      writeFileSync(join(dir, 'weeks', WEEK, name), 'x');
      writeFileSync(denylist(), `${term}\n`);
      const errors = validateContent({ contentDir: dir, denylistPath: denylist(), denylistExplicit: true }).errors;
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('file path');
      expect(errors[0]).not.toContain(term);
    });

    it('normalizes invisible characters and paths', () => {
      expect(normalizeForMatch('A\u200b\u00adB\ufeff')).toBe('ab');
      expect(normalizePathForMatch('/weeks/Nome-Apelido_x.png')).toBe('weeks nome apelido x png');
    });

    it('catches a name split across two lines and reports the first line', () => {
      const errors = hit('<p>ok</p>\n<p>Maria\n   Silva</p>');
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('homework-solutions.html:2');
    });

    it('normalizes consistently', () => {
      expect(normalizeForMatch('A&nbsp;\n B')).toBe('a b');
    });

    it('errors when an explicitly given denylist is missing and shows the path', () => {
      const report = validateContent({ contentDir: makeContent(), denylistPath: denylist(), denylistExplicit: true });
      expect(report.errors.join('\n')).toContain(denylist());
      const implicit = validateContent({ contentDir: makeContent(), denylistPath: denylist() });
      expect(implicit.infos.join('\n')).toContain(denylist());
    });

    it('treats a pdf without html source as an error only when a denylist is active', () => {
      const files = ['homework-solutions.pdf', 'extra-exercises.html'];
      writeFileSync(denylist(), 'nothing\n');
      const active = validateContent({ contentDir: makeContent({ files }), denylistPath: denylist() });
      expect(active.errors.join('\n')).toContain('cannot be checked against the privacy denylist');
      const none = validateContent({ contentDir: makeContent({ files }), denylistPath: join(tmp, 'absent.txt') });
      expect(none.errors).toEqual([]);
      expect(none.warnings).toHaveLength(1);
    });

    it('passes when nothing matches', () => {
      writeFileSync(denylist(), 'something else\n');
      const report = validateContent({ contentDir: makeContent(), denylistPath: denylist() });
      expect(report.errors).toEqual([]);
      expect(report.infos.join('\n')).toContain('1 entry checked');
    });
  });
});

describe('command line', () => {
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', join(dirname(fileURLToPath(import.meta.url)), 'validate-content.ts'), ...args], {
      encoding: 'utf8',
    });

  it.each([['--content'], ['--denylist']])('rejects %s without a value', (flag) => {
    for (const args of [[flag], [flag, '--denylist']]) {
      const r = run(...args);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`${flag} needs a value`);
    }
  });

  it('fails when an explicit denylist does not exist', () => {
    const r = run('--content', FIXTURES, '--denylist', join(tmp, 'nope.txt'));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(join(tmp, 'nope.txt'));
  });
});
