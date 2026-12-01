import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { MessageRequirement } from '@shared/types';
import { Button, inputCls } from './ui';

export interface EditableMessage {
  id: string;
  text: string;
  detail?: string;
  icon?: string;
  href?: string;
  enabled: boolean;
  requires?: MessageRequirement[];
}

const ICONS: [string, string][] = [['design', 'gem (design)'], ['support', 'headset (support)'], ['exchange', 'arrows (exchanges)'], ['fit', 'ruler (fit)'], ['quality', 'sparkle (quality)'], ['care', 'heart (care)'], ['conscious', 'leaf'], ['secure', 'shield (payments)'], ['delivery', 'truck (delivery)']];

const REQUIREMENTS: { value: string; label: string }[] = [
  { value: '', label: 'Always show' },
  { value: 'freeShipping', label: 'Only if free shipping threshold is set' },
  { value: 'returns', label: 'Only if returns are offered' },
  { value: 'exchanges', label: 'Only if exchanges are offered' },
  { value: 'cod', label: 'Only if COD is enabled' },
  { value: 'coupon', label: 'Only while a coupon is active…' },
];

/**
 * Edits announcement / marquee / trust messages. Tokens {freeShippingThreshold}, {exchangeDays} and
 * {returnDays} are filled from Settings; a message whose condition is off is hidden automatically.
 */
export default function MessagesEditor({ items, onChange, withDetail = false, max = 10 }: { items: EditableMessage[]; onChange: (v: EditableMessage[]) => void; withDetail?: boolean; max?: number }) {
  const set = (i: number, patch: Partial<EditableMessage>) => onChange(items.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    const [m] = next.splice(i, 1);
    if (m) next.splice(i + d, 0, m);
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">Use <code>{'{freeShippingThreshold}'}</code>, <code>{'{exchangeDays}'}</code> or <code>{'{returnDays}'}</code> to insert live values from Settings. Never type a placeholder like ₹X — unresolved placeholders are hidden.</p>
      {items.map((m, i) => {
        const req = m.requires?.[0] ?? '';
        const reqKind = req.startsWith('coupon:') ? 'coupon' : req;
        return (
          <div key={m.id} className="grid gap-2 border border-line p-2 lg:grid-cols-[auto_1.4fr_1fr_1.2fr_auto]">
            <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={m.enabled} onChange={(e) => set(i, { enabled: e.target.checked })} /> On</label>
            <div className="space-y-1">
              <input className={`${inputCls} py-1.5`} value={m.text} maxLength={140} aria-label="Message text" onChange={(e) => set(i, { text: e.target.value })} />
              {withDetail && <input className={`${inputCls} py-1.5 text-xs`} value={m.detail ?? ''} maxLength={200} placeholder="Supporting line" aria-label="Supporting line" onChange={(e) => set(i, { detail: e.target.value })} />}
              {withDetail && (
                <select className={`${inputCls} py-1 text-xs`} value={m.icon ?? ''} aria-label="Icon" onChange={(e) => set(i, { icon: e.target.value || undefined })}>
                  <option value="">Icon: sparkle</option>
                  {ICONS.map(([k, label]) => <option key={k} value={k}>Icon: {label}</option>)}
                </select>
              )}
            </div>
            <input className={`${inputCls} py-1.5`} value={m.href ?? ''} placeholder="Link (optional)" aria-label="Link" onChange={(e) => set(i, { href: e.target.value || undefined })} />
            <div className="flex gap-1">
              <select className={`${inputCls} py-1.5 text-xs`} value={reqKind} aria-label="Show when" onChange={(e) => set(i, { requires: e.target.value === 'coupon' ? ['coupon:SASSY10'] : e.target.value ? [e.target.value as MessageRequirement] : [] })}>
                {REQUIREMENTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
              {reqKind === 'coupon' && <input className={`${inputCls} w-28 py-1.5 text-xs uppercase`} value={req.slice(7)} aria-label="Coupon code" onChange={(e) => set(i, { requires: [`coupon:${e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')}`] })} />}
            </div>
            <div className="flex items-center gap-1">
              <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up" className="p-1 disabled:opacity-20"><ArrowUp className="size-3.5" /></button>
              <button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Move down" className="p-1 disabled:opacity-20"><ArrowDown className="size-3.5" /></button>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove" className="p-1 text-error"><Trash2 className="size-3.5" /></button>
            </div>
          </div>
        );
      })}
      {items.length < max && <Button size="sm" variant="outline" onClick={() => onChange([...items, { id: `m${Date.now().toString(36)}`, text: '', enabled: true }])}><Plus className="size-4" /> Add message</Button>}
    </div>
  );
}
