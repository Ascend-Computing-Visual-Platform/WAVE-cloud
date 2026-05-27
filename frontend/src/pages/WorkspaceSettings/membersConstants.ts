import i18n from "@/i18n";

export const INVITE_ROLES = [
  { value: "admin", labelKey: "roleAdmin" },
  { value: "member", labelKey: "roleMember" },
] as const;

export type InviteRole = (typeof INVITE_ROLES)[number]["value"];

export function displayMemberRole(role: string): string {
  if (role === "owner") return i18n.t("workspace:roleOwner");
  if (role === "admin") return i18n.t("workspace:roleAdmin");
  if (role === "member") return i18n.t("workspace:roleMember");
  if (role === "viewer") return i18n.t("workspace:roleViewer");
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function inviteRoleLabel(value: InviteRole): string {
  const found = INVITE_ROLES.find((r) => r.value === value);
  return found ? i18n.t(`workspace:${found.labelKey}`) : i18n.t("workspace:roleAdmin");
}

export const settingsPageClass = "w-full p-6 pb-10 md:px-8";
