// At most one hidden print frame per document; a new print replaces the previous one.
const activeFrames = new WeakMap<Document, HTMLIFrameElement>();

/**
 * Prints a PDF by loading it into a hidden iframe and calling print().
 * The frame is removed on its `afterprint` event or when the next print starts,
 * never on a timer (that could close a print preview still open).
 * Falls back to opening the PDF in a new tab when the browser blocks it.
 */
export function printPdf(url: string, doc: Document = document): void {
  const win = doc.defaultView;
  activeFrames.get(doc)?.remove();

  const iframe = doc.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden;';
  activeFrames.set(doc, iframe);

  const cleanup = () => {
    iframe.remove();
    if (activeFrames.get(doc) === iframe) activeFrames.delete(doc);
  };

  iframe.addEventListener('load', () => {
    try {
      const frameWindow = iframe.contentWindow;
      if (!frameWindow) throw new Error('No iframe window');
      frameWindow.addEventListener?.('afterprint', cleanup, { once: true });
      frameWindow.focus();
      frameWindow.print();
    } catch {
      cleanup();
      win?.open(url, '_blank', 'noopener');
    }
  });

  iframe.src = url;
  doc.body.appendChild(iframe);
}
