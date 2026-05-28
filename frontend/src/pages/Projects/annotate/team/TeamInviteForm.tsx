import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const INVITE_ROLES = [
  { value: "admin", label: "Admin" },
  { value: "labeler", label: "Labeler" },
  { value: "member", label: "Member" },
] as const;

export type InviteRole = (typeof INVITE_ROLES)[number]["value"];

export function TeamInviteForm({
  email,
  role,
  sending,
  onEmailChange,
  onRoleChange,
  onClose,
  onSend,
}: {
  email: string;
  role: InviteRole;
  sending: boolean;
  onEmailChange: (value: string) => void;
  onRoleChange: (value: InviteRole) => void;
  onClose: () => void;
  onSend: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="m3-team-invite-form flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <i className="far fa-user-plus shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-sm font-semibold text-foreground">{t("teamPanel.inviteTitle")}</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-6 shrink-0 rounded-full shadow-none"
          aria-label={t("teamPanel.inviteClose")}
          onClick={onClose}
        >
          <i className="fal fa-times text-xs" aria-hidden />
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="team-invite-email" className="text-sm font-medium text-foreground">
          {t("teamPanel.inviteEmail")}
        </label>
        <div className="flex flex-row flex-wrap gap-2">
          <Input
            id="team-invite-email"
            type="email"
            placeholder={t("teamPanel.inviteEmailPlaceholder")}
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            className="min-w-[12rem] flex-1 shadow-none"
            onKeyDown={(e) => {
              if (e.key === "Enter") onSend();
            }}
          />
          <Select value={role} onValueChange={(v) => onRoleChange(v as InviteRole)}>
            <SelectTrigger className="h-10 w-full min-w-[7rem] shadow-none md:w-auto">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INVITE_ROLES.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {t(`teamPanel.roles.${opt.value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        className="gap-2 shadow-none sm:w-auto"
        disabled={!email.trim() || sending}
        aria-busy={sending}
        onClick={onSend}
      >
        <i className="far fa-paper-plane text-xs" aria-hidden />
        {t("teamPanel.sendInvite")}
      </Button>
    </div>
  );
}
