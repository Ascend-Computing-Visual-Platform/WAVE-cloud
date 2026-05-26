import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="min-w-[7rem] justify-between gap-2">
          <span className="truncate font-medium">{label}</span>
          <i className="far fa-chevron-down text-[10px] opacity-70" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[8rem]">
        {INVITE_ROLES.map((r) => (
          <DropdownMenuItem
            key={r.value}
            className={cn(value === r.value && "bg-secondary")}
            onClick={() => onChange(r.value)}
          >
            {t(r.labelKey)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
