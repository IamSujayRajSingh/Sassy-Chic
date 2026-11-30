import { useMemo, useState } from 'react';
import type { SizeGuide } from '@shared/types';

/** Which chart column a measurement maps to (columns are admin-defined labels). */
const FIELDS = [
  { key: 'bust', label: 'Bust', match: /bust|chest/i },
  { key: 'waist', label: 'Waist', match: /waist/i },
  { key: 'hips', label: 'Hips', match: /hip/i },
] as const;
type Key = (typeof FIELDS)[number]['key'];

/**
 * Suggests a size strictly from the selected size chart: the smallest size whose chart value is at
 * least each measurement entered. No universal or invented sizing rules.
 */
export function recommendSize(guide: SizeGuide, measures: Partial<Record<Key, number>>, unit: 'in' | 'cm'): { size: string | null; reason: string } {
  const factor = guide.unit === unit ? 1 : guide.unit === 'in' ? 1 / 2.54 : 2.54;
  const cols = FIELDS.map((f) => ({ ...f, index: guide.columns.findIndex((c) => f.match.test(c)) })).filter((f) => f.index >= 0 && measures[f.key] !== undefined);
  if (!cols.length) return { size: null, reason: 'This chart has no matching measurements. Enter bust, waist or hips that the chart lists.' };
  for (const row of guide.rows) {
    const fits = cols.every((c) => {
      const chart = Number.parseFloat(row.values[c.index] ?? '');
      return Number.isFinite(chart) && (measures[c.key] as number) * factor <= chart + 0.25;
    });
    if (fits) return { size: row.size, reason: `Based on ${cols.map((c) => c.label.toLowerCase()).join(', ')} in the ${guide.name} chart.` };
  }
  return { size: null, reason: 'Your measurements are above this chart’s largest size. Please contact us and we’ll help you choose.' };
}

export default function FitFinder({ guides }: { guides: SizeGuide[] }) {
  const [guideId, setGuideId] = useState(guides[0]?.id ?? '');
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const [values, setValues] = useState<Record<Key, string>>({ bust: '', waist: '', hips: '' });
  const guide = guides.find((g) => g.id === guideId);
  const measures = useMemo(() => Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() && Number(v) > 0).map(([k, v]) => [k, Number(v)])) as Partial<Record<Key, number>>, [values]);
  const result = guide && Object.keys(measures).length ? recommendSize(guide, measures, unit) : null;
  const provisional = !!guide?.notes && /placeholder/i.test(guide.notes);

  if (!guides.length) return <p className="text-ink-soft">Size charts will appear here once they are published. <a href="/contact" className="link-inline">Contact us</a> for sizing help.</p>;

  return (
    <div className="border border-line p-6">
      <h2 className="heading-caps">Size finder</h2>
      <p className="mt-1 text-sm text-ink-soft">Enter your body measurements. We compare them with the size chart you choose.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="field-label">Size chart</span><select className="input" value={guideId} onChange={(e) => setGuideId(e.target.value)}>{guides.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <fieldset><legend className="field-label">Units</legend><div className="flex gap-2">{(['in', 'cm'] as const).map((u) => <button key={u} type="button" className="chip" aria-pressed={unit === u} onClick={() => setUnit(u)}>{u === 'in' ? 'Inches' : 'Centimetres'}</button>)}</div></fieldset>
        {FIELDS.map((f) => (
          <label key={f.key} className="block"><span className="field-label">{f.label} ({unit})</span><input className="input" inputMode="decimal" value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value.replace(/[^0-9.]/g, '') })} /></label>
        ))}
      </div>
      <div aria-live="polite" className="mt-5">
        {result && (
          <div className="bg-canvas p-4">
            {result.size ? <p className="text-lg">Suggested size: <strong>{result.size}</strong></p> : <p className="font-medium">No suggestion from this chart</p>}
            <p className="mt-1 text-sm text-ink-soft">{result.reason} Check each product’s fit notes — some styles run relaxed or close.</p>
          </div>
        )}
        {provisional && <p className="mt-3 text-xs text-warning">These charts are provisional and will be replaced with Sassy Chic’s verified measurements before launch.</p>}
      </div>
    </div>
  );
}
