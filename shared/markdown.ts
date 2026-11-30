/**
 * Minimal, safe markdown renderer for admin-managed pages.
 * Supports ## / ### headings, paragraphs, "- " lists, **bold**, *italic* and [links](/path or https://…).
 * All text is HTML-escaped first, so admin content cannot inject markup or scripts.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

export function safeHref(href: string): string | null {
  const h = href.trim();
  if (/^\/(?!\/)[\w\-./?=&#%]*$/.test(h)) return h;
  try {
    const u = new URL(h);
    if (u.protocol === 'https:' || u.protocol === 'mailto:' || u.protocol === 'tel:') return u.href;
  } catch {
    /* invalid */
  }
  return null;
}

function inline(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/\[([^\]]{1,200})\]\(([^)\s]{1,500})\)/g, (_m, label: string, href: string) => {
    const unescaped = href.replace(/&amp;/g, '&');
    const safe = safeHref(unescaped);
    if (!safe) return label;
    const external = safe.startsWith('http');
    return `<a href="${escapeHtml(safe)}"${external ? ' rel="noopener noreferrer" target="_blank"' : ''}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  return out;
}

/** Heading anchor, e.g. "Frequently asked questions" → "frequently-asked-questions". */
export function anchor(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

export function renderMarkdown(source: string): string {
  const blocks = source.replace(/\r\n/g, '\n').split(/\n{2,}/);
  const html: string[] = [];
  for (const raw of blocks) {
    const block = raw.trim();
    if (!block) continue;
    if (block.startsWith('### ')) html.push(`<h3 id="${anchor(block.slice(4))}">${inline(block.slice(4))}</h3>`);
    else if (block.startsWith('## ')) html.push(`<h2 id="${anchor(block.slice(3))}">${inline(block.slice(3))}</h2>`);
    else if (block.split('\n').every((l) => l.trim().startsWith('- '))) {
      html.push(`<ul>${block.split('\n').map((l) => `<li>${inline(l.trim().slice(2))}</li>`).join('')}</ul>`);
    } else html.push(`<p>${block.split('\n').map(inline).join('<br>')}</p>`);
  }
  return html.join('\n');
}
