import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx } from '@/shared/lib/format';
import { Logo, LogoMark } from './Logo';
import { NAVIGATION, type NavItem } from './navigation';

const rowClass = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors';
const idle = 'text-slate-700 hover:bg-raised dark:text-slate-200';
const active = 'bg-nav-active text-nav-active-ink';

function NavRow({
  item,
  route,
  collapsed,
  onExpand,
}: {
  item: NavItem;
  route: string;
  collapsed: boolean;
  onExpand: () => void;
}) {
  const [open, setOpen] = useState(true);
  const Icon = item.icon;
  const containsRoute = item.children?.some((child) => child.route === route) ?? false;

  if (!item.children) {
    const current = item.route === route;
    return (
      <a
        href={`#/${item.route}`}
        aria-current={current ? 'page' : undefined}
        title={collapsed ? item.label : undefined}
        className={cx(rowClass, 'scroll-my-12', current ? active : idle, collapsed && 'justify-center')}
      >
        <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
        {collapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
      </a>
    );
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={!collapsed && open}
        title={collapsed ? item.label : undefined}
        onClick={() => {
          if (collapsed) {
            onExpand();
            setOpen(true);
          } else setOpen(!open);
        }}
        className={cx(rowClass, collapsed && containsRoute ? active : idle, collapsed && 'justify-center')}
      >
        <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
        {collapsed ? (
          <span className="sr-only">{item.label}</span>
        ) : (
          <>
            <span className="flex-1 truncate text-left">{item.label}</span>
            <ChevronDown className={cx('size-4 text-faint transition-transform', !open && '-rotate-90')} aria-hidden />
          </>
        )}
      </button>
      {open && !collapsed && (
        <ul className="mt-1 space-y-1">
          {item.children.map((child) => {
            const current = child.route === route;
            return (
              <li key={child.route}>
                <a
                  href={`#/${child.route}`}
                  aria-current={current ? 'page' : undefined}
                  className={cx('block scroll-my-12 truncate rounded-lg py-2 pr-3 pl-13 text-sm font-medium transition-colors', current ? active : idle)}
                >
                  {child.label}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Sidebar({
  route,
  collapsed,
  onCollapsedChange,
  mobileOpen,
  onMobileClose,
}: {
  route: string;
  collapsed: boolean;
  onCollapsedChange: (next: boolean) => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const narrow = collapsed && !mobileOpen;

  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [route]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onMobileClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onMobileClose]);

  const CollapseIcon = narrow ? PanelLeftOpen : PanelLeftClose;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-slate-950/60 lg:hidden" onClick={onMobileClose} aria-hidden />}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-line bg-surface lg:static lg:visible lg:translate-x-0',
          narrow ? 'w-18' : 'w-72',
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
        )}
      >
        <div
          className={cx(
            'flex h-17 shrink-0 items-center border-b border-line px-4',
            narrow ? 'justify-center' : 'justify-between',
          )}
        >
          {!narrow && <Logo />}
          <button
            type="button"
            onClick={() => (mobileOpen ? onMobileClose() : onCollapsedChange(!collapsed))}
            aria-label={mobileOpen ? 'Close menu' : narrow ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-md p-1 text-muted hover:bg-raised hover:text-ink"
          >
            <CollapseIcon className="size-5" strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        {narrow && (
          <div className="flex justify-center pt-3">
            <LogoMark className="size-7" />
          </div>
        )}
        <nav ref={navRef} aria-label="Main" className={cx('scroll-slim flex-1 overflow-y-auto pb-6', narrow ? 'px-2' : 'px-3')}>
          {NAVIGATION.map((section) => (
            <div key={section.title} className="pt-5 not-first:pt-6">
              {narrow ? (
                <hr className="mb-2 border-line" />
              ) : (
                <h2 className="px-3 pb-2 text-xs font-semibold tracking-wider text-faint uppercase">{section.title}</h2>
              )}
              <div className="space-y-1">
                {section.items.map((item) => (
                  <NavRow
                    key={item.label}
                    item={item}
                    route={route}
                    collapsed={narrow}
                    onExpand={() => onCollapsedChange(false)}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
