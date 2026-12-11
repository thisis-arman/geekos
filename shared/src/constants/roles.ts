/**
 * The four roles, from most to least powerful. Who may do what is written in
 * docs/04-permissions.md and enforced by the server's policy functions.
 */
export const ROLES = ['owner', 'admin', 'lead', 'member'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  lead: 'Lead',
  member: 'Member',
};

export const USER_STATUSES = ['active', 'inactive'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];
