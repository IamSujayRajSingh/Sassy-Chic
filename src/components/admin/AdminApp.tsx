import { useStore } from '@nanostores/react';
import { Boxes, ClipboardList, FileText, Film, Image, LayoutDashboard, LifeBuoy, LogOut, MessageCircleQuestion, MessageSquare, Newspaper, Package, RotateCcw, Settings, ShieldCheck, Tag, Users, FolderTree } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { ADMIN_ROLES, can, type Permission } from '@shared/roles';
import type { AdminRole } from '@shared/types';
import { $session } from '../../stores/auth';
import { getApi, getClientConfig } from '../../lib/api/client';
import Toaster from '../ui/Toaster';
import SignIn from '../account/SignIn';
import { Loading } from './ui';

const Dashboard = lazy(() => import('./Dashboard'));
const Products = lazy(() => import('./Products'));
const Inventory = lazy(() => import('./Inventory'));
const Orders = lazy(() => import('./Orders'));
const Returns = lazy(() => import('./Returns'));
const Customers = lazy(() => import('./Customers'));
const Coupons = lazy(() => import('./Coupons'));
const Homepage = lazy(() => import('./Homepage'));
const Collections = lazy(() => import('./Collections'));
const Pages = lazy(() => import('./Pages'));
const SettingsView = lazy(() => import('./SettingsView'));
const Reviews = lazy(() => import('./Reviews'));
const Team = lazy(() => import('./Team'));
const Videos = lazy(() => import('./Videos'));
const Blog = lazy(() => import('./Blog'));
const Questions = lazy(() => import('./Questions'));
const SupportAdmin = lazy(() => import('./SupportAdmin'));

interface Route {
  path: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission: Permission;
  group: string;
}
const ROUTES: Route[] = [
  { path: 'dashboard', label: 'Overview', icon: LayoutDashboard, permission: 'dashboard:read', group: 'Store' },
  { path: 'orders', label: 'Orders', icon: ClipboardList, permission: 'orders:read', group: 'Store' },
  { path: 'returns', label: 'Returns', icon: RotateCcw, permission: 'orders:read', group: 'Store' },
  { path: 'customers', label: 'Customers', icon: Users, permission: 'customers:read', group: 'Store' },
  { path: 'questions', label: 'Customer questions', icon: MessageCircleQuestion, permission: 'customers:read', group: 'Store' },
  { path: 'products', label: 'Products', icon: Package, permission: 'products:read', group: 'Catalogue' },
  { path: 'inventory', label: 'Inventory', icon: Boxes, permission: 'inventory:read', group: 'Catalogue' },
  { path: 'collections', label: 'Collections', icon: FolderTree, permission: 'content:write', group: 'Catalogue' },
  { path: 'coupons', label: 'Coupons', icon: Tag, permission: 'coupons:write', group: 'Marketing' },
  { path: 'homepage', label: 'Homepage & banners', icon: Image, permission: 'content:write', group: 'Content' },
  { path: 'videos', label: 'Videos & Collaborations', icon: Film, permission: 'content:write', group: 'Content' },
  { path: 'blog', label: 'Blog', icon: Newspaper, permission: 'content:write', group: 'Content' },
  { path: 'pages', label: 'Pages & size guides', icon: FileText, permission: 'content:write', group: 'Content' },
  { path: 'support', label: 'Support assistant', icon: LifeBuoy, permission: 'content:write', group: 'Content' },
  { path: 'reviews', label: 'Reviews', icon: MessageSquare, permission: 'content:write', group: 'Content' },
  { path: 'settings', label: 'Settings', icon: Settings, permission: 'settings:write', group: 'Admin' },
  { path: 'team', label: 'Team & audit log', icon: ShieldCheck, permission: 'team:write', group: 'Admin' },
];

function useHash(): string[] {
  const [hash, setHash] = useState(() => location.hash.replace(/^#\/?/, ''));
  useEffect(() => {
    const on = () => setHash(location.hash.replace(/^#\/?/, ''));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.split('/').filter(Boolean).map(decodeURIComponent);
}

export function go(path: string) {
  location.hash = `#/${path}`;
}

export default function AdminApp() {
  const session = useStore($session);
  const parts = useHash();
  const cfg = getClientConfig();
  const role = session?.role ?? null;

  if (session === undefined) return <div className="p-10"><Loading /></div>;

  if (!session || !role) {
    return (
      <div className="min-h-dvh bg-canvas px-4 py-16">
        <div className="mx-auto max-w-md bg-white p-8">
          <img src="/brand/logo-ink.png" alt="Sassy Chic" width={898} height={271} className="mx-auto h-12 w-auto" />
          <h1 className="mt-2 text-center text-sm font-semibold uppercase tracking-[0.14em] text-muted">Store admin</h1>
          {session && !role && <p className="mt-6 border border-error/30 bg-error/5 p-3 text-sm text-error">This account ({session.email}) does not have admin access{session.email && !session.emailVerified ? ' — verify your email first' : ''}. Ask a Super Admin to grant a role.</p>}
          {cfg.dataMode === 'preview' ? (
            <div className="mt-6 space-y-3">
              <p className="border border-warning/40 bg-warning/10 p-3 text-xs text-warning">Demo preview: choose a role to explore the dashboard. Data lives only in this browser. In staging/production, admins sign in with Firebase Authentication and roles come from server-side custom claims.</p>
              {ADMIN_ROLES.map((r) => (
                <button key={r.value} type="button" className="block w-full border border-line-strong p-3 text-left hover:border-ink" onClick={async () => { const api = await getApi(); await api.auth.demoAdmin?.(r.value as AdminRole); }}>
                  <span className="block text-sm font-semibold">{r.label}</span>
                  <span className="text-xs text-muted">{r.description}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-8"><SignIn /></div>
          )}
        </div>
        <Toaster />
      </div>
    );
  }

  const allowed = ROUTES.filter((r) => can(role, r.permission));
  const [section = allowed[0]?.path ?? 'dashboard', ...rest] = parts;
  const route = allowed.find((r) => r.path === section);
  const groups = [...new Set(allowed.map((r) => r.group))];

  const view = (() => {
    if (!route) return <p className="text-sm text-muted">You do not have access to this section.</p>;
    switch (route.path) {
      case 'dashboard': return <Dashboard />;
      case 'products': return <Products id={rest[0]} role={role} />;
      case 'inventory': return <Inventory role={role} />;
      case 'orders': return <Orders id={rest[0]} role={role} />;
      case 'returns': return <Returns role={role} />;
      case 'customers': return <Customers id={rest[0]} role={role} />;
      case 'coupons': return <Coupons />;
      case 'homepage': return <Homepage />;
      case 'collections': return <Collections />;
      case 'videos': return <Videos />;
      case 'blog': return <Blog />;
      case 'questions': return <Questions role={role} />;
      case 'support': return <SupportAdmin />;
      case 'pages': return <Pages />;
      case 'settings': return <SettingsView />;
      case 'reviews': return <Reviews />;
      case 'team': return <Team />;
      default: return null;
    }
  })();

  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-navy text-white/80 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-0">
        <div className="flex items-center justify-between px-5 py-4 lg:block">
          <a href="/" aria-label="Sassy Chic home"><img src="/brand/logo-white.png" alt="Sassy Chic" width={898} height={271} className="h-8 w-auto" /></a>
          <p className="text-[0.6875rem] uppercase tracking-[0.14em] text-white/50 lg:mt-1">Admin · {ADMIN_ROLES.find((r) => r.value === role)?.label}</p>
        </div>
        {cfg.dataMode === 'preview' && <p className="mx-4 mb-3 bg-brass/25 px-3 py-2 text-[0.6875rem] text-white">Demo data in this browser only{' '}<button type="button" className="underline" onClick={async () => { if (confirm('Reset all demo data in this browser?')) await (await getApi()).resetDemo?.(); }}>Reset</button></p>}
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-5 lg:pb-6">
          {groups.map((g) => (
            <div key={g} className="flex gap-1 lg:block">
              <p className="hidden px-2 pb-1 text-[0.625rem] uppercase tracking-[0.16em] text-white/40 lg:block">{g}</p>
              {allowed.filter((r) => r.group === g).map((r) => (
                <a key={r.path} href={`#/${r.path}`} aria-current={route?.path === r.path ? 'page' : undefined} className={`flex items-center gap-2.5 whitespace-nowrap px-2 py-1.5 text-sm ${route?.path === r.path ? 'bg-white/10 text-white' : 'hover:text-white'}`}>
                  <r.icon className="size-4" aria-hidden /> {r.label}
                </a>
              ))}
            </div>
          ))}
          <div className="flex gap-1 lg:block lg:border-t lg:border-white/10 lg:pt-4">
            <p className="hidden truncate px-2 pb-2 text-xs text-white/50 lg:block">{session.email}</p>
            <button type="button" className="flex items-center gap-2.5 whitespace-nowrap px-2 py-1.5 text-sm hover:text-white" onClick={async () => { await (await getApi()).auth.signOut(); location.hash = ''; }}>
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </div>
        </nav>
      </aside>
      <main id="main" className="min-w-0 p-4 sm:p-6 lg:p-8">
        <Suspense fallback={<Loading />}>{view}</Suspense>
      </main>
      <Toaster />
    </div>
  );
}
