/**
 * Consent-aware marketing analytics.
 * - Nothing loads until the visitor accepts analytics and/or marketing cookies.
 * - Events go to GTM/GA4 (dataLayer) and Meta Pixel with a shared event_id so the server-side
 *   Conversions API event (sent from Functions) is de-duplicated by Meta.
 * - Only product ids, quantities, values and currency are sent — never names, emails, phones or payment data.
 */
import { $consent } from '../../stores/ui';
import { getClientConfig } from '../api/client';

export type StoreEvent = 'PageView' | 'ViewContent' | 'Search' | 'AddToWishlist' | 'AddToCart' | 'InitiateCheckout' | 'AddPaymentInfo' | 'Purchase';

export interface EventItem {
  id: string;
  variantId?: string;
  name?: string;
  pricePaise: number;
  quantity: number;
}

export interface EventPayload {
  items?: EventItem[];
  valuePaise?: number;
  searchTerm?: string;
  orderId?: string;
  eventId?: string;
}

const GA_NAMES: Record<StoreEvent, string> = {
  PageView: 'page_view',
  ViewContent: 'view_item',
  Search: 'search',
  AddToWishlist: 'add_to_wishlist',
  AddToCart: 'add_to_cart',
  InitiateCheckout: 'begin_checkout',
  AddPaymentInfo: 'add_payment_info',
  Purchase: 'purchase',
};

type W = Window & { dataLayer?: unknown[]; fbq?: (...args: unknown[]) => void; _fbq?: unknown; gtag?: (...args: unknown[]) => void };

const loaded = { analytics: false, marketing: false };

function inject(src: string) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

export function loadTags(): void {
  if (typeof window === 'undefined') return;
  const consent = $consent.get();
  const { analytics: ids } = getClientConfig();
  const w = window as W;
  // Withdrawal / re-grant after tags were loaded in this page view.
  if (loaded.analytics && w.gtag) {
    w.gtag('consent', 'update', { analytics_storage: consent.analytics ? 'granted' : 'denied', ad_storage: consent.marketing ? 'granted' : 'denied', ad_user_data: consent.marketing ? 'granted' : 'denied', ad_personalization: consent.marketing ? 'granted' : 'denied' });
  }
  if (loaded.marketing && w.fbq) w.fbq('consent', consent.marketing ? 'grant' : 'revoke');
  if (consent.analytics && !loaded.analytics && (ids.gtm || ids.ga)) {
    loaded.analytics = true;
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag(...args: unknown[]) {
      w.dataLayer!.push(args);
    };
    w.gtag('consent', 'default', { ad_storage: consent.marketing ? 'granted' : 'denied', analytics_storage: 'granted', ad_user_data: consent.marketing ? 'granted' : 'denied', ad_personalization: consent.marketing ? 'granted' : 'denied' });
    if (ids.gtm) {
      w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      inject(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(ids.gtm)}`);
    } else if (ids.ga) {
      inject(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ids.ga)}`);
      w.gtag('js', new Date());
      w.gtag('config', ids.ga, { anonymize_ip: true });
    }
  }
  if (consent.marketing && !loaded.marketing && ids.pixel) {
    loaded.marketing = true;
    const fbq = function fbq(...args: unknown[]) {
      (fbq as unknown as { queue: unknown[] }).queue.push(args);
    } as unknown as W['fbq'] & { queue: unknown[]; loaded: boolean; version: string };
    fbq.queue = [];
    fbq.loaded = true;
    fbq.version = '2.0';
    w.fbq = fbq;
    w._fbq = fbq;
    inject('https://connect.facebook.net/en_US/fbevents.js');
    w.fbq('init', ids.pixel);
    w.fbq('track', 'PageView');
  }
}

export function newEventId(): string {
  return crypto.randomUUID();
}

export function track(event: StoreEvent, payload: EventPayload = {}): string {
  const eventId = payload.eventId ?? newEventId();
  if (typeof window === 'undefined') return eventId;
  const consent = $consent.get();
  const w = window as W;
  const value = payload.valuePaise !== undefined ? payload.valuePaise / 100 : payload.items?.reduce((a, i) => a + (i.pricePaise * i.quantity) / 100, 0);
  if (consent.analytics && w.dataLayer && event !== 'PageView') {
    w.dataLayer.push({ ecommerce: null });
    w.dataLayer.push({
      event: GA_NAMES[event],
      event_id: eventId,
      ...(payload.searchTerm ? { search_term: payload.searchTerm } : {}),
      ecommerce: {
        currency: 'INR',
        ...(value !== undefined ? { value } : {}),
        ...(payload.orderId ? { transaction_id: payload.orderId } : {}),
        items: payload.items?.map((i) => ({ item_id: i.id, item_variant: i.variantId, price: i.pricePaise / 100, quantity: i.quantity })),
      },
    });
  }
  if (consent.marketing && w.fbq && event !== 'PageView') {
    w.fbq('track', event, {
      currency: 'INR',
      ...(value !== undefined ? { value } : {}),
      ...(payload.searchTerm ? { search_string: payload.searchTerm } : {}),
      content_type: 'product',
      content_ids: payload.items?.map((i) => i.id),
      contents: payload.items?.map((i) => ({ id: i.id, quantity: i.quantity })),
      num_items: payload.items?.reduce((a, i) => a + i.quantity, 0),
    }, { eventID: eventId });
  }
  return eventId;
}

/** Fires Purchase once per order, even across refreshes. Event id = order id (matches server CAPI). */
export function trackPurchaseOnce(orderId: string, payload: Omit<EventPayload, 'eventId' | 'orderId'>): void {
  const key = `sc_purchase_${orderId}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch {
    return;
  }
  track('Purchase', { ...payload, orderId, eventId: orderId });
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'];
/** First-party attribution captured per session and sent only with the order. */
export function captureAttribution(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(location.search);
  const found: Record<string, string> = {};
  for (const k of UTM_KEYS) {
    const v = params.get(k);
    if (v) found[k] = v.slice(0, 200);
  }
  if (Object.keys(found).length) sessionStorage.setItem('sc_attribution', JSON.stringify(found));
}

export function getAttribution(): Record<string, string> {
  try {
    const a = JSON.parse(sessionStorage.getItem('sc_attribution') || '{}') as Record<string, string>;
    if ($consent.get().marketing) {
      const fbp = document.cookie.match(/(?:^|; )_fbp=([^;]+)/)?.[1];
      const fbc = document.cookie.match(/(?:^|; )_fbc=([^;]+)/)?.[1];
      if (fbp) a.fbp = fbp;
      if (fbc) a.fbc = fbc;
    }
    return a;
  } catch {
    return {};
  }
}
