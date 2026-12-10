import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Announcement, HomepageSection, HomepageSectionType, SiteCopy, StoreSettings } from '@shared/types';
import MessagesEditor from './MessagesEditor';
import SlideEditor from './SlideEditor';
import MediaManager from './MediaManager';
import { adminCall, Badge, Button, Card, Field, Loading, Modal, PageHeader, Select, TextInput, useAdmin } from './ui';
import { isAppDownloadUrl, qrCaptionProblem } from '@shared/settings';
import { qrSvg } from '../../lib/qr';

const TYPE_LABEL: Record<HomepageSectionType, string> = {
  hero: 'Hero campaign', newSeason: 'Seasonal banner', categories: 'Collections (categories)', statement: 'Marquee messages', splitCampaign: 'Split campaigns',
  productRail: 'Product rail', occasions: 'Occasion edits', editorialGrid: 'Editorial product grid', seasonal: 'Full-width campaign', reviews: 'Customer reviews', newsletter: 'Newsletter',
  trust: 'Trust pillars (Why Sassy Chic)', videos: 'Videos & collaborations',
};

export default function Homepage() {
  const { value, loading, reload } = useAdmin('getContent');
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [siteCopy, setSiteCopy] = useState<SiteCopy | null>(null);
  const [qr, setQr] = useState<StoreSettings['qr'] | null>(null);
  const [promo, setPromo] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!value) return;
    setSections([...value.homepage].sort((a, b) => a.sortOrder - b.sortOrder));
    setAnnouncements(value.announcements);
    setSiteCopy(value.siteCopy);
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
        <MessagesEditor items={announcements} onChange={(v) => setAnnouncements(v as Announcement[])} />
      </Card>

      {siteCopy && (
        <Card title="Footer & newsletter copy" actions={<Button size="sm" onClick={() => adminCall('saveSiteCopy', siteCopy, 'Copy saved')}>Save</Button>}>
          <div className="grid gap-4 lg:grid-cols-2">
            <Field label="Footer description (one line per row)"><textarea className="w-full border border-line-strong px-3 py-2 text-sm" rows={3} value={siteCopy.footerDescription.join('\n')} onChange={(e) => setSiteCopy({ ...siteCopy, footerDescription: e.target.value.split('\n').slice(0, 3) })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Newsletter eyebrow"><TextInput value={siteCopy.newsletter.eyebrow} onChange={(e) => setSiteCopy({ ...siteCopy, newsletter: { ...siteCopy.newsletter, eyebrow: e.target.value } })} /></Field>
              <Field label="Newsletter headline"><TextInput value={siteCopy.newsletter.title} onChange={(e) => setSiteCopy({ ...siteCopy, newsletter: { ...siteCopy.newsletter, title: e.target.value } })} /></Field>
              <Field label="Newsletter subline"><TextInput value={siteCopy.newsletter.subtitle} onChange={(e) => setSiteCopy({ ...siteCopy, newsletter: { ...siteCopy.newsletter, subtitle: e.target.value } })} /></Field>
              <Field label="Button" hint={`Approved options: ${siteCopy.newsletter.ctaOptions.join(' · ')}`}><Select value={siteCopy.newsletter.ctaLabel} onChange={(e) => setSiteCopy({ ...siteCopy, newsletter: { ...siteCopy.newsletter, ctaLabel: e.target.value } })}>{[...new Set([siteCopy.newsletter.ctaLabel, ...siteCopy.newsletter.ctaOptions])].map((o) => <option key={o} value={o}>{o}</option>)}</Select></Field>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">The newsletter consent sentence is fixed legal wording and is stored with each sign-up: “I agree to receive marketing emails from Sassy Chic. Unsubscribe anytime. Privacy policy.”</p>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Product page promotion" actions={<Button size="sm" onClick={() => adminCall('saveSettings', { promoMessage: promo }, 'Saved')}>Save</Button>}>
          <Field label="Offer message shown on product pages" hint="Leave blank to hide"><TextInput value={promo} maxLength={140} onChange={(e) => setPromo(e.target.value)} /></Field>
        </Card>
        <Card title="Homepage QR widget" actions={<Button size="sm" onClick={() => adminCall('saveSettings', { qr }, 'QR settings saved')}>Save</Button>}>
          <p className="mb-3 text-xs text-muted">A single QR code fixed to the lower-left of the homepage only (never on product, collection, checkout or account pages). Visitors can close it for their visit. While this is off, the homepage shows the Bold & Blend Android app code built into the site; switch it on with a real https:// destination to show a different code.</p>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={qr.enabled} onChange={(e) => setQr({ ...qr, enabled: e.target.checked })} /> Show on the homepage</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!qr.showOnMobile} onChange={(e) => setQr({ ...qr, showOnMobile: e.target.checked })} /> Also show on phones</label>
            <Field label="Destination URL" hint={isAppDownloadUrl(qr.destinationUrl) ? 'App download link detected.' : 'The code opens this address.'}><TextInput value={qr.destinationUrl} placeholder="https://" onChange={(e) => setQr({ ...qr, destinationUrl: e.target.value.trim() })} /></Field>
            <Field label="Supporting text" hint="Use “Download our app” only with an App Store / Google Play link."><TextInput value={qr.caption} maxLength={80} onChange={(e) => setQr({ ...qr, caption: e.target.value })} /></Field>
            {qrCaptionProblem(qr.caption, qr.destinationUrl) && <p className="text-xs text-error">{qrCaptionProblem(qr.caption, qr.destinationUrl)}</p>}
            <Field label="QR image"><Select value={qr.mode ?? 'image'} onChange={(e) => setQr({ ...qr, mode: e.target.value as 'auto' | 'image' })}><option value="auto">Generate automatically from the destination</option><option value="image">Upload a QR image</option></Select></Field>
            {(qr.mode ?? 'image') === 'image'
              ? <MediaManager value={qr.imageUrl ? [{ url: qr.imageUrl, alt: 'QR code' }] : []} onChange={(m) => setQr({ ...qr, imageUrl: m[0]?.url ?? '' })} folder="brand" max={1} kinds={['campaign']} />
              : /^https:\/\/\S+$/.test(qr.destinationUrl) && <div className="flex items-center gap-3"><span className="block size-24 border border-line [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qrSvg(qr.destinationUrl) }} /><span className="text-xs text-muted">Preview — encodes {qr.destinationUrl}</span></div>}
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
        <Field label="Eyebrow (optional)"><TextInput value={s.eyebrow ?? ''} onChange={(e) => onChange({ ...s, eyebrow: e.target.value || undefined })} /></Field>
        <Field label="Subheading (optional)"><TextInput value={s.subtitle ?? ''} onChange={(e) => onChange({ ...s, subtitle: e.target.value })} /></Field>
        {['categories', 'productRail', 'occasions', 'editorialGrid'].includes(s.type) && (
          <>
            <Field label="Section link label" hint="e.g. Shop the Edit"><TextInput value={s.ctaLabel ?? ''} onChange={(e) => onChange({ ...s, ctaLabel: e.target.value || undefined })} /></Field>
            {s.type !== 'occasions' && <Field label="Section link destination (optional)" hint="Defaults to the collection"><TextInput value={s.ctaHref ?? ''} placeholder="/collections/…" onChange={(e) => onChange({ ...s, ctaHref: e.target.value || undefined })} /></Field>}
          </>
        )}
        {(s.type === 'productRail' || s.type === 'editorialGrid') && <Field label="Products from collection"><Select value={s.collectionId ?? 'all'} onChange={(e) => onChange({ ...s, collectionId: e.target.value })}>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
        {s.type === 'statement' && !s.messages && <div className="sm:col-span-2"><Field label="Statement phrases (legacy)" hint="Separate phrases with ·"><TextInput value={s.text ?? ''} onChange={(e) => onChange({ ...s, text: e.target.value })} /></Field></div>}
        <Field label="Show from (optional)"><TextInput type="datetime-local" value={toLocal(s.startsAt)} onChange={(e) => onChange({ ...s, startsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
        <Field label="Until (optional)"><TextInput type="datetime-local" value={toLocal(s.endsAt)} onChange={(e) => onChange({ ...s, endsAt: e.target.value ? new Date(e.target.value).getTime() : null })} /></Field>
      </div>
      {s.type === 'hero' && <SlideEditor slides={s.slides ?? []} onChange={(slides) => onChange({ ...s, slides })} label="Slides" />}
      {usesPanels && <SlideEditor slides={s.panels ?? []} onChange={(panels) => onChange({ ...s, panels })} label="Panels" max={s.type === 'editorialGrid' || s.type === 'splitCampaign' ? 2 : 1} />}
      {s.type === 'editorialGrid' && <p className="text-xs text-muted">Layout: 4 products / Product · Product · Campaign / Campaign · Product · Product / 4 products. Uses the first 2 panels and 12 products from the collection; the section is hidden with fewer than 8 products or 2 panels, and the last row needs all 12.</p>}
      {s.type === 'reviews' && <p className="text-xs text-muted">Shows approved, genuine reviews only. Hidden automatically when there are none.</p>}
      {s.type === 'statement' && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Marquee messages</p>
          <MessagesEditor items={s.messages ?? []} onChange={(messages) => onChange({ ...s, messages })} />
        </div>
      )}
      {s.type === 'trust' && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Pillars</p>
          <p className="mb-2 text-xs text-warning">Only publish claims that are true for Sassy Chic today (no 24/7 support, same-day dispatch or customer-count claims unless verified).</p>
          <MessagesEditor items={s.messages ?? []} onChange={(messages) => onChange({ ...s, messages })} withDetail max={6} />
        </div>
      )}
      {s.type === 'videos' && <p className="text-xs text-muted">Cards come from <a href="#/videos" className="underline">Videos &amp; Collaborations</a> (published videos only). The section hides itself when none are published.</p>}
    </div>
  );
}
