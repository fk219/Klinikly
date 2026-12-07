import { useCallback, useEffect, useRef, type FC } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  Clock,
  LayoutDashboard,
  LogOut,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';

const GROUPS = [
  {
    label: 'Care',
    items: [
      { to: '/dashboard', icon: LayoutDashboard, label: 'Overview', end: true },
      { to: '/appointments', icon: Calendar, label: 'Appointments' },
    ],
  },
  {
    label: 'Directory',
    items: [
      { to: '/doctors', icon: Users, label: 'Doctors' },
      { to: '/availability', icon: CalendarClock, label: 'Availability' },
    ],
  },
];

const initials = (name?: string) =>
  (name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'KL';

export const Sidebar: FC<{ isOpen: boolean; setIsOpen: (open: boolean) => void }> = ({
  isOpen,
  setIsOpen,
}) => {
  const { user, logout } = useAuth();
  const closeRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setIsOpen(false);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('[aria-controls="hospital-navigation"]')?.focus();
    });
  }, [setIsOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, close]);

  return (
    <>
      {isOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-[#08100d]/60 lg:hidden"
          aria-label="Close navigation"
          onClick={close}
        />
      )}

      <aside
        id="hospital-navigation"
        aria-label="Hospital portal"
        className={`
          portal-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-canvas/10
          transition-transform duration-300 ease-out
          lg:static lg:z-auto lg:h-[calc(100dvh-1.5rem)] lg:w-[244px] lg:translate-x-0
          lg:rounded-[28px] lg:border lg:border-canvas/10 lg:shadow-[0_30px_80px_-40px_rgba(0,0,0,0.55)]
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          ${isOpen ? '' : 'invisible lg:visible'}
        `}
      >
        <div className="flex h-[72px] shrink-0 items-center justify-between gap-2 border-b border-canvas/10 px-4">
          <NavLink
            to="/dashboard"
            className="flex items-center gap-2.5"
            onClick={close}
            aria-label="Klinikly hospital portal"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-coral text-ink shadow-[0_10px_24px_-14px_rgba(194,106,74,0.9)]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-serif text-[19px] leading-none tracking-[-0.01em] text-canvas">
                Klinikly
              </span>
              <span className="mt-1.5 block font-mono text-[9px] uppercase tracking-[0.16em] text-canvas/50">
                Hospital portal
              </span>
            </span>
          </NavLink>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            className="rounded-full p-2 text-canvas/55 transition-colors hover:bg-canvas/5 hover:text-canvas lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Hospital portal">
          {GROUPS.map((group) => (
            <div key={group.label} className="mb-6 last:mb-0">
              <p className="px-3 pb-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-canvas/35">
                {group.label}
              </p>
              <ul className="space-y-1">
                {group.items.map(({ to, icon: Icon, label, end }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={end}
                      onClick={close}
                      className={({ isActive }: { isActive: boolean }) =>
                        `group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                          isActive
                            ? 'bg-sage font-semibold text-ink shadow-[0_12px_30px_-20px_rgba(0,0,0,0.8)]'
                            : 'text-canvas/60 hover:bg-canvas/5 hover:text-canvas'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-canvas/10 px-3 py-4">
          <div className="mb-2 flex items-center gap-3 rounded-xl px-3 py-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-canvas/10 text-[10px] font-semibold text-canvas">
              {initials(user?.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-canvas">
                {user?.name || 'Hospital admin'}
              </p>
              <p className="truncate text-[11px] text-canvas/55">
                {user?.email || 'Hospital account'}
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-coral/30 bg-coral/10 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-coral">
              Admin
            </span>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign out"
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-canvas/60 transition-colors hover:bg-canvas/5 hover:text-coral"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
};
