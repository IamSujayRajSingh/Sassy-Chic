import { atom } from 'nanostores';
import { persistentAtom } from './persist';

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
  action?: { label: string; href: string };
}

export const $toasts = atom<Toast[]>([]);
let toastId = 0;

export function toast(message: string, tone: Toast['tone'] = 'info', action?: Toast['action']): void {
  const id = ++toastId;
  $toasts.set([...$toasts.get(), { id, message, tone, ...(action ? { action } : {}) }].slice(-3));
  setTimeout(() => $toasts.set($toasts.get().filter((t) => t.id !== id)), 4200);
}

export const $miniCartOpen = atom(false);

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 8 && v.every((x) => typeof x === 'string');
export const $recentSearches = persistentAtom<string[]>('sc_recent_searches_v1', [], isStrings);
export function rememberSearch(q: string): void {
  const term = q.trim().slice(0, 60);
  if (!term) return;
  $recentSearches.set([term, ...$recentSearches.get().filter((s) => s.toLowerCase() !== term.toLowerCase())].slice(0, 6));
}

export const $recentlyViewed = persistentAtom<string[]>('sc_recent_products_v1', [], (v): v is string[] => Array.isArray(v) && v.length <= 20 && v.every((x) => typeof x === 'string'));
export function rememberProduct(id: string): void {
  $recentlyViewed.set([id, ...$recentlyViewed.get().filter((x) => x !== id)].slice(0, 12));
}

export interface ConsentState {
  decided: boolean;
  analytics: boolean;
  marketing: boolean;
  at: number;
}
export const $consent = persistentAtom<ConsentState>('sc_consent_v1', { decided: false, analytics: false, marketing: false, at: 0 }, (v): v is ConsentState => !!v && typeof v === 'object' && 'decided' in v);
