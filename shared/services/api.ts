import type { Actor, ServiceContext } from './context';
import * as account from './account';
import * as admin from './admin';
import * as checkout from './checkout';
import * as orders from './orders';
import * as payments from './payments';
import * as support from './support';

type Handler = (ctx: ServiceContext, actor: Actor, data: unknown) => Promise<unknown>;

/** Public storefront operations (guest or signed in). Exposed as separate callables in Functions for per-op rate limits. */
export const STORE_OPS = {
  quote: (ctx, actor, d) => checkout.quote(ctx, actor, d),
  serviceability: (ctx, _a, d) => checkout.serviceability(ctx, (d as { pin?: unknown })?.pin),
  placeOrder: (ctx, actor, d) => checkout.placeOrder(ctx, actor, d),
  startPayment: (ctx, actor, d) => payments.startPayment(ctx, actor, d),
  verifyPayment: (ctx, actor, d) => payments.verifyPayment(ctx, actor, d),
  paymentFailed: (ctx, actor, d) => payments.reportPaymentFailure(ctx, actor, d),
  getOrder: (ctx, actor, d) => orders.getOrder(ctx, actor, d),
  cancelOrder: (ctx, actor, d) => orders.cancelByCustomer(ctx, actor, d),
  trackOrder: (ctx, _a, d) => orders.trackOrder(ctx, d),
  subscribe: (ctx, _a, d) => account.subscribeNewsletter(ctx, d),
  unsubscribe: (ctx, _a, d) => account.unsubscribeNewsletter(ctx, d),
  askQuestion: (ctx, actor, d) => support.askQuestion(ctx, actor, d),
} satisfies Record<string, Handler>;

/** Signed-in customer operations. */
export const ACCOUNT_OPS = {
  profile: (ctx, actor) => account.getProfile(ctx, actor),
  saveProfile: (ctx, actor, d) => account.saveProfile(ctx, actor, d),
  saveAddress: (ctx, actor, d) => account.saveAddress(ctx, actor, d),
  deleteAddress: (ctx, actor, d) => account.deleteAddress(ctx, actor, d),
  orders: (ctx, actor) => orders.listMyOrders(ctx, actor),
  returns: (ctx, actor) => orders.listMyReturns(ctx, actor),
  requestReturn: (ctx, actor, d) => orders.requestReturn(ctx, actor, d),
  sync: (ctx, actor, d) => account.syncShopping(ctx, actor, d),
  requestDeletion: (ctx, actor) => account.requestAccountDeletion(ctx, actor),
} satisfies Record<string, Handler>;

/** Admin operations. Every handler enforces its own permission server-side. */
export const ADMIN_OPS = {
  dashboard: admin.dashboard,
  listProducts: admin.listProducts,
  getProduct: admin.getProduct,
  saveProduct: admin.saveProduct,
  setProductStatus: admin.setProductStatus,
  duplicateProduct: admin.duplicateProduct,
  saveVariant: admin.saveVariant,
  exportProducts: (ctx, actor) => admin.exportProducts(ctx, actor),
  importProducts: admin.importProducts,
  listInventory: admin.listInventory,
  adjustStock: admin.adjustStock,
  listMovements: admin.listMovements,
  listOrders: admin.listOrders,
  getOrder: admin.getOrderAdmin,
  orderAction: (ctx, actor, d) => orders.adminOrderAction(ctx, actor, d),
  exportOrders: admin.exportOrders,
  listReturns: (ctx, actor) => admin.listReturns(ctx, actor),
  updateReturn: (ctx, actor, d) => orders.adminUpdateReturn(ctx, actor, d),
  listCustomers: admin.listCustomers,
  getCustomer: admin.getCustomer,
  addCustomerNote: admin.addCustomerNote,
  listCoupons: (ctx, actor) => admin.listCoupons(ctx, actor),
  saveCoupon: admin.saveCoupon,
  getContent: (ctx, actor) => admin.getContentAdmin(ctx, actor),
  saveHomepage: admin.saveHomepage,
  saveAnnouncements: admin.saveAnnouncements,
  saveFooter: admin.saveFooter,
  saveCategory: admin.saveCategory,
  saveCollection: admin.saveCollection,
  savePage: admin.savePage,
  discardPageDraft: admin.discardPageDraft,
  listPageRevisions: admin.listPageRevisions,
  saveSizeGuide: admin.saveSizeGuide,
  saveSettings: admin.saveSettings,
  listReviews: (ctx, actor) => admin.listReviews(ctx, actor),
  moderateReview: admin.moderateReview,
  listTeam: (ctx, actor) => admin.listTeam(ctx, actor),
  setRole: admin.setRole,
  auditLog: (ctx, actor) => admin.auditLog(ctx, actor),
  saveSiteCopy: admin.saveSiteCopy,
  listVideos: (ctx, actor) => admin.listVideos(ctx, actor),
  saveVideo: admin.saveVideo,
  reorderVideos: admin.reorderVideos,
  archiveVideo: admin.archiveVideo,
  listPosts: (ctx, actor) => admin.listPosts(ctx, actor),
  savePost: admin.savePost,
  deletePost: admin.deletePost,
  saveBlogCategories: admin.saveBlogCategories,
  listQuestions: support.listQuestions,
  updateQuestion: support.updateQuestion,
  getSupport: (ctx, actor) => support.getSupportAdmin(ctx, actor),
  saveSupport: support.saveSupport,
} satisfies Record<string, Handler>;

export type StoreOp = keyof typeof STORE_OPS;
export type AccountOp = keyof typeof ACCOUNT_OPS;
export type AdminOp = keyof typeof ADMIN_OPS;
export type OpResult<M extends Record<string, Handler>, K extends keyof M> = Awaited<ReturnType<M[K]>>;
