import qrcode from 'qrcode-generator';

/**
 * Encodes `text` as a QR code and returns a compact, crisp SVG (one path, quiet zone included).
 * Error correction "M" survives small screen glare; generated on the server, so no QR code library
 * is sent to the browser.
 */
export function qrSvg(text: string, opts: { title?: string; dark?: string; light?: string } = {}): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 2;
  const size = n + quiet * 2;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      // Merge horizontal runs into one rectangle to keep the path short.
      let run = 1;
      while (c + run < n && qr.isDark(r, c + run)) run++;
      d += `M${c + quiet} ${r + quiet}h${run}v1h-${run}z`;
      c += run - 1;
    }
  }
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] as string);
  const title = opts.title ? `<title>${esc(opts.title)}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img"${opts.title ? ' aria-label="' + esc(opts.title) + '"' : ''}>${title}<rect width="${size}" height="${size}" fill="${opts.light ?? '#fff'}"/><path d="${d}" fill="${opts.dark ?? '#12151f'}"/></svg>`;
}
