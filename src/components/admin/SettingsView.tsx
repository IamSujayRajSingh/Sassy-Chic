import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { missingGrievanceDetails } from '@shared/settings';
import { whatsappHref } from '@shared/policy';
import type { StoreSettings } from '@shared/types';
import { adminCall, Badge, Button, Card, Field, Loading, MoneyInput, PageHeader, Select, TextInput, useAdmin } from './ui';

export default function SettingsView() {
  const { value, loading } = useAdmin('getContent');
  const [s, setS] = useState<StoreSettings | null>(null);
  useEffect(() => {
    if (value) setS(value.settings);
  }, [value]);
  if (loading && !value) return <Loading />;
  if (!s) return null;
  const set = <K extends keyof StoreSettings>(k: K, v: StoreSettings[K]) => setS({ ...s, [k]: v });
  const { currency: _c, taxInclusive: _t, ...patch } = s;
  void _c; void _t;
  const grievanceMissing = missingGrievanceDetails(s.grievanceOfficer, s.contact.email);
  const g = s.grievanceOfficer;
  const setG = (k: keyof StoreSettings['grievanceOfficer'], v: string) => set('grievanceOfficer', { ...g, [k]: v });

  return (
    <div className="space-y-6">
      <PageHeader title="Store settings" description="Business rules used by the server for every quote and order." actions={<Button onClick={() => adminCall('saveSettings', patch, 'Settings saved')}>Save settings</Button>} />
      {!s.policiesApproved && <p className="border border-warning/40 bg-warning/10 p-3 text-sm text-warning">Confirm these values with the business and tick “Policies approved” before launch. Return, exchange and delivery values feed the published policies, checkout and the support assistant.</p>}
      {grievanceMissing.length > 0 && <p className="border border-error/40 bg-error/5 p-3 text-sm text-error" role="alert"><strong>Launch blocker:</strong> Grievance Officer {grievanceMissing.join(', ')} missing. The Terms &amp; Conditions show only the details entered below — never placeholders.</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Shipping & COD">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Free shipping from (after discounts)"><MoneyInput value={s.freeShippingThresholdPaise} onChange={(v) => set('freeShippingThresholdPaise', v ?? 0)} /></Field>
            <Field label="Standard shipping fee"><MoneyInput value={s.standardShippingPaise} onChange={(v) => set('standardShippingPaise', v ?? 0)} /></Field>
            <Field label="Cash on delivery"><Select value={s.codEnabled ? '1' : '0'} onChange={(e) => set('codEnabled', e.target.value === '1')}><option value="1">Enabled</option><option value="0">Disabled</option></Select></Field>
            <Field label="COD order limit"><MoneyInput value={s.codLimitPaise} onChange={(v) => set('codLimitPaise', v ?? 0)} /></Field>
            <Field label="COD fee"><MoneyInput value={s.codFeePaise} onChange={(v) => set('codFeePaise', v ?? 0)} /></Field>
            <Field label="Checkout reservation (minutes)" hint="How long unpaid items are held"><TextInput type="number" min={10} max={120} value={s.reservationMinutes} onChange={(e) => set('reservationMinutes', Number(e.target.value))} /></Field>
            <Field label="Order processing time" hint="Shown in the Shipping & Returns Policy"><TextInput value={s.processingTimeText} onChange={(e) => set('processingTimeText', e.target.value)} /></Field>
            <Field label="Metro delivery text"><TextInput value={s.metroDeliveryText} onChange={(e) => set('metroDeliveryText', e.target.value)} /></Field>
            <Field label="Other locations text"><TextInput value={s.otherDeliveryText} onChange={(e) => set('otherDeliveryText', e.target.value)} /></Field>
          </div>
        </Card>
        <Card title="Returns, cancellations & refunds">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Exchange window (days)"><TextInput type="number" value={s.exchangeDays} onChange={(e) => set('exchangeDays', Number(e.target.value))} /></Field>
            <Field label="Return window (days)"><TextInput type="number" value={s.returnDays} onChange={(e) => set('returnDays', Number(e.target.value))} /></Field>
            <Field label="Customer cancellation window (hours)"><TextInput type="number" value={s.cancellationWindowHours} onChange={(e) => set('cancellationWindowHours', Number(e.target.value))} /></Field>
            <Field label="Refund processing time" hint="Only where a refund is due (cancellations, consumer-law remedies)"><TextInput value={s.refundProcessingDays} onChange={(e) => set('refundProcessingDays', e.target.value)} /></Field>
            <Field label="Change-of-mind returns"><Select value={s.changeOfMindRefunds ? '1' : '0'} onChange={(e) => set('changeOfMindRefunds', e.target.value === '1')}><option value="0">Handled as exchanges (no refund)</option><option value="1">Refund offered</option></Select></Field>
            <Field label="Return policy version (effective date)" hint="Stored on each new order; existing orders keep their own rules"><TextInput value={s.returnPolicyVersion} placeholder="YYYY-MM-DD" onChange={(e) => set('returnPolicyVersion', e.target.value)} /></Field>
            <Field label="Low-stock default threshold"><TextInput type="number" value={s.lowStockDefault} onChange={(e) => set('lowStockDefault', Number(e.target.value))} /></Field>
            <Field label="COD Purchase event milestone" hint="When Meta/GA Purchase is reported for COD"><Select value={s.codPurchaseMilestone} onChange={(e) => set('codPurchaseMilestone', e.target.value as StoreSettings['codPurchaseMilestone'])}><option value="order_confirmed">Order verified & confirmed</option><option value="delivered">Delivered</option></Select></Field>
          </div>
        </Card>
        <Card title="Tax (GST)">
          <p className="mb-3 text-xs text-muted">Selling prices include GST. Rates apply by unit selling price. Confirm slabs with your accountant.</p>
          <Field label="GSTIN"><TextInput value={s.gstin} maxLength={15} onChange={(e) => set('gstin', e.target.value.toUpperCase())} /></Field>
          <div className="mt-3 space-y-2">
            {s.taxSlabs.map((t, i) => (
              <div key={i} className="grid grid-cols-[1fr_100px_auto] items-end gap-2">
                <Field label="Unit price up to (blank = above)"><MoneyInput value={t.maxUnitPricePaise} onChange={(v) => set('taxSlabs', s.taxSlabs.map((x, j) => (j === i ? { ...x, maxUnitPricePaise: v } : x)))} /></Field>
                <Field label="Rate %"><TextInput type="number" value={t.ratePercent} onChange={(e) => set('taxSlabs', s.taxSlabs.map((x, j) => (j === i ? { ...x, ratePercent: Number(e.target.value) } : x)))} /></Field>
                <Button size="sm" variant="ghost" onClick={() => set('taxSlabs', s.taxSlabs.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => set('taxSlabs', [...s.taxSlabs, { maxUnitPricePaise: null, ratePercent: 18 }])}><Plus className="size-4" /> Add slab</Button>
          </div>
        </Card>
        <Card title="Contact & social">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Support email"><TextInput value={s.contact.email} onChange={(e) => set('contact', { ...s.contact, email: e.target.value })} /></Field>
            <Field label="Phone"><TextInput value={s.contact.phone} onChange={(e) => set('contact', { ...s.contact, phone: e.target.value })} /></Field>
            <Field label="WhatsApp" hint={s.contact.whatsapp && !whatsappHref(s.contact.whatsapp) ? 'Not a valid number — it will stay hidden' : 'Shown only when a valid official number is entered'}><TextInput value={s.contact.whatsapp} onChange={(e) => set('contact', { ...s.contact, whatsapp: e.target.value })} /></Field>
            <Field label="Hours"><TextInput value={s.contact.hours} onChange={(e) => set('contact', { ...s.contact, hours: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Address"><TextInput value={s.contact.address} onChange={(e) => set('contact', { ...s.contact, address: e.target.value })} /></Field></div>
            <p className="sm:col-span-2 text-xs text-muted">Official Sassy Chic profiles only. Icons appear in the footer “Find us” column only for links entered here.</p>
            {(['instagram', 'facebook', 'youtube', 'whatsapp', 'linkedin', 'pinterest', 'x'] as const).map((k) => <Field key={k} label={`${k === 'x' ? 'X (Twitter)' : k === 'whatsapp' ? 'WhatsApp (https://wa.me/…)' : k === 'linkedin' ? 'LinkedIn' : k === 'youtube' ? 'YouTube' : `${k[0]?.toUpperCase()}${k.slice(1)}`} URL`}><TextInput value={s.social[k] ?? ''} placeholder="https://" onChange={(e) => set('social', { ...s.social, [k]: e.target.value || undefined })} /></Field>)}
          </div>
        </Card>
        <Card title="Manual delivery zones" actions={<Button size="sm" variant="outline" onClick={() => set('manualZones', [...s.manualZones, { id: `z${Date.now().toString(36)}`, name: 'Metro', pinPrefixes: ['110', '400', '560', '600', '700'], minDays: 2, maxDays: 4, codAvailable: true }])}><Plus className="size-4" /> Add zone</Button>}>
          <p className="mb-3 text-xs text-muted">Used when no logistics provider is connected. With zones defined, only listed PIN prefixes are serviceable and estimates come from these values. With no zones, all PIN codes are accepted and no delivery date is promised.</p>
          {s.manualZones.map((z, i) => (
            <div key={z.id} className="mb-3 grid gap-2 border border-line p-3 sm:grid-cols-2">
              <Field label="Zone name"><TextInput value={z.name} onChange={(e) => set('manualZones', s.manualZones.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></Field>
              <Field label="PIN prefixes (comma-separated)"><TextInput value={z.pinPrefixes.join(',')} onChange={(e) => set('manualZones', s.manualZones.map((x, j) => (j === i ? { ...x, pinPrefixes: e.target.value.split(',').map((p) => p.trim()).filter(Boolean) } : x)))} /></Field>
              <Field label="Min days"><TextInput type="number" value={z.minDays} onChange={(e) => set('manualZones', s.manualZones.map((x, j) => (j === i ? { ...x, minDays: Number(e.target.value) } : x)))} /></Field>
              <Field label="Max days"><TextInput type="number" value={z.maxDays} onChange={(e) => set('manualZones', s.manualZones.map((x, j) => (j === i ? { ...x, maxDays: Number(e.target.value) } : x)))} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={z.codAvailable} onChange={(e) => set('manualZones', s.manualZones.map((x, j) => (j === i ? { ...x, codAvailable: e.target.checked } : x)))} /> COD available</label>
              <Button size="sm" variant="ghost" onClick={() => set('manualZones', s.manualZones.filter((_, j) => j !== i))}>Remove zone</Button>
            </div>
          ))}
        </Card>
        <Card title="Grievance Officer">
          <p className="mb-3 text-xs text-muted">Required by the Consumer Protection (E-Commerce) Rules, 2020. Shown in the Terms &amp; Conditions and Privacy Policy. Use the details confirmed by Sassy Chic; leave a field empty rather than guessing.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><TextInput value={g.name} onChange={(e) => setG('name', e.target.value)} /></Field>
            <Field label="Designation"><TextInput value={g.designation} onChange={(e) => setG('designation', e.target.value)} /></Field>
            <Field label="Email" hint="Empty = support email"><TextInput type="email" value={g.email} onChange={(e) => setG('email', e.target.value)} /></Field>
            <Field label="Phone (optional)"><TextInput value={g.phone} onChange={(e) => setG('phone', e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field label="Address (optional)"><TextInput value={g.address} onChange={(e) => setG('address', e.target.value)} /></Field></div>
          </div>
        </Card>
        <Card title="Launch approval">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.policiesApproved} onChange={(e) => set('policiesApproved', e.target.checked)} /> Business policies above have been approved by Sassy Chic</label>
          <p className="mt-2">{s.policiesApproved ? <Badge tone="good">Approved</Badge> : <Badge tone="warn">Provisional</Badge>}</p>
        </Card>
      </div>
    </div>
  );
}
