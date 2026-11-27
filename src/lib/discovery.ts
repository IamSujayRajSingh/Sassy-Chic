import type { PublicProduct } from '@shared/types';
import { catalogue } from './catalogue/source';

/** Iterates the whole published catalogue in pages (sitemap and Merchant Center feed). */
export async function allPublishedProducts(maxPages = 50): Promise<PublicProduct[]> {
  const out: PublicProduct[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i++) {
    const page = await catalogue().discover(cursor);
    out.push(...page.products);
    if (!page.next) break;
    cursor = page.next;
  }
  return out;
}

export function xmlEscape(value: string): string {
  return value.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] as string);
}
