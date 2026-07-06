export const PERMISSIONS = [
  'profile:read_own',
  'profile:update_own',
  'patient:link',
  'patient:create',
  'patient:read_linked',
  'patient:read_facility',
  'patient:read_all',
  'encounter:create',
  'encounter:read_own',
  'encounter:read_linked',
  'encounter:read_facility',
  'encounter:update_clinical',
  'risk:run',
  'risk:override',
  'referral:create',
  'referral:review',
  'referral:close',
  'protocol:read',
  'protocol:manage',
  'user:manage',
  'role:manage',
  'facility:manage',
  'pilot:read',
  'pilot:manage',
  'model:read',
  'model:manage',
  'fl:participate',
  'audit:read',
] as const;

export type PermissionCode = (typeof PERMISSIONS)[number];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, PermissionCode[]> = {
  mother: [
    'profile:read_own',
    'profile:update_own',
    'patient:link',
    'encounter:create',
    'encounter:read_own',
    'risk:run',
    'referral:create',
    'protocol:read',
  ],
  caregiver: [
    'profile:read_own',
    'profile:update_own',
    'patient:link',
    'patient:create',
    'patient:read_linked',
    'encounter:create',
    'encounter:read_own',
    'encounter:read_linked',
    'risk:run',
    'referral:create',
    'protocol:read',
  ],
  employee_staff: [
    'profile:read_own',
    'profile:update_own',
    'patient:link',
    'patient:read_facility',
    'encounter:create',
    'encounter:read_own',
    'encounter:read_facility',
    'risk:run',
    'referral:create',
    'protocol:read',
    'pilot:read',
    'fl:participate',
  ],
  nurse_doctor: [
    'profile:read_own',
    'profile:update_own',
    'patient:link',
    'patient:read_facility',
    'encounter:create',
    'encounter:read_own',
    'encounter:read_facility',
    'encounter:update_clinical',
    'risk:run',
    'risk:override',
    'referral:create',
    'referral:review',
    'referral:close',
    'protocol:read',
    'pilot:read',
    'model:read',
  ],
  admin: [...PERMISSIONS],
};

export function hasPermission(
  userPermissions: string[],
  required: PermissionCode | PermissionCode[],
): boolean {
  const needed = Array.isArray(required) ? required : [required];
  return needed.every((p) => userPermissions.includes(p));
}

/** True if the user has at least one of the listed permissions. */
export function hasAnyPermission(
  userPermissions: string[],
  required: PermissionCode | PermissionCode[],
): boolean {
  const needed = Array.isArray(required) ? required : [required];
  return needed.some((p) => userPermissions.includes(p));
}
