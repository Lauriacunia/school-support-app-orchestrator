import { printPdf } from './print-pdf';

function lastIframe(): HTMLIFrameElement {
  const frames = document.querySelectorAll('iframe');
  return frames[frames.length - 1];
}

describe('printPdf', () => {
  afterEach(() => {
    document.querySelectorAll('iframe').forEach((f) => f.remove());
    vi.restoreAllMocks();
  });

  it('loads the PDF in a hidden iframe and prints it once loaded', () => {
    printPdf('/content/weeks/x/a.pdf');
    const iframe = lastIframe();
    expect(iframe.getAttribute('src')).toBe('/content/weeks/x/a.pdf');
    expect(iframe.getAttribute('aria-hidden')).toBe('true');

    const print = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { focus: vi.fn(), print } });
    iframe.dispatchEvent(new Event('load'));
    expect(print).toHaveBeenCalledOnce();
  });

  it('opens the PDF in a new tab when printing fails', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    printPdf('/content/weeks/x/a.pdf');
    const iframe = lastIframe();
    Object.defineProperty(iframe, 'contentWindow', {
      value: {
        focus: vi.fn(),
        print: () => {
          throw new Error('blocked');
        },
      },
    });
    iframe.dispatchEvent(new Event('load'));
    expect(open).toHaveBeenCalledWith('/content/weeks/x/a.pdf', '_blank', 'noopener');
    expect(document.body.contains(iframe)).toBe(false);
  });

  it('removes the frame on afterprint, not on a timer', () => {
    vi.useFakeTimers();
    try {
      printPdf('/content/weeks/x/a.pdf');
      const iframe = lastIframe();
      const frameWindow = new EventTarget() as EventTarget & { focus: () => void; print: () => void };
      frameWindow.focus = vi.fn();
      frameWindow.print = vi.fn();
      Object.defineProperty(iframe, 'contentWindow', { value: frameWindow });
      iframe.dispatchEvent(new Event('load'));

      vi.advanceTimersByTime(10 * 60_000);
      expect(document.body.contains(iframe)).toBe(true);

      frameWindow.dispatchEvent(new Event('afterprint'));
      expect(document.body.contains(iframe)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never stacks frames on repeated clicks', () => {
    printPdf('/content/weeks/x/a.pdf');
    const first = lastIframe();
    printPdf('/content/weeks/x/b.pdf');
    printPdf('/content/weeks/x/c.pdf');
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    expect(document.body.contains(first)).toBe(false);
    expect(lastIframe().getAttribute('src')).toBe('/content/weeks/x/c.pdf');
  });
});
