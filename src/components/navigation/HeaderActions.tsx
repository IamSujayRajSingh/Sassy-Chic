import { useStore } from '@nanostores/react';
import { Heart, Search, ShoppingBag, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { $cartCount } from '../../stores/cart';
import { $wishlistCount } from '../../stores/wishlist';
import SearchBox from './SearchBox';
import MoreMenu from './MoreMenu';

const countLabel = (label: string, n: number) => `${label}, ${n} ${n === 1 ? 'item' : 'items'}`;

function Count({ n }: { n: number }) {
  return (
    <>
      {n > 0 && (
        <span aria-hidden className="absolute -right-1.5 -top-1 min-w-4 h-4 px-1 rounded-full bg-ink text-white text-[0.625rem] font-semibold leading-4 text-center">
          {n > 99 ? '99+' : n}
        </span>
      )}
    </>
  );
}

/** Right side of the header: search, account, wishlist, bag (client change #1). */
export default function HeaderActions() {
  const [mounted, setMounted] = useState(false);
  const cart = useStore($cartCount);
  const wish = useStore($wishlistCount);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => setMounted(true), []);
  const c = mounted ? cart : 0;
  const w = mounted ? wish : 0;
  const icon = 'size-[1.2rem]';

  return (
    <div className="flex items-center gap-3 sm:gap-4">
      <div className="hidden lg:block">
        <SearchBox />
      </div>
      <button type="button" className="lg:hidden p-1.5" aria-label="Search" aria-expanded={searchOpen} onClick={() => setSearchOpen((v) => !v)}>
        <Search className={icon} strokeWidth={1.5} />
      </button>
      <a href="/account" className="p-1.5 inline-flex items-center gap-2 text-ink" aria-label="My account">
        <User className={icon} strokeWidth={1.5} aria-hidden />
        <span className="hidden xl:inline text-[0.8125rem]">Account</span>
      </a>
      <a href="/wishlist" className="relative p-1.5 hidden sm:inline-flex" aria-label={countLabel('Wishlist', w)}>
        <Heart className={icon} strokeWidth={1.5} aria-hidden />
        <Count n={w} />
      </a>
      <a href="/cart" className="relative p-1.5 inline-flex" aria-label={countLabel('Shopping bag', c)}>
        <ShoppingBag className={icon} strokeWidth={1.5} aria-hidden />
        <Count n={c} />
      </a>
      <MoreMenu />
      {/* Rendered at the end of <body>, so `top` (the header's bottom edge on screen) is measured from the viewport,
          not from the header, whose backdrop blur would otherwise be the box this "fixed" panel is placed in. */}
      {searchOpen && createPortal(
        <div className="lg:hidden fixed inset-x-0 top-[var(--sc-mobile-search-top,64px)] z-50 bg-white border-b border-line px-4 py-3 shadow-sm" style={{ top: (document.querySelector('[data-header]') as HTMLElement | null)?.getBoundingClientRect().bottom ?? 64 }}>
          <SearchBox variant="panel" autoFocus onClose={() => setSearchOpen(false)} />
        </div>,
        document.body,
      )}
    </div>
  );
}
