// Disclaimer appended by render-pdf.ts to the end of every printable PDF.
// The teacher's HTML is never edited: the block is added to the loaded page at render time.

export const PDF_DISCLAIMER = {
  heading: 'Aviso',
  paragraphs: [
    'Este site foi criado sem fins lucrativos, com o único objetivo de ajudar as famílias portuguesas a acompanhar o processo de aprendizagem das suas crianças.',
    'Os conteúdos são gerados com inteligência artificial (IA) a partir do material educativo e podem conter erros. Em caso de dúvida, consulte a bibliografia oficial.',
  ],
} as const;

/**
 * Data attribute that marks the injected element, so tests and the render can find it. The block
 * is always injected: nothing in the teacher's HTML (such as an element with a given id) can
 * make the render skip it.
 */
export const PDF_DISCLAIMER_ATTR = 'data-pdf-disclaimer';

/**
 * Runs inside the page (via page.evaluate, which works with page JavaScript disabled) and
 * appends the disclaimer as the last child of <body> and returns whether the block is in the
 * page and rendered afterwards. Styles are set through the CSSOM: black text only, thin black top rule,
 * no background, kept together on one page.
 */
export function appendDisclaimer({
  disclaimer,
  attr,
}: {
  disclaimer: { heading: string; paragraphs: readonly string[] };
  attr: string;
}): boolean {
  // Declared inside: page.evaluate serializes this function, so it cannot use module scope.
  const VISIBLE: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    transform: 'none',
    filter: 'none',
    clip: 'auto',
    'clip-path': 'none',
    overflow: 'visible',
    width: 'auto',
    height: 'auto',
    'min-height': '0',
    'max-height': 'none',
    float: 'none',
    'text-indent': '0',
    'letter-spacing': 'normal',
    'text-transform': 'none',
    'text-shadow': 'none',
    'mix-blend-mode': 'normal',
    'font-size': '10.5pt',
    color: '#000',
  };
  const box = document.createElement('aside');
  box.setAttribute(attr, '');
  const s = (el: HTMLElement, css: Record<string, string>) => {
    // Inline !important beats any author rule in the teacher's CSS, important or not.
    for (const [k, v] of Object.entries({ ...VISIBLE, ...css }))
      el.style.setProperty(k, v, 'important');
  };
  s(box, {
    'break-inside': 'avoid',
    'break-before': 'avoid',
    'page-break-inside': 'avoid',
    margin: '8mm 0 0',
    padding: '2mm 0 0',
    'border-top': '1px solid #000',
    color: '#000',
    background: 'none',
    'font-family': 'Arial, Helvetica, sans-serif',
    'font-size': '10.5pt',
    'font-weight': 'normal',
    'line-height': '1.35',
    'text-align': 'left',
  });
  const h = document.createElement('p');
  h.textContent = disclaimer.heading;
  s(h, { margin: '0 0 1mm', 'font-weight': 'bold', 'font-size': '10.5pt', color: '#000' });
  box.append(h);
  for (const text of disclaimer.paragraphs) {
    const p = document.createElement('p');
    p.textContent = text;
    s(p, { margin: '0 0 1mm', 'font-size': '10.5pt', color: '#000' });
    box.append(p);
  }
  document.body.append(box);
  // In the DOM and actually laid out (a frameset body, for example, would never print it).
  return box.isConnected && box.getClientRects().length > 0;
}

/**
 * Runs inside the page, under print media, and returns a description of what keeps the block from
 * being readable, or null when it is visible: computed display, visibility, opacity, size and
 * font size of the block and its text elements, plus display and opacity of every ancestor.
 */
export function checkDisclaimerVisible(attr: string): string | null {
  const box = document.querySelector<HTMLElement>(`[${attr}]`);
  if (!box || !box.isConnected) return 'the block is not in the page';
  for (let el: HTMLElement | null = box.parentElement; el; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return `an ancestor (${el.tagName.toLowerCase()}) has display:none`;
    if (parseFloat(cs.opacity) <= 0)
      return `an ancestor (${el.tagName.toLowerCase()}) has opacity:0`;
  }
  for (const el of [box, ...Array.from(box.querySelectorAll<HTMLElement>('*'))]) {
    const cs = getComputedStyle(el);
    const name = el.tagName.toLowerCase();
    if (cs.display === 'none') return `${name} has display:none`;
    if (cs.visibility !== 'visible') return `${name} is not visible (visibility:${cs.visibility})`;
    if (!(parseFloat(cs.opacity) > 0)) return `${name} has opacity:0`;
    if (!(parseFloat(cs.fontSize) > 0)) return `${name} has a font size of 0`;
    const r = el.getBoundingClientRect();
    if (el.getClientRects().length === 0 || r.width <= 0 || r.height <= 0)
      return `${name} has no size`;
  }
  return null;
}
