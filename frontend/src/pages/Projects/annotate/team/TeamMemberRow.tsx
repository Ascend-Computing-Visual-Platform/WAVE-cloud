import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { TeamMember } from "../teamMemberUtils";

export function TeamMemberRow({
  member,
  selected,
  imageCount,
  onSelect,
}: {
  member: TeamMember;
  selected: boolean;
  imageCount: number;
  onSelect: () => void;
}) {
  const imageLabel = imageCount === 1 ? "1 image" : `${imageCount} images`;

  return (
    <button
      type="button"
      className={cn(
        "m3-team-member-row flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-lg)] border p-3 text-left transition-colors",
        selected
          ? "border-primary bg-primary/8"
          : "border-[var(--outline-variant)] hover:bg-[var(--state-hover)]",
      )}
      onClick={onSelect}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Avatar size="sm" className="size-10 shrink-0">
          {member.avatarUrl ? (
            <AvatarImage src={member.avatarUrl} alt={member.displayName} />
          ) : null}
          <AvatarFallback className="text-sm font-semibold">
            {member.displayName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className={cn("truncate text-sm font-medium", selected ? "text-primary" : "text-foreground")}>
            {member.displayName}
          </div>
          {member.email ? (
            <div className={cn("truncate text-xs", selected ? "text-primary/80" : "text-muted-foreground")}>
              {member.email}
            </div>
          ) : null}
        </div>
      </div>
      <span className={cn("shrink-0 text-sm font-medium", selected ? "text-primary" : "text-muted-foreground")}>
        {imageLabel}
      </span>
    </button>
  );
}
