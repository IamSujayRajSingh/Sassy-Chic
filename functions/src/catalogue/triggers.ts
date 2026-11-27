import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { projectProductById, reprojectAll } from '../../../shared/services/catalogue';
import { context, REGION } from '../lib/runtime';

/**
 * Keeps the public projection (`publicProducts`) in sync. Writes to the projection only happen here,
 * so stock/price changes from any path (admin, checkout, imports) are reflected for the storefront.
 */
export const onProductWritten = onDocumentWritten({ document: 'products/{productId}', region: REGION }, async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  // Skip writes that only bump salesCount from checkout (projection rank updates in the nightly job).
  if (before && after && JSON.stringify({ ...before, salesCount: 0 }) === JSON.stringify({ ...after, salesCount: 0 })) return;
  await projectProductById(context(), event.params.productId);
});

export const onVariantWritten = onDocumentWritten({ document: 'productVariants/{variantId}', region: REGION }, async (event) => {
  const after = event.data?.after.data() ?? event.data?.before.data();
  const productId = after?.productId as string | undefined;
  if (productId) await projectProductById(context(), productId);
});

const reproject = async () => void (await reprojectAll(context()));
export const onCollectionWritten = onDocumentWritten({ document: 'collections/{id}', region: REGION }, reproject);
export const onCategoryWritten = onDocumentWritten({ document: 'categories/{id}', region: REGION }, reproject);
export const onCollectionMembershipWritten = onDocumentWritten({ document: 'collectionProducts/{id}', region: REGION }, reproject);

export const onReviewWritten = onDocumentWritten({ document: 'reviews/{reviewId}', region: REGION }, async (event) => {
  const productId = (event.data?.after.data() ?? event.data?.before.data())?.productId as string | undefined;
  if (productId) await projectProductById(context(), productId);
});
