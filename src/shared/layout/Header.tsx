import { Menu, Moon, Sun } from 'lucide-react';
import { Pill } from '@/shared/components/ui';
import { useTheme } from '@/shared/hooks';
import { trailFor } from './navigation';

export function Header({
  route,
  user,
  onMenu,
  onSignOut,
}: {
  route: string;
  user: { name: string; email: string };
  onMenu: () => void;
  onSignOut: () => void;
}) {
  const { dark, toggle } = useTheme();
  const trail = trailFor(route);
  const ThemeIcon = dark ? Moon : Sun;

  return (
    <header className="flex min-h-24 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 py-3 sm:px-5.5">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open menu"
          className="rounded-md p-1.5 text-muted hover:bg-raised lg:hidden"
        >
          <Menu className="size-5" aria-hidden />
        </button>
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="truncate text-sm">
            <a href="#/dashboard" className="text-muted hover:text-ink">
              Home
            </a>
            {trail.map((label, index) => (
              <span key={label}>
                <span className="px-1.5 text-faint">/</span>
                <span className={index === trail.length - 1 ? 'font-semibold text-ink' : 'text-muted'}>{label}</span>
              </span>
            ))}
          </nav>
          <div className="mt-1 flex min-w-0 items-center gap-3">
            <h1 className="truncate text-2xl font-bold text-ink">{trail.at(-1)}</h1>
            <Pill tone="amber" className="hidden shrink-0 sm:inline-flex">
              Demo, fictional data
            </Pill>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-start gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="grid size-10 place-items-center rounded-xl border border-line bg-raised text-muted hover:text-ink dark:border-slate-700"
        >
          <ThemeIcon className="size-4.5" aria-hidden />
        </button>
        <div className="text-right">
          <p className="text-sm font-semibold text-ink">{user.name}</p>
          <p className="hidden text-xs tracking-wide text-faint uppercase sm:block">{user.email}</p>
          <p className="mt-1.5 flex items-center justify-end gap-3 text-xs">
            <a href="#/czeth" className="font-semibold text-link hover:underline">
              View Profile
            </a>
            <span className="h-3 w-px bg-slate-300 dark:bg-slate-700" aria-hidden />
            <button type="button" onClick={onSignOut} className="text-muted hover:text-ink">
              Sign Out
            </button>
          </p>
        </div>
      </div>
    </header>
  );
}
