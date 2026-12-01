import type { SizeGuide } from '@shared/types';

/** Size chart table used on the product page and in Quick View (admin-managed measurements). */
export default function SizeGuideTable({ guide }: { guide: SizeGuide }) {
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[320px] text-sm">
          <caption className="sr-only">{guide.name} — measurements in {guide.unit === 'in' ? 'inches' : 'centimetres'}</caption>
          <thead><tr className="border-b border-line text-left"><th className="py-2 pr-3">Size</th>{guide.columns.map((c) => <th key={c} className="py-2 pr-3">{c} ({guide.unit})</th>)}</tr></thead>
          <tbody>{guide.rows.map((r) => <tr key={r.size} className="border-b border-line"><td className="py-2 pr-3 font-semibold">{r.size}</td>{r.values.map((v, i) => <td key={i} className="py-2 pr-3">{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {guide.notes && <p className="mt-3 text-xs text-muted">{guide.notes}</p>}
    </div>
  );
}
