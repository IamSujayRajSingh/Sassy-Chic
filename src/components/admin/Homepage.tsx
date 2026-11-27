import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Announcement, HomepageSection, HomepageSectionType, StoreSettings } from '@shared/types';
import SlideEditor from './SlideEditor';
import MediaManager from './MediaManager';
import { adminCall, Badge, Button, Card, Field, Loading, Modal, PageHeader, Select, TextInput, useAdmin } from './ui';

const TYPE_LABEL: Record<HomepageSectionType, string> = {
  hero: 'Hero campaign', newSeason: 'New this season', categories: 'Shop by category', statement: 'Brand statement (marquee)', splitCampaign: 'Split campaigns',
  productRail: 'Product rail', occasions: 'Shop by occasion', editorialGrid: 'Editorial product grid', seasonal: 'Seasonal campaign', reviews: 'Customer reviews', newsletter: 'Newsletter',
};

export default function Homepage() {
  const { value, loading, reload } = useAdmin('getContent');
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [qr, setQr] = useState<StoreSettings['qr'] | null>(null);
  const [promo, setPromo] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!value) return;
    setSections([...value.homepage].sort((a, b) => a.sortOrder - b.sortOrder));
    setAnnouncements(value.announcements);
    setQr(value.settings.qr);
    setPromo(value.settings.promoMessage);
  }, [value]);

  if (loading && !value) return <Loading />;
  if (!value || !qr) return null;
  const update = (s: HomepageSection[]) => {
    setSections(s.map((x, i) => ({ ...x, sortOrder: i + 1 })));
    setDirty(true);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...sections];
    const [m] = next.splice(i, 1);
    if (m) next.splice(i + d, 0, m);
    update(next);
  };
  const editSection = editing !== null ? sections[editing] : null;
  const collections = [{ id: 'all', name: 'All products' }, ...value.collections];

  return (
    <div className="space-y-6">
      <PageHeader title="Homepage & banners" description="Enable, reorder, schedule and edit homepage sections. Changes go live within about a minute." actions={<Button disabled={!dirty} onClick={async () => { if (await adminCall('saveHomepage', sections, 'Homepage published')) { setDirty(false); void reload(); } }}>Publish homepage</Button>} />

      <Card title="Sections" actions={<Button size="sm" variant="outline" onClick={() => { update([...sections, { id: `section-${Date.now().toString(36)}`, type: 'productRail', enabled: false, sortOrder: sections.length + 1, title: 'New rail', collectionId: 'the-new' }]); }}><Plus className="size-4" /> Add section</Button>}>
        <ol className="divide-y divide-line">
          {sections.map((s, i) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="flex flex-col">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up" className="disabled:opacity-20"><ArrowUp className="size-3.5" /></button>
                <button type="button" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label="Move down" className="disabled:opacity-20"><ArrowDown className="size-3.5" /></button>
              </span>
              <span className="flex-1"><span className="block text-sm font-medium">{s.title || TYPE_LABEL[s.type]}</span><span className="text-xs text-muted">{TYPE_LABEL[s.type]}{s.collectionId ? ` · ${s.collectionId}` : ''}{s.startsAt || s.endsAt ? ' · scheduled' : ''}</span></span>
              <Badge tone={s.enabled ? 'good' : 'neutral'}>{s.enabled ? 'Visible' : 'Hidden'}</Badge>
              <Button size="sm" variant="outline" onClick={() => update(sections.map((x, j) => (j === i ? { ...x, enabled: !x.enabled } : x)))}>{s.enabled ? 'Hide' : 'Show'}</Button>
              <Button size="sm" variant="outline" onClick={() => setEditing(i)}>Edit</Button>
            </li>
          ))}
        </ol>
        {dirty && <p className="mt-3 text-xs text-warning">Unpublished changes — click “Publish homepage”.</p>}
      </Card>

      <Card title="Announcement bar" actions={<Button size="sm" onClick={() => adminCall('saveAnnouncements', announcements, 'Announcements saved')}>Save</Button>}>
        <div className="space-y-2">
          {announcements.map((a, i) => (
            <div key={a.id} className="grid gap-2 sm:grid-cols-[auto_1fr_1fr_auto]">
              <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={a.enabled} onChange={(e) => setAnnouncements(announcements.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} /> On</label>
              <TextInput value={a.text} maxLength={140} aria-label="Announcement text" onChange={(e) => setAnnouncements(announcements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
              <TextInput value={a.href ?? ''} placeholder="Link (optional)" aria-label="Announcement link" onChange={(e) => setAnnouncements(announcements.map((x, j) => (j === i ? { ...x, href: e.target.value || undefined } : x)))} />
              <Button size="sm" variant="ghost" onClick={() => setAnnouncements(announcements.filter((_, j) => j !== i))}>Remove</Button>
            </div>
          ))}
          {announcements.length < 10 && <Button size="sm" variant="outline" onClick={() => setAnnouncements([...announcements, { id: `a${Date.now().toString(36)}`, text: '', enabled: true }])}><Plus className="size-4" /> Add message</Button>}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Product page promotion" actions={<Button size="sm" onClick={() => adminCall('saveSettings', { promoMessage: promo }, 'Saved')}>Save</Button>}>
          <Field label="Offer message shown on product pages" hint="Leave blank to hide"><TextInput value={promo} maxLength={140} onChange={(e) => setPromo(e.target.value)} /></Field>
        </Card>
        <Card title="Footer QR code" actions={<Button size="sm" onClick={() => adminCall('saveSettings', { qr }, 'QR settings saved')}>Save</Button>}>
          <p className="mb-3 text-xs text-muted">Shown only when enabled with both an image and an https:// destination. Do not claim an app unless app links exist.</p>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={qr.enabled} onChange={(e) => setQr({ ...qr, enabled: e.target.checked })} /> Show QR card</label>
            <Field label="Destination URL"><TextInput value={qr.destinationUrl} placeholder="https://" onChange={(e) => setQr({ ...qr, destinationUrl: e.target.value })} /></Field>
            <Field label="Caption"><TextInput value={qr.caption} maxLength={80} onChange={(e) => setQr({ ...qr, caption: e.target.value })} /></Field>
            <MediaManager value={qr.imageUrl ? [{ url: qr.imageUrl, alt: 'QR code' }] : []} onChange={(m) => setQr({ ...qr, imageUrl: m[0]?.url ?? '' })} folder="brand" max={1} kinds={['campaign']} />
          </div>
        </Card>
      </div>

      {editSection && editing !== null && (
        <Modal title={`Edit · ${TYPE_LABEL[editSection.type]}`} onClose={() => setEditing(null)} wide>
          <SectionForm section={editSection} collections={collections} onChange={(s) => update(sections.map((x, j) => (j === editing ? s : x)))} />
          <div className="mt-5 flex justify-end"><Button onClick={() => setEditing(null)}>Done</Button></div>
        </Modal>
      )}
    </div>
  );
}

function SectionForm({ section: s, collections, onChange }: { section: HomepageSection; collections: { id: string; name: string }[]; onChange: (s: HomepageSection) => void }) {
  const toLocal = (ms: number | null | undefined) => (ms ? new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
  const usesPanels = ['newSeason', 'splitCampaign', 'editorialGrid', 'seasonal'].includes(s.type);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Section type"><Select value={s.type} onChange={(e) => onChange({ ...s, type: e.target.value as HomepageSectionType })}>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Heading"><TextInput value={s.title ?? ''} onChange={(e) => onChange({ ...s, title: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="Subheading"><TextInput value={s.subtitle ?? ''} onChange={(e) => onChange({ ...s, subtitle: e.target.value })} /></Field></div>
        {(s.type === 'productRail' || s.type === 'editorialGrid') && <Field label="Products from collection"><Select value={s.collectionId ?? 'all'} onChange={(e) => onChange({ ...s, collectionId: e.target.value })}>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
        {s.type === 'statement' && <div className="sm:col-span-2"><Field label="Statement phrases" hint="Separate phrases with ·"><TextInput value={s.text ?? ''} onChange={(e) => onChange({ ...s, text: e.target.value })} /></Field></div>}
        <Field label="Show from (optional)"><TextInput type="datetime-local" value={toLocal(s.startsAt)} onChange={(e) => onChange({ ...s, startsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
        <Field label="Until (optional)"><TextInput type="datetime-local" value={toLocal(s.endsAt)} onChange={(e) => onChange({ ...s, endsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
      </div>
      {s.type === 'hero' && <SlideEditor slides={s.slides ?? []} onChange={(slides) => onChange({ ...s, slides })} label="Slides" />}
      {usesPanels && <SlideEditor slides={s.panels ?? []} onChange={(panels) => onChange({ ...s, panels })} label="Panels" max={s.type === 'editorialGrid' ? 3 : s.type === 'splitCampaign' ? 2 : 1} />}
      {s.type === 'editorialGrid' && <p className="text-xs text-muted">Layout: Product · Product · Campaign / Campaign · Product · Product / Product · Product · Campaign. Needs 3 panels and 6 products.</p>}
      {s.type === 'reviews' && <p className="text-xs text-muted">Shows approved, genuine reviews only. Hidden automatically when there are none.</p>}
    </div>
  );
}
