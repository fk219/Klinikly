import type { FC } from 'react';
import { useLocation } from 'react-router-dom';
import { ExternalLink, Menu } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';

const TITLES: Array<[string, string]> = [
  ['/dashboard', 'Overview'],
  ['/doctors', 'Doctors'],
  ['/availability', 'Availability'],
  ['/appointments', 'Appointments'],
];

const initials = (name?: string) =>
  (name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'KL';

export const Header: FC<{ onMenu: () => void; sidebarOpen: boolean }> = ({
  onMenu,
  sidebarOpen,
}) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const title = TITLES.find(([path]) => pathname.startsWith(path))?.[1] || 'Overview';

  return (
    <header className="admin-topbar sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] px-4 lg:px-7">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenu}
          aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={sidebarOpen}
          aria-controls="hospital-navigation"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--muted)] transition-colors hover:bg-[var(--stone)] hover:text-[var(--ink)] lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <p className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)] sm:text-base">
          {title}
        </p>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <a
          href="https://klinikly.furqankhan.dev"
          target="_blank"
          rel="noreferrer"
          className="hidden items-center gap-2 rounded-xl px-3 py-2 text-[12px] text-[var(--muted)] transition-colors hover:bg-[var(--stone)] hover:text-[var(--ink)] sm:inline-flex"
        >
          Hospital site
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>

        <div className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--stone)] p-1 pr-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--pine)] font-mono text-[11px] font-semibold text-[var(--canvas)]">
            {initials(user?.name)}
          </span>
          <span className="hidden max-w-[12rem] truncate text-[13px] font-medium text-[var(--ink)] sm:inline">
            {user?.name || 'Hospital admin'}
          </span>
        </div>
      </div>
    </header>
  );
};
