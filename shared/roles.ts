import type { AdminRole } from './types';

export const ADMIN_ROLES: { value: AdminRole; label: string; description: string }[] = [
  { value: 'super_admin', label: 'Super Admin', description: 'Everything, including team roles and settings.' },
  { value: 'store_manager', label: 'Store Manager', description: 'Catalogue, inventory, orders, coupons, content and reports.' },
  { value: 'inventory_manager', label: 'Inventory Manager', description: 'Products, variants and stock.' },
  { value: 'order_manager', label: 'Order Manager', description: 'Orders, shipments, returns and refunds.' },
  { value: 'content_manager', label: 'Content Manager', description: 'Homepage, banners, collections and pages.' },
  { value: 'customer_support', label: 'Customer Support', description: 'Read orders and customers, add notes, raise returns.' },
];

export type Permission =
  | 'dashboard:read'
  | 'reports:read'
  | 'products:read'
  | 'products:write'
  | 'inventory:read'
  | 'inventory:write'
  | 'orders:read'
  | 'orders:write'
  | 'orders:refund'
  | 'orders:export'
  | 'returns:write'
  | 'customers:read'
  | 'customers:write'
  | 'customers:export'
  | 'coupons:write'
  | 'content:write'
  | 'settings:write'
  | 'team:write'
  | 'audit:read';

const ALL: Permission[] = [
  'dashboard:read', 'reports:read', 'products:read', 'products:write', 'inventory:read', 'inventory:write',
  'orders:read', 'orders:write', 'orders:refund', 'orders:export', 'returns:write', 'customers:read',
  'customers:write', 'customers:export', 'coupons:write', 'content:write', 'settings:write', 'team:write', 'audit:read',
];

export const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  super_admin: ALL,
  store_manager: ALL.filter((p) => !['team:write', 'settings:write', 'customers:export'].includes(p)),
  inventory_manager: ['dashboard:read', 'products:read', 'products:write', 'inventory:read', 'inventory:write'],
  order_manager: ['dashboard:read', 'orders:read', 'orders:write', 'orders:refund', 'orders:export', 'returns:write', 'customers:read', 'inventory:read', 'products:read'],
  content_manager: ['dashboard:read', 'products:read', 'content:write'],
  customer_support: ['dashboard:read', 'orders:read', 'returns:write', 'customers:read', 'customers:write', 'products:read'],
};

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === 'string' && value in ROLE_PERMISSIONS;
}

export function can(role: AdminRole | null | undefined, permission: Permission): boolean {
  return !!role && (ROLE_PERMISSIONS[role]?.includes(permission) ?? false);
}
