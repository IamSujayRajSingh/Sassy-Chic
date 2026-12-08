import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { projectProductById, reprojectAll } from '../../../shared/services/catalogue';
import { context, REGION } from '../lib/runtime';
import { SITE_PREFIX } from '../lib/collections';

/**
 * Keeps the public projection (`publicProducts`) in sync. Writes to the projection only happen here,
 * so stock/price changes from any path (admin, checkout, imports) are reflected for the storefront.
 */
export const onProductWritten = onDocumentWritten({ document: `${SITE_PREFIX}products/{productId}`, region: REGION }, async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  // Skip writes that only bump salesCount from checkout (projection rank updates in the nightly job).
  if (before && after && JSON.stringify({ ...before, salesCount: 0 }) === JSON.stringify({ ...after, salesCount: 0 })) return;
  await projectProductById(context(), event.params.productId);
});

export const onVariantWritten = onDocumentWritten({ document: `${SITE_PREFIX}productVariants/{variantId}`, region: REGION }, async (event) => {
  const after = event.data?.after.data() ?? event.data?.before.data();
  const productId = after?.productId as string | undefined;
  if (productId) await projectProductById(context(), productId);
});

const reproject = async () => void (await reprojectAll(context()));
export const onCollectionWritten = onDocumentWritten({ document: `${SITE_PREFIX}collections/{id}`, region: REGION }, reproject);
export const onCategoryWritten = onDocumentWritten({ document: `${SITE_PREFIX}categories/{id}`, region: REGION }, reproject);
export const onCollectionMembershipWritten = onDocumentWritten({ document: `${SITE_PREFIX}collectionProducts/{id}`, region: REGION }, reproject);

export const onReviewWritten = onDocumentWritten({ document: `${SITE_PREFIX}reviews/{reviewId}`, region: REGION }, async (event) => {
  const productId = (event.data?.after.data() ?? event.data?.before.data())?.productId as string | undefined;
  if (productId) await projectProductById(context(), productId);
});
