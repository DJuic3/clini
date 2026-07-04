export const ROLE_CODES = [
  'mother',
  'caregiver',
  'employee_staff',
  'nurse_doctor',
  'admin',
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export const ROLE_LABELS: Record<RoleCode, string> = {
  mother: 'Mother',
  caregiver: 'Caregiver',
  employee_staff: 'Staff / CHW',
  nurse_doctor: 'Nurse / Doctor',
  admin: 'Admin',
};

export function isRoleCode(value: string): value is RoleCode {
  return (ROLE_CODES as readonly string[]).includes(value);
}
