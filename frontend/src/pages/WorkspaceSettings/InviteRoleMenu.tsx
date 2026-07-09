import { useTranslation } from "react-i18next";
import { M3Select } from "@/components/ui/select";
import { INVITE_ROLES, type InviteRole } from "./membersConstants";

export function InviteRoleMenu({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: InviteRole) => void;
}) {
  const { t } = useTranslation("workspace");

  return (
    <M3Select
      value={value}
      onValueChange={(next) => onChange(next as InviteRole)}
      aria-label={label}
      triggerClassName="min-w-[7rem]"
      options={INVITE_ROLES.map((r) => ({
        value: r.value,
        label: t(r.labelKey),
      }))}
    />
  );
}
