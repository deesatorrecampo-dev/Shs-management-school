import { ChangePasswordButton } from './FacultyLoginControls';
import { MyProfileButton } from './MyProfileButton';
import { resizeImageFileToDataUrl } from '../utils/image';
import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  Lock,
  LogOut,
  Menu,
  X,
  Home,
  ClipboardCheck,
  Pencil,
  CalendarDays,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { SchoolSeals } from './SchoolSeals';
import { FitText } from './FitText';
import { TermId } from '../types/school';

export interface NavChildItem {
  id: string;
  label: string;
  badge?: string | number;
  badgeTone?: 'default' | 'alert';
}

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeTone?: 'default' | 'alert';
  group?: string;
  children?: NavChildItem[];
  tabs?: boolean; // one sidebar button; the children show as tabs on the page
}

export interface HeaderNotification {
  id: string;
  title: string;
  detail: string;
  tone?: 'alert' | 'info' | 'warning';
  targetTab?: string;
}

interface AppShellProps {
  variant?: 'teacher' | 'learner';
  roleLabel: string;
  userName: string;
  userSubtext: string;
  userAvatarUrl?: string;
  onAvatarChange?: (dataUrl: string) => void;
  navItems: NavItem[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  breadcrumbSection: string;
  breadcrumbPage: string;
  showTermSelector?: boolean;
  headerAction?: React.ReactNode;
  notifications?: HeaderNotification[];
  children: React.ReactNode;
}

const MINI_STORAGE_KEY = 'gp72_mini';

function getInitials(name: string): string {
  const parts = name
    .replace(/,/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const AppShell: React.FC<AppShellProps> = ({
  variant = 'teacher',
  roleLabel,
  userName,
  userSubtext,
  userAvatarUrl,
  onAvatarChange,
  navItems,
  activeNav,
  onSelectNav,
  breadcrumbSection,
  breadcrumbPage,
  showTermSelector = true,
  headerAction,
  notifications = [],
  children,
}) => {
  const { state, activeTerm, setActiveTerm, signOut } = useSchool();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const seenKey = `gp_seen_${userName}`;
  const readSeen = (): string[] => {
    try { return JSON.parse(localStorage.getItem(seenKey) ?? '[]'); } catch { return []; }
  };
  const [seen, setSeen] = useState<string[]>(readSeen);
  // The name can load after the first render, so read the saved list again when it changes.
  useEffect(() => setSeen(readSeen()), [seenKey]);
  // Reminders for calendar activities that are on now or start within 7 days.
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA');
  const reminders: HeaderNotification[] = (state.depEdCalendar ?? [])
    .filter((x) => x.kind !== 'break' && x.endDate >= day(0) && x.startDate <= day(7))
    .sort((x, y) => x.startDate.localeCompare(y.startDate))
    .map((x) => ({
      id: `cal-${x.id}`,
      title: x.title,
      detail: x.startDate === x.endDate ? x.startDate : `${x.startDate} to ${x.endDate}`,
      tone: 'warning',
    }));
  const allNotifications = [...reminders, ...notifications];
  const noticeKeys = allNotifications.map((n) => `${n.id}|${n.title}`);
  const unseen = noticeKeys.filter((k) => !seen.includes(k)).length;
  const openBell = () => setBellOpen((v) => !v);
  // Everything shown while the panel is open counts as read, including items that arrive late.
  useEffect(() => {
    if (!bellOpen || unseen === 0) return;
    const next = [...new Set([...seen, ...noticeKeys])].slice(-300);
    setSeen(next);
    try { localStorage.setItem(seenKey, JSON.stringify(next)); } catch { /* storage blocked */ }
  }, [bellOpen, unseen]);
  const [mini, setMini] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MINI_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [openParents, setOpenParents] = useState<Record<string, boolean>>({});

  // Auto-expand any parent item or category group containing the currently active nav item
  useEffect(() => {
    const parent = navItems.find((item) => item.children?.some((c) => c.id === activeNav));
    if (parent) {
      setOpenParents((prev) => (prev[parent.id] ? prev : { ...prev, [parent.id]: true }));
      if (parent.group) {
        setCollapsedGroups((prev) =>
          prev[parent.group!] ? { ...prev, [parent.group!]: false } : prev
        );
      }
      return;
    }
    const direct = navItems.find((item) => item.id === activeNav);
    if (direct?.group) {
      setCollapsedGroups((prev) =>
        prev[direct.group!] ? { ...prev, [direct.group!]: false } : prev
      );
    }
  }, [activeNav, navItems]);

  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const toggleParent = (item: NavItem) => {
    if (!item.children || item.children.length === 0) {
      handleNavClick(item.id);
      return;
    }
    setOpenParents((prev) => {
      const nextOpen = !prev[item.id];
      return { ...prev, [item.id]: nextOpen };
    });
  };

  const toggleMini = () => {
    setMini((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MINI_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const selectedTermInfo = state.terms.find((t) => t.id === activeTerm);

  // Phones: the tall header scrolls away and a slim bar (menu, page, terms) takes its place.
  const headerRef = useRef<HTMLElement>(null);
  const [scrolledPast, setScrolledPast] = useState(false);
  useEffect(() => {
    const check = () => setScrolledPast((headerRef.current?.getBoundingClientRect().bottom ?? 1) <= 0);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, []);

  const handleNavClick = (id: string) => {
    onSelectNav(id);
    setMobileOpen(false);
  };

  // Group nav items preserving original order
  const grouped = navItems.reduce<Array<{ group: string; items: NavItem[] }>>((acc, item) => {
    const groupName = item.group ?? 'Workspace';
    const last = acc[acc.length - 1];
    if (last && last.group === groupName) {
      last.items.push(item);
    } else {
      acc.push({ group: groupName, items: [item] });
    }
    return acc;
  }, []);

  const isTeacherShell = variant === 'teacher';

  const tabSet = navItems.find((i) => i.tabs && i.children?.some((c) => c.id === activeNav));

  // Mobile bottom bar. Teachers get Home, Record, Grades, Schedule and Menu.
  const allNav = navItems.flatMap((i) => [i, ...(i.children ?? [])]);
  const teacherDock = isTeacherShell
    ? ([['dashboard', 'Home'], ['record', 'Record'], ['post', 'Grades'], ['schedule', 'Schedule']] as const).flatMap(([id, label]) => {
        const item = allNav.find((i) => i.id === id);
        const icon = id === 'dashboard' ? Home : id === 'record' ? ClipboardCheck : id === 'post' ? Pencil : CalendarDays;
        return item ? [{ id, label, icon, badge: item.badge }] : [];
      })
    : [];
  const hasTeacherDock = teacherDock.some((i) => i.id === 'dashboard');
  const showDock = variant === 'learner' || hasTeacherDock;
  const dock = variant === 'learner'
    ? navItems.slice(0, 5).map((i) => ({ id: i.id, label: i.label.split(' ')[0], icon: i.icon, badge: i.badge }))
    : [...teacherDock, { id: 'menu', label: 'Menu', icon: Menu, badge: undefined }];
  const sidebarWidthClass = isTeacherShell
    ? mini
      ? 'lg:w-[92px]'
      : 'lg:w-[292px]'
    : 'lg:w-[280px]';
  const mainPadClass = isTeacherShell
    ? mini
      ? 'lg:pl-[92px]'
      : 'lg:pl-[292px]'
    : 'lg:pl-[280px]';

  const renderTeacherSidebarContent = (isMobileDrawer = false) => {
    const collapsed = isTeacherShell && mini && !isMobileDrawer;
    return (
      <div className="gp-sidebar-surface flex h-full flex-col">
        {/* Collapse toggle (desktop) or Close (mobile) */}
        <div className="flex items-center justify-between px-3.5 pt-4 pb-2">
          {isMobileDrawer ? (
            <div className="flex items-center justify-between w-full">
              <span className="text-[13px] font-extrabold tracking-[0.12em] uppercase text-[#14308f]">
                Navigation
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-xl border border-white/90 bg-white/80 p-1.5 text-[#0f2748] shadow-sm"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={toggleMini}
              title={collapsed ? 'Expand menu' : 'Collapse menu'}
              className={`flex items-center gap-2 rounded-2xl border border-white/95 bg-gradient-to-b from-white to-[#eef3fb] text-xs font-extrabold text-[#14366f] shadow-[0_2px_6px_rgba(15,39,72,0.1)] transition-all hover:brightness-105 ${
                collapsed ? 'w-full justify-center py-2.5' : 'w-full px-3.5 py-2'
              }`}
            >
              <ChevronLeft
                className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                  collapsed ? 'rotate-180' : ''
                }`}
              />
              {!collapsed && <span>Collapse menu</span>}
            </button>
          )}
        </div>

        {/* Grouped Collapsible Navigation */}
        <nav
          className="flex-1 space-y-3 overflow-y-auto px-3 py-2"
          aria-label="Workspace navigation"
        >
          {grouped.map((section) => {
            const isGroupCollapsed = !collapsed && Boolean(collapsedGroups[section.group]);
            const showGroupHeader = !collapsed && grouped.length > 1;
            return (
              <div key={section.group}>
                {showGroupHeader && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(section.group)}
                    aria-expanded={!isGroupCollapsed}
                    className="mb-1.5 flex w-full items-center justify-between rounded-lg px-2 py-1 text-[13px] font-extrabold tracking-[0.12em] uppercase text-[#4d6282] transition-colors hover:bg-white/50 hover:text-[#14308f]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d9a21b]" />
                      <span className="truncate">{section.group}</span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#6e81a0] transition-transform duration-200 ${
                        isGroupCollapsed ? '-rotate-90' : ''
                      }`}
                    />
                  </button>
                )}

                {!isGroupCollapsed && (
                  <div className="space-y-1">
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const hasChildren = !item.tabs && Boolean(item.children && item.children.length > 0);
                      const childActive = hasChildren
                        ? item.children!.some((c) => c.id === activeNav)
                        : false;
                      const isActive = item.tabs ? Boolean(item.children?.some((c) => c.id === activeNav)) : item.id === activeNav;
                      const isParentOpen = hasChildren && Boolean(openParents[item.id]);

                      return (
                        <div key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              if (hasChildren) {
                                if (collapsed && item.children?.[0]) {
                                  handleNavClick(item.children[0].id);
                                } else {
                                  toggleParent(item);
                                }
                              } else {
                                handleNavClick(item.tabs && item.children?.[0] ? item.children[0].id : item.id);
                              }
                            }}
                            aria-expanded={hasChildren ? isParentOpen : undefined}
                            title={collapsed ? item.label : undefined}
                            className={`gp-nav-item flex w-full items-center rounded-2xl transition-all ${
                              collapsed
                                ? 'justify-center p-2'
                                : 'justify-between gap-2 px-2.5 py-2 text-left'
                            } ${
                              isActive
                                ? 'gp-nav-active'
                                : childActive
                                ? 'bg-white/85 text-[#14308f] shadow-sm ring-1 ring-[#d8e3f4]'
                                : 'text-[#14325e] hover:bg-white/65 hover:shadow-sm'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span className="gp-icon-tile relative">
                                <Icon className="h-5 w-5" />
                                {collapsed && item.badgeTone === 'alert' && item.badge !== undefined && (
                                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white shadow-sm">
                                    {item.badge}
                                  </span>
                                )}
                              </span>
                              {!collapsed && (
                                <span className="truncate text-base font-bold">
                                  {item.label}
                                </span>
                              )}
                            </span>
                            {!collapsed && (
                              <span className="flex items-center gap-1.5 shrink-0">
                                {item.badge !== undefined && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 font-mono text-[13px] font-extrabold tabular-nums ${
                                      item.badgeTone === 'alert'
                                        ? 'bg-rose-600 text-white shadow-sm'
                                        : isActive
                                        ? 'bg-white/20 text-[#fae28c]'
                                        : 'bg-white/85 text-[#14308f] shadow-sm'
                                    }`}
                                  >
                                    {item.badge}
                                  </span>
                                )}
                                {hasChildren && (
                                  <ChevronDown
                                    className={`h-3.5 w-3.5 text-[#5a6a86] transition-transform duration-200 ${
                                      isParentOpen ? 'rotate-180' : ''
                                    }`}
                                  />
                                )}
                              </span>
                            )}
                          </button>

                          {/* Nested Sub-Items */}
                          {!collapsed && hasChildren && isParentOpen && (
                            <div className="mt-1 ml-6 space-y-0.5 border-l-2 border-[#d4e0f2] pl-2.5 pb-1">
                              {item.children!.map((child) => {
                                const cActive = child.id === activeNav;
                                return (
                                  <button
                                    key={child.id}
                                    type="button"
                                    onClick={() => handleNavClick(child.id)}
                                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[15px] transition-all ${
                                      cActive
                                        ? 'bg-[#0f2748] font-bold text-[#fae28c] shadow-sm'
                                        : 'font-semibold text-[#2d4870] hover:bg-white/80 hover:text-[#14308f]'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                          cActive ? 'bg-[#e8b93a]' : 'bg-[#a4b8d8]'
                                        }`}
                                      />
                                      <span className="truncate">{child.label}</span>
                                    </span>
                                    {child.badge !== undefined && (
                                      <span
                                        className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                                          child.badgeTone === 'alert'
                                            ? 'bg-rose-600 text-white'
                                            : cActive
                                            ? 'bg-white/15 text-white'
                                            : 'bg-white/80 text-[#14308f]'
                                        }`}
                                      >
                                        {child.badge}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom school stamp & Sign out */}
        <div className="border-t border-white/70 p-3">
          {!collapsed && (
            <div className="mb-2.5 rounded-2xl border border-white/90 bg-white/70 px-3 py-2.5 text-center shadow-sm">
              <div className="text-[13px] font-extrabold text-[#14308f]">
                {roleLabel}
              </div>
              <div className="truncate text-[13px] text-[#5a6a86]">
                S.Y. {state.meta.schoolYear} · School ID {state.meta.schoolId}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={signOut}
            title="Sign out"
            className="gp-btn-line flex w-full items-center justify-center gap-2 rounded-full py-2 text-xs font-bold"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </div>
    );
  };

  const renderLearnerSidebarContent = (isMobileDrawer = false) => (
    <div className="flex h-full flex-col border-r border-[#dde3ee] bg-white">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] font-extrabold tracking-[0.12em] uppercase text-[#c2570c]">
              {roleLabel}
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-[#0f2748]">
              {userName}
            </div>
            <div className="text-xs text-[#5a6a86]">{userSubtext}</div>
          </div>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-xl border border-[#dde3ee] p-1.5 text-[#0f2748]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <nav
        className="flex-1 space-y-1.5 overflow-y-auto px-3.5 py-2"
        aria-label="Learner navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeNav;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`gp-nav-item flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-base font-bold transition-all ${
                isActive
                  ? 'gp-lp-active'
                  : 'text-[#334b6b] hover:bg-[#f4f6fa] hover:text-[#0f2748]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={`gp-icon-tile flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    isActive
                      ? 'bg-[#0f2748]/10 text-[#0f2748]'
                      : 'bg-[#f4f6fa] text-[#14308f]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[13px] font-extrabold tabular-nums ${
                    item.badgeTone === 'alert'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : isActive
                      ? 'bg-[#0f2748] text-[#fae28c]'
                      : 'bg-[#fff2e8] text-[#c2570c]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[#e5ecf5] p-3.5">
        <button
          type="button"
          onClick={signOut}
          className="gp-btn-line flex w-full items-center justify-center gap-2 rounded-full py-2 text-xs font-bold"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f6fa]">
      {/* Sticky Official Institutional Top Header Bar (matches .lp-top / .gpa-top) */}
      <header ref={headerRef} className={`no-print sticky top-0 ${isTeacherShell ? 'max-sm:relative ' : ''}[@media(max-height:500px)]:relative z-30 border-b border-[#dde3ee] bg-white/95 backdrop-blur-md shadow-[0_2px_12px_rgba(15,39,72,0.04)]`}>
        <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 px-2 py-2 min-h-[80px] sm:gap-x-3 sm:min-h-[92px] sm:px-6">
          {/* Left: Mobile toggle + 3 Official Seals + Brand Byline */}
          <div className={`flex items-center gap-1 sm:gap-3 shrink-0 ${isTeacherShell ? 'max-sm:contents' : ''}`}>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              hidden={showDock}
              className="rounded-xl border border-[#d5deee] bg-white p-2 text-[#0f2748] shadow-sm hover:bg-[#f4f6fa] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className={`shrink-0 max-sm:[&>div]:gap-1 ${isTeacherShell ? `max-sm:order-2 max-sm:flex max-sm:min-w-0 max-sm:flex-1 ${showDock ? 'max-sm:justify-start' : 'max-sm:justify-center max-sm:min-[380px]:pl-10'}` : ''}`}>
              <SchoolSeals order="header" size="sm" />
            </div>

          </div>

          {/* Brand: its own full-width row below the seals, beside them on wide screens */}
          <div className={`order-last w-full min-w-0 leading-tight text-[#14308f] ${isTeacherShell ? 'max-sm:text-center' : ''} xl:order-none xl:w-auto xl:flex-1 xl:border-l xl:border-[#d5deee] xl:pl-3`}>
            <FitText max={22} className="font-display font-extrabold tracking-tight">
              GRADEPOINT
              <span className={`text-[0.62em] font-semibold tracking-normal text-[#5a6a86] ${isTeacherShell ? 'max-sm:hidden' : ''}`}> / Senior High School Department</span>
            </FitText>
            <FitText max={15} className="font-extrabold">{state.meta.name.toUpperCase()}</FitText>
            {isTeacherShell && <div className="text-xs font-semibold text-[#5a6a86] sm:hidden">Senior High School Department</div>}
          </div>

          {/* Right: Term Selector + User Avatar Chip + Sign Out */}
          <div className={`flex items-center gap-1 sm:gap-2.5 shrink-0 ${isTeacherShell ? 'max-sm:order-3' : ''}`}>
            {showTermSelector && (
              <div
                className="hidden items-center gap-0.5 rounded-full border border-[#d9e3f0] bg-[#f4f6fa] p-1 lg:flex"
                role="tablist"
                aria-label="Term selector"
              >
                {state.terms.map((t) => {
                  const active = t.id === activeTerm;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTerm(t.id as TermId)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap transition-all ${
                        active
                          ? 'bg-[#0f2748] text-white shadow-sm'
                          : 'text-[#5a6a86] hover:text-[#0f2748]'
                      }`}
                    >
                      {t.shortLabel}
                      {t.locked && (
                        <Lock
                          className={`h-2.5 w-2.5 ${active ? 'text-[#f6dc82]' : 'text-amber-700'}`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Notification Bell Icon with Red Unread Badge */}
            <div className="relative">
              <button
                type="button"
                onClick={openBell}
                aria-label="Open notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#d9e3f0] bg-[#f8fafd] text-[#0f2748] transition-colors hover:bg-[#eef4ff]"
              >
                <Bell className="h-4 w-4" />
                {unseen > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white shadow-sm">
                    {unseen > 99 ? '99+' : unseen}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setBellOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="fixed inset-x-2 top-16 z-50 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 rounded-2xl border border-[#d5deee] bg-white shadow-2xl">
                    <div className="flex items-center justify-between border-b border-[#e5ecf5] bg-[#f4f7fc] px-4 py-2.5">
                      <span className="text-xs font-extrabold text-[#0f2748]">
                        Notifications ({allNotifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setBellOpen(false)}
                        className="text-[11px] font-bold text-[#5a6a86] hover:text-[#0f2748]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="max-h-[60dvh] divide-y divide-[#eef2f8] overflow-y-auto sm:max-h-80">
                      {allNotifications.length === 0 ? (
                        <div className="px-4 py-6 text-center text-xs text-[#5a6a86]">
                          You’re all caught up! No new notifications.
                        </div>
                      ) : (
                        allNotifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              if (n.targetTab) handleNavClick(n.targetTab);
                              setBellOpen(false);
                            }}
                            className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[#f5f9ff]"
                          >
                            <span
                              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                                n.tone === 'alert'
                                  ? 'bg-rose-600'
                                  : n.tone === 'warning'
                                  ? 'bg-amber-500'
                                  : 'bg-[#1d4ed8]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="break-words text-xs font-extrabold text-[#0f2748]">{n.title}</div>
                              <div className="mt-0.5 text-[11px] text-[#5a6a86]">{n.detail}</div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen(!accountOpen)}
                aria-label="Open account menu"
                aria-expanded={accountOpen}
                className="flex items-center gap-2.5 rounded-full border border-[#e3eaf4] bg-[#f8fafd] p-1 sm:pr-4"
              >
                {userAvatarUrl ? (
                  <img src={userAvatarUrl} alt="" className={`h-10 w-10 shrink-0 rounded-full object-cover shadow-sm sm:h-11 sm:w-11 ${isTeacherShell ? 'max-sm:h-7 max-sm:w-7' : ''}`} />
                ) : (
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#234a82] to-[#0f2748] text-sm font-extrabold text-[#fae28c] sm:h-11 sm:w-11 ${isTeacherShell ? 'max-sm:h-7 max-sm:w-7 max-sm:text-xs' : ''}`}>
                    {getInitials(userName)}
                  </span>
                )}
                <span className="hidden max-w-[180px] truncate text-sm font-bold text-[#0f2748] sm:block">{userName}</span>
              </button>
              {accountOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setAccountOpen(false)} aria-hidden="true" />
                  <div className="absolute right-0 z-50 mt-2 w-64 max-w-[90vw] space-y-2 rounded-2xl border border-[#d5deee] bg-white p-3 shadow-2xl">
                    <div>
                      <div className="text-sm font-extrabold text-[#0f2748]">{userName}</div>
                      <div className="text-xs text-[#5a6a86]">{userSubtext}</div>
                    </div>
                    {onAvatarChange && (
                      <label className="gp-btn-line block cursor-pointer rounded-full px-3.5 py-2 text-center text-xs font-bold">
                        Change profile photo
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file?.type.startsWith('image/'))
                              resizeImageFileToDataUrl(file, onAvatarChange, () => alert('Could not load that image.'));
                          }}
                        />
                      </label>
                    )}
                    <div className="[&>button]:w-full">
                      <MyProfileButton />
            <ChangePasswordButton />
                    </div>
                    <button type="button" onClick={signOut} className="gp-btn-line flex w-full items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold">
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {isTeacherShell && scrolledPast && (
        <div className="no-print fixed inset-x-0 top-0 z-30 flex items-center gap-2 border-b border-[#dde3ee] bg-white/95 px-3 py-2 shadow-sm backdrop-blur-md sm:hidden">
          <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation menu" hidden={showDock}
            className="rounded-xl border border-[#d5deee] bg-white p-2 text-[#0f2748]">
            <Menu className="h-4 w-4" />
          </button>
          <span className="min-w-0 flex-1 truncate font-display text-sm font-extrabold text-[#0f2748]">{breadcrumbPage}</span>
          {showTermSelector && (
            <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-[#d9e3f0] bg-white p-0.5" role="tablist" aria-label="Term selector">
              {state.terms.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={t.id === activeTerm} onClick={() => setActiveTerm(t.id as TermId)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${t.id === activeTerm ? 'bg-[#0f2748] text-white' : 'text-[#5a6a86]'}`}>
                  {t.shortLabel}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Body Layout: Fixed Sidebar + Main Content */}
      <div className="relative flex">
        {/* Desktop Sidebar */}
        <aside
          className={`no-print hidden lg:fixed lg:top-[85px] lg:bottom-0 lg:left-0 lg:z-20 lg:block transition-[width] duration-200 ${sidebarWidthClass}`}
        >
          {isTeacherShell
            ? renderTeacherSidebarContent(false)
            : renderLearnerSidebarContent(false)}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-[#06142a]/55 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 w-[274px] max-w-[84vw] shadow-2xl">
              {isTeacherShell
                ? renderTeacherSidebarContent(true)
                : renderLearnerSidebarContent(true)}
            </div>
          </div>
        )}

        {/* Main Scroll Area */}
        <div
          className={`flex min-h-[calc(100vh-85px)] w-full min-w-0 flex-1 flex-col transition-[padding] duration-200 ${mainPadClass}`}
        >
          {/* Compact Page Context Bar (breadcrumbs + mobile term pills + contextual CTA) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ecf5] bg-[#f8fafd]/80 px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="hidden font-semibold text-[#5a6a86] sm:inline whitespace-nowrap">
                {breadcrumbSection}
              </span>
              <span className="hidden text-[#b7c4d9] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-display font-extrabold text-[#0f2748]">
                {breadcrumbPage}
              </span>
              {showTermSelector && selectedTermInfo?.locked && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap">
                  <Lock className="h-3 w-3" />
                  {selectedTermInfo.shortLabel} Locked
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {showTermSelector && (
                <div
                  className="flex items-center gap-0.5 rounded-full border border-[#d9e3f0] bg-white p-0.5 md:hidden"
                  role="tablist"
                  aria-label="Term selector mobile"
                >
                  {state.terms.map((t) => {
                    const active = t.id === activeTerm;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTerm(t.id as TermId)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          active ? 'bg-[#0f2748] text-white' : 'text-[#5a6a86]'
                        }`}
                      >
                        {t.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}
              {headerAction}
            </div>
          </div>

          <main
            className={`flex-1 px-4 py-5 sm:px-6 lg:px-8 ${
              showDock ? 'pb-28 lg:pb-8' : 'pb-10'
            }`}
          >
            <div className="mx-auto max-w-[1280px]">
              {tabSet && (
                <div role="tablist" aria-label={tabSet.label} className="no-print mb-4 flex flex-wrap gap-2">
                  {tabSet.children!.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={c.id === activeNav}
                      onClick={() => handleNavClick(c.id)}
                      className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold ${c.id === activeNav ? 'gp-btn-navy' : 'gp-btn-line'}`}
                    >
                      {c.label}
                      {c.badge !== undefined && (
                        <span className={`rounded-full px-1.5 text-[10px] ${c.badgeTone === 'alert' ? 'bg-rose-600 text-white' : 'bg-white/80 text-[#14305f]'}`}>{c.badge}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Learner Portal Floating Mobile Bottom Nav (#gpBN style) */}
      {showDock && (
        <nav
          aria-label="Mobile navigation"
          className="no-print fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-[22px] border border-white/90 bg-white/95 px-2 py-2 shadow-[0_12px_30px_rgba(15,39,72,0.18)] backdrop-blur-md lg:hidden"
        >
          {dock.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeNav;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => (item.id === 'menu' ? setMobileOpen(true) : handleNavClick(item.id))}
                className={`relative flex flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[10.5px] font-bold transition-all ${
                  isActive
                    ? 'gp-lp-active -translate-y-1'
                    : 'text-[#5a6a86] hover:text-[#0f2748]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate max-w-[78px]">{item.label}</span>
                {item.badge !== undefined && Number(item.badge) > 0 && !isActive && (
                  <span className="absolute top-1 right-3 h-2 w-2 rounded-full bg-[#c2570c]" />
                )}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};
