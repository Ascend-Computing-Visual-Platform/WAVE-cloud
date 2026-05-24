export const INVITE_ROLES = [
  { value: "admin", label: "Admin" },
  { value: "member", label: "Member" },
] as const;

export type InviteRole = (typeof INVITE_ROLES)[number]["value"];

export function displayMemberRole(role: string) {
  if (role === "owner" || role === "admin") return "Admin";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export const settingsPageClass = "w-full p-6 pb-10 md:px-8";
