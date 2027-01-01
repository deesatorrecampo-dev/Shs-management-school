import React from 'react';

type Icon = React.ComponentType<{ className?: string }>;
export interface DockItem { id: string; label: string; icon: Icon; badge?: number | string }

const solid = (children: React.ReactNode): Icon => ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">{children}</svg>
);

const HomeSolid = solid(<path d="M11 2.6a1.6 1.6 0 0 1 2 0l8 6.5c.6.5 1 1.2 1 2V20a2 2 0 0 1-2 2h-4.5v-5.5a1.5 1.5 0 0 0-1.5-1.5h-4a1.5 1.5 0 0 0-1.5 1.5V22H4a2 2 0 0 1-2-2v-8.900c0-.8.4-1.500 1-2z" />);
const CalendarSolid = solid(<path fillRule="evenodd" d="M8 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h1a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1V3a1 1 0 0 1 1-1M5 9.500V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.500zm2 2.500h3v3H7zm7 0h3v3h-3z" />);
const ClipboardSolid = solid(<path fillRule="evenodd" d="M9 2h6a1 1 0 0 1 1 1h2a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2a1 1 0 0 1 1-1m0 3h6V4H9zm7.700 6.700-1.400-1.400-4.300 4.300-2.300-2.300-1.400 1.400 3.700 3.700z" />);
const PencilSolid = solid(<path d="M16.500 2.900a2.100 2.100 0 0 1 3 0l1.600 1.600a2.100 2.100 0 0 1 0 3L19.700 8.900 15.100 4.300zM13.700 5.700l4.600 4.600L8 20.600 2.500 21.500 3.400 16z" />);
const MenuSolid = solid(<><rect x="3" y="4" width="18" height="4" rx="2" /><rect x="3" y="10" width="18" height="4" rx="2" /><rect x="3" y="16" width="18" height="4" rx="2" /></>);
const GradesSolid = solid(<><rect x="3" y="12" width="5" height="10" rx="1.500" /><rect x="9.500" y="7" width="5" height="15" rx="1.500" /><rect x="16" y="2" width="5" height="20" rx="1.500" /></>);
const BookSolid = solid(<path d="M2 4.500C5 3 8.500 3 11 5v16c-2.500-1.700-6-1.800-9-.500zm20 0C19 3 15.500 3 13 5v16c2.500-1.700 6-1.800 9-.500z" />);
const UserSolid = solid(<><circle cx="12" cy="7" r="5" /><path d="M3 20c0-4 4-6.500 9-6.500s9 2.500 9 6.500a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2" /></>);

const ICONS: Record<string, Icon> = {
  dashboard: HomeSolid, home: HomeSolid, record: ClipboardSolid, post: PencilSolid, schedule: CalendarSolid,
  calendar: CalendarSolid, menu: MenuSolid, grades: GradesSolid, scores: BookSolid, profile: UserSolid,
};

export const MobileDock: React.FC<{ items: DockItem[]; activeId: string; onSelect: (id: string) => void }> = ({ items, activeId, onSelect }) => (
  <nav
    aria-label="Mobile navigation"
    className="no-print fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around rounded-t-[22px] border-t border-[#e5ecf5] bg-white px-1 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(15,39,72,0.08)] lg:hidden"
  >
    {items.map((item) => {
      const Icon = ICONS[item.id] ?? item.icon;
      const isActive = item.id === activeId;
      return (
        <button
          key={item.id}
          type="button"
          aria-current={isActive ? 'page' : undefined}
          onClick={() => onSelect(item.id)}
          className={`flex flex-1 flex-col items-center gap-1 py-1 text-[11px] ${isActive ? 'font-bold text-[#1d4ed8]' : 'font-medium text-[#64748b]'}`}
        >
          <span className="relative">
            <Icon className="h-6 w-6" />
            {item.badge !== undefined && Number(item.badge) > 0 && !isActive && (
              <span className="absolute -top-0.5 -right-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#dc2626]" />
            )}
          </span>
          <span className="truncate max-w-[78px]">{item.label}</span>
        </button>
      );
    })}
  </nav>
);
