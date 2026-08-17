import type { PermissionCode } from './permissions';
import { hasAnyPermission, hasPermission } from './permissions';

export type NavPermissionMode = 'all' | 'any';

export interface NavItem {
  id: string;
  href: string;
  label: string;
  description?: string;
  /** Permissions required to show this menu item. */
  permissions: PermissionCode[];
  /** `all` = every permission required; `any` = at least one. Default: `all`. */
  permissionMode?: NavPermissionMode;
  section: 'clinical' | 'administration' | 'account';
  icon?: string;
}

export const NAV_SECTIONS: Record<NavItem['section'], string> = {
  clinical: 'Clinical',
  administration: 'Administration',
  account: 'Account',
};

/**
 * Universal app navigation.
 * Menu items are only shown when the signed-in user has the required permissions.
 */
export const APP_NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    href: '/dashboard',
    label: 'Dashboard',
    description: 'Pilot and facility overview',
    permissions: ['pilot:read'],
    section: 'clinical',
    icon: 'dashboard',
  },
  {
    id: 'encounters',
    href: '/encounters',
    label: 'Encounters',
    description: 'Triage sessions and risk results',
    permissions: [
      'encounter:read_own',
      'encounter:read_linked',
      'encounter:read_facility',
    ],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'encounters',
  },
  {
    id: 'referrals',
    href: '/referrals',
    label: 'Referrals',
    description: 'High-risk referral queue',
    permissions: ['referral:create', 'referral:review'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'referrals',
  },
  {
    id: 'incidents',
    href: '/incidents',
    label: 'Incidents',
    description: 'Pregnancy complications, sickness, and care predictions',
    permissions: ['incident:read', 'incident:create'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'incidents',
  },
  {
    id: 'children',
    href: '/children',
    label: 'Children',
    description: 'Child profiles and clinical records',
    permissions: ['user:manage', 'patient:create', 'baby_clinic:read'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'children',
  },
  {
    id: 'baby-clinic',
    href: '/baby-clinic',
    label: 'Baby Clinic',
    description: 'Growth, immunizations, visits, and under-5 clinic records',
    permissions: ['baby_clinic:read', 'baby_clinic:manage'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'baby',
  },
  {
    id: 'diseases',
    href: '/diseases',
    label: 'Childhood diseases',
    description: 'Reference list of diseases affecting children',
    permissions: ['disease:read', 'disease:manage'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'diseases',
  },
  {
    id: 'outbreaks',
    href: '/outbreaks',
    label: 'Outbreak early warning',
    description: 'Detect rising child illness patterns by clinic and disease',
    permissions: ['pilot:read'],
    section: 'clinical',
    icon: 'outbreaks',
  },
  {
    id: 'mothers',
    href: '/mothers',
    label: 'Mothers',
    description: 'Mother profiles and linked child records',
    permissions: ['user:manage', 'patient:create'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'mothers',
  },
  {
    id: 'reports',
    href: '/reports',
    label: 'Reports',
    description: 'Clinical and operational reporting',
    permissions: ['pilot:read'],
    section: 'clinical',
    icon: 'reports',
  },
  {
    id: 'monitoring',
    href: '/monitoring',
    label: 'Model monitoring',
    description: 'Overrides, safety flags, and drift signals',
    permissions: ['pilot:read'],
    section: 'clinical',
    icon: 'monitoring',
  },
  {
    id: 'notifications',
    href: '/notifications',
    label: 'Notifications',
    description: 'Operational and security alerts',
    permissions: [],
    section: 'clinical',
    icon: 'notifications',
  },
  {
    id: 'suggestions',
    href: '/suggestions',
    label: 'Suggestions',
    description: 'Ideas and feedback from mobile users',
    permissions: ['pilot:read', 'user:manage'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'ai',
  },
  {
    id: 'care-chat',
    href: '/care-chat',
    label: 'Care chat',
    description: 'View caregiver–mother chats and reply as the mother',
    permissions: ['user:manage', 'message:use'],
    permissionMode: 'all',
    section: 'clinical',
    icon: 'chat',
  },
  {
    id: 'protocols',
    href: '/protocols',
    label: 'Protocols',
    description: 'MOHCC and WHO clinical guidance',
    permissions: ['protocol:read'],
    section: 'clinical',
    icon: 'protocols',
  },
  {
    id: 'voice-test',
    href: '/voice-test',
    label: 'Voice AI Test',
    description: 'Ask simple triage questions by voice',
    permissions: ['protocol:read'],
    section: 'clinical',
    icon: 'voice',
  },
  {
    id: 'ai-admin',
    href: '/ai-admin',
    label: 'AI Admin',
    description: 'Knowledge inventory and assistant testing',
    permissions: ['patient:read_facility', 'user:manage'],
    permissionMode: 'any',
    section: 'clinical',
    icon: 'ai',
  },
  {
    id: 'users',
    href: '/users',
    label: 'Users',
    description: 'Create users and assign roles',
    permissions: ['user:manage'],
    section: 'administration',
    icon: 'users',
  },
  {
    id: 'roles',
    href: '/roles',
    label: 'Roles & Rights',
    description: 'Role and permission matrix',
    permissions: ['role:manage'],
    section: 'administration',
    icon: 'roles',
  },
  {
    id: 'facilities',
    href: '/facilities',
    label: 'Facilities',
    description: 'Clinics and districts',
    permissions: ['facility:manage'],
    section: 'administration',
    icon: 'facilities',
  },
  {
    id: 'wards',
    href: '/wards',
    label: 'Wards',
    description: 'Facility wards and caregiver coverage',
    permissions: ['ward:read', 'ward:manage'],
    permissionMode: 'any',
    section: 'administration',
    icon: 'wards',
  },
  {
    id: 'models',
    href: '/models',
    label: 'Models',
    description: 'Risk models and FL rounds',
    permissions: ['model:read'],
    section: 'administration',
    icon: 'models',
  },
  {
    id: 'maternal-risk',
    href: '/maternal-risk',
    label: 'Maternal risk',
    description: 'LightGBM risk prediction with SHAP explainability',
    permissions: ['model:read'],
    section: 'administration',
    icon: 'monitoring',
  },
  {
    id: 'audit',
    href: '/audit',
    label: 'Audit Logs',
    description: 'Security and administration activity',
    permissions: ['audit:read'],
    section: 'administration',
    icon: 'audit',
  },
  {
    id: 'banners',
    href: '/banners',
    label: 'Ad banners',
    description: 'Mobile home and care promotional banners',
    permissions: ['banner:manage'],
    section: 'administration',
    icon: 'banners',
  },
  {
    id: 'campaigns',
    href: '/campaigns',
    label: 'Campaigns',
    description: 'Clean-ups, conferences, and community events',
    permissions: ['campaign:manage'],
    section: 'administration',
    icon: 'campaigns',
  },
  {
    id: 'care-tips',
    href: '/care-tips',
    label: 'Mother care tips',
    description: 'Teach mothers how to keep children healthy and fit',
    permissions: ['care_tip:manage'],
    section: 'clinical',
    icon: 'careTips',
  },
  {
    id: 'settings',
    href: '/settings',
    label: 'Settings',
    description: 'System defaults and admin configuration',
    permissions: ['user:manage'],
    section: 'administration',
    icon: 'settings',
  },
  {
    id: 'profile',
    href: '/profile',
    label: 'Profile',
    description: 'Your account and access details',
    permissions: [],
    section: 'account',
    icon: 'profile',
  },
];

export function canAccessNavItem(
  userPermissions: string[],
  item: NavItem,
): boolean {
  if (item.permissions.length === 0) return true;
  if (item.permissionMode === 'any') {
    return hasAnyPermission(userPermissions, item.permissions);
  }
  return hasPermission(userPermissions, item.permissions);
}

export function getVisibleNavItems(userPermissions: string[]): NavItem[] {
  return APP_NAV_ITEMS.filter((item) =>
    canAccessNavItem(userPermissions, item),
  );
}

export function getNavItemForPath(pathname: string): NavItem | undefined {
  return APP_NAV_ITEMS.find(
    (item) =>
      pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}

export function getDefaultLandingPath(userPermissions: string[]): string {
  const visible = getVisibleNavItems(userPermissions);
  return visible[0]?.href || '/';
}
