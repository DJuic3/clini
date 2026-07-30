'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  NAV_SECTIONS,
  ROLE_LABELS,
  getVisibleNavItems,
  type AuthUser,
  type NavItem,
  type RoleCode,
} from '@clini_voice_ai/shared';

const ICONS: Record<string, string> = {
  profile: '◍',
  dashboard: '▣',
  encounters: '◎',
  referrals: '➜',
  incidents: '⚠',
  children: '◌',
  baby: '♡',
  diseases: '✚',
  outbreaks: '⇪',
  mothers: '♀',
  reports: '▤',
  monitoring: '◔',
  notifications: '!',
  chat: '✉',
  protocols: '☰',
  voice: '◉',
  ai: '✦',
  users: '☺',
  roles: '⚙',
  facilities: '⌂',
  wards: '◫',
  models: '◈',
  audit: '◷',
  banners: '▣',
  campaigns: '⚑',
  careTips: '♡',
  settings: '◇',
};

function groupBySection(items: NavItem[]) {
  const groups: { section: NavItem['section']; label: string; items: NavItem[] }[] =
    [];

  for (const section of Object.keys(NAV_SECTIONS) as NavItem['section'][]) {
    const sectionItems = items.filter((item) => item.section === section);
    if (sectionItems.length > 0) {
      groups.push({
        section,
        label: NAV_SECTIONS[section],
        items: sectionItems,
      });
    }
  }

  return groups;
}

interface SidebarProps {
  user: AuthUser;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({
  user,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const visibleItems = getVisibleNavItems(user.permissions);
  const groups = groupBySection(visibleItems);
  const roleLabels = user.roles
    .map((role) => ROLE_LABELS[role as RoleCode] || role)
    .join(', ');

  return (
    <>
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={onCloseMobile}
        aria-hidden={!mobileOpen}
      />

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <img src="/logo.png" alt="CliniVoice AI logo" className="sidebar-logo" />
          <div>
            <strong>CliniVoice AI</strong>
            <p>Senga · Gweru</p>
          </div>
        </div>

        <div className="sidebar-user">
          <div className="sidebar-user-name">{user.fullName}</div>
          <div className="sidebar-user-role">{roleLabels}</div>
        </div>

        <nav className="sidebar-nav" aria-label="Main">
          {groups.length === 0 ? (
            <p className="sidebar-empty">
              No menu items available for your permissions.
            </p>
          ) : (
            groups.map((group) => (
              <div key={group.section} className="sidebar-section">
                <div className="sidebar-section-label">{group.label}</div>
                <ul>
                  {group.items.map((item) => {
                    const active =
                      pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          className={`sidebar-link ${active ? 'active' : ''}`}
                          onClick={onCloseMobile}
                          title={item.description}
                        >
                          <span className="sidebar-icon" aria-hidden>
                            {ICONS[item.icon || ''] || '•'}
                          </span>
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </nav>

        <div className="sidebar-footer">
          <button className="btn secondary sidebar-logout" type="button" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
