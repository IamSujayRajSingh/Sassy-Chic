/** Guest order access tokens are kept only on the customer's device (never in URLs shared with third parties). */
const KEY = 'sc_guest_orders_v1';

export function saveGuestToken(orderId: string, token: string): void {
  try {
    const map = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, string>;
    map[orderId] = token;
    const entries = Object.entries(map).slice(-20);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* storage unavailable */
  }
}

export function guestToken(orderId: string): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, string>)[orderId];
  } catch {
    return undefined;
  }
}
