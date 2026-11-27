import { formatDateIST } from '@shared/settings';
import { adminCall, Badge, Button, ErrorNote, Loading, PageHeader, Table, useAdmin } from './ui';

/** Moderation queue. Only approved reviews are published (and only then is review structured data emitted). */
export default function Reviews() {
  const { value, error, loading, reload } = useAdmin('listReviews');
  return (
    <div>
      <PageHeader title="Reviews" description="Approve genuine customer reviews before they appear on the site. Reviews are never generated or edited by the store." />
      {error && <ErrorNote message={error} />}
      {loading && !value ? <Loading /> : (
        <Table head={['Date', 'Product', 'Rating', 'Review', 'Author', 'Status', '']} empty={value?.length === 0}>
          {value?.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2 text-xs">{formatDateIST(r.createdAt)}</td>
              <td className="px-4 py-2 text-xs">{r.productId}</td>
              <td className="px-4 py-2">{'★'.repeat(r.rating)}</td>
              <td className="max-w-md px-4 py-2"><span className="font-medium">{r.title}</span><span className="block text-xs text-ink-soft">{r.body}</span></td>
              <td className="px-4 py-2 text-xs">{r.authorName}{r.verifiedPurchase ? ' · verified' : ''}</td>
              <td className="px-4 py-2"><Badge tone={r.status === 'approved' ? 'good' : r.status === 'rejected' ? 'bad' : 'warn'}>{r.status}</Badge></td>
              <td className="whitespace-nowrap px-4 py-2">
                {r.status !== 'approved' && <Button size="sm" variant="outline" onClick={async () => { if (await adminCall('moderateReview', { id: r.id, status: 'approved' }, 'Approved')) void reload(); }}>Approve</Button>}
                {r.status !== 'rejected' && <Button size="sm" variant="ghost" onClick={async () => { if (await adminCall('moderateReview', { id: r.id, status: 'rejected' }, 'Rejected')) void reload(); }}>Reject</Button>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <p className="mt-4 text-xs text-muted">Collecting reviews: invite verified buyers after delivery (a review-request email template is part of the notification provider setup — see docs/integrations.md).</p>
    </div>
  );
}
