import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import {
  assignBatchToAnnotating,
  getProjectBatch,
  updateBatchInstructions,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import { pe } from "../shared/projectM3Classes";
import { getAvailableTeamMembers } from "./teamMemberUtils";
import { TeamInstructionsForm } from "./team/TeamInstructionsForm";
import { TeamInviteForm, type InviteRole } from "./team/TeamInviteForm";
import { TeamMemberRow } from "./team/TeamMemberRow";
import "./project-annotate-board.css";

export function BatchTeamAssignmentPanel({
  projectSlug,
  batchId,
  totalImages,
  onBack,
  onAssigned,
}: {
  projectSlug: string;
  batchId: string;
  totalImages: number;
  onBack: () => void;
  onAssigned: () => void;
}) {
  const { t } = useTranslation("projects");
  useProjectDataset(projectSlug);
  const batch = getProjectBatch(projectSlug, batchId);
  const savedInstructions = batch?.instructions ?? "";
  const members = useMemo(() => getAvailableTeamMembers(), []);
  const [imagesToAssign, setImagesToAssign] = useState(totalImages);
  const [shuffle, setShuffle] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [instructionDraft, setInstructionDraft] = useState(savedInstructions);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<InviteRole>("admin");
  const [sendingInvite, setSendingInvite] = useState(false);

  const sideFormOpen = instructionsOpen || inviteOpen;

  const maxImages = Math.max(totalImages, 0);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        (m.email?.toLowerCase().includes(q) ?? false),
    );
  }, [members, search]);

  const selectedMember = members.find((m) => m.id === selectedMemberId);

  function clampCount(value: number): number {
    if (Number.isNaN(value)) return 0;
    return Math.min(maxImages, Math.max(0, Math.floor(value)));
  }

  function handleCountInput(raw: string) {
    if (raw === "") {
      setImagesToAssign(0);
      return;
    }
    setImagesToAssign(clampCount(Number(raw)));
  }

  function handleStartLabeling() {
    if (!selectedMember || imagesToAssign <= 0 || sideFormOpen) return;
    setSubmitting(true);
    const ok = assignBatchToAnnotating(projectSlug, batchId, selectedMember.displayName);
    setSubmitting(false);
    if (!ok) {
      toast.error(t("teamPanel.assignFailed"));
      return;
    }
    toast.success(t("teamPanel.assignSuccess", { count: imagesToAssign, name: selectedMember.displayName }));
    onAssigned();
  }

  function openInstructions() {
    setInviteOpen(false);
    setInviteEmail("");
    setInstructionDraft(savedInstructions);
    setInstructionsOpen(true);
  }

  function closeInstructions() {
    setInstructionsOpen(false);
    setInstructionDraft(savedInstructions);
  }

  function openInvite() {
    setInstructionsOpen(false);
    setInviteEmail("");
    setInviteRole("admin");
    setInviteOpen(true);
  }

  function closeInvite() {
    setInviteOpen(false);
    setInviteEmail("");
  }

  function handleSendInvite() {
    const trimmed = inviteEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error(t("teamPanel.invalidEmail"));
      return;
    }
    setSendingInvite(true);
    const roleLabel = t(`teamPanel.roles.${inviteRole}`);
    toast.success(t("teamPanel.inviteSent", { email: trimmed, role: roleLabel }));
    setSendingInvite(false);
    closeInvite();
  }

  function handleSaveInstructions() {
    if (!updateBatchInstructions(projectSlug, batchId, instructionDraft)) {
      toast.error(t("teamPanel.saveInstructionsFailed"));
      return;
    }
    toast.success(t("teamPanel.instructionsSaved"));
  }

  return (
    <div className="m3-batch-assignment-panel flex h-full min-h-0 w-full flex-col md:w-[min(100%,380px)]">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <h1 className={cn(pe.titleSm, "font-semibold text-foreground")}>
          {t("teamPanel.title")}
        </h1>

        <div className="mt-4 flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-foreground">{t("teamPanel.totalToAssign")}</h2>
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={0}
                  max={maxImages}
                  value={String(imagesToAssign)}
                  onChange={(e) => handleCountInput(e.target.value)}
                  className="h-8 w-16 px-2 text-right shadow-none"
                />
                <span>/</span>
                <span>{maxImages}</span>
              </span>
            </div>
            <input
              type="range"
              className="m3-assign-slider w-full"
              min={0}
              max={maxImages}
              value={imagesToAssign}
              onChange={(e) => setImagesToAssign(clampCount(Number(e.target.value)))}
              aria-label={t("teamPanel.imagesToAssignAria")}
            />
          </div>

          <div className="flex items-start gap-3">
            <Checkbox
              id="shuffle-images-assign"
              checked={shuffle}
              onCheckedChange={(v) => setShuffle(v === true)}
            />
            <label htmlFor="shuffle-images-assign" className="cursor-pointer text-sm font-medium text-foreground">
              {t("teamPanel.shuffle")}
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-2 shadow-none"
              disabled={inviteOpen}
              onClick={() => (instructionsOpen ? closeInstructions() : openInstructions())}
            >
              <i
                className={cn("text-xs", instructionsOpen ? "far fa-times" : "far fa-file-alt")}
                aria-hidden
              />
              {t("teamPanel.addInstructions")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-2 shadow-none"
              disabled={instructionsOpen}
              onClick={() => (inviteOpen ? closeInvite() : openInvite())}
            >
              <i
                className={cn("text-xs", inviteOpen ? "far fa-times" : "far fa-user-plus")}
                aria-hidden
              />
              {t("teamPanel.addTeamMembers")}
            </Button>
          </div>

          {instructionsOpen ? (
            <TeamInstructionsForm
              draft={instructionDraft}
              onDraftChange={setInstructionDraft}
              onClose={closeInstructions}
              onSave={handleSaveInstructions}
            />
          ) : null}

          {inviteOpen ? (
            <TeamInviteForm
              email={inviteEmail}
              role={inviteRole}
              sending={sendingInvite}
              onEmailChange={setInviteEmail}
              onRoleChange={setInviteRole}
              onClose={closeInvite}
              onSend={handleSendInvite}
            />
          ) : null}

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="relative">
              <i
                className="far fa-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                placeholder={t("teamPanel.searchMembers")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 shadow-none"
              />
            </div>
            <ScrollAreaFill className="mt-2 min-h-0 flex-1 space-y-2">
              {filteredMembers.map((member) => (
                <TeamMemberRow
                  key={member.id}
                  member={member}
                  selected={selectedMemberId === member.id}
                  imageCount={selectedMemberId === member.id ? imagesToAssign : 0}
                  onSelect={() => setSelectedMemberId(member.id)}
                />
              ))}
              {filteredMembers.length === 0 ? (
                <div className={emptyStateClass}>
                  <p className="text-sm text-muted-foreground">{t("teamPanel.noMembersFound")}</p>
                </div>
              ) : null}
            </ScrollAreaFill>
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-[var(--outline-variant)] bg-background pt-4">
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="shadow-none"
            disabled={sideFormOpen}
            onClick={onBack}
          >
            {t("teamPanel.back")}
          </Button>
          <Button
            type="button"
            size="sm"
            className="shadow-none"
            disabled={!selectedMember || imagesToAssign <= 0 || submitting || sideFormOpen}
            aria-busy={submitting}
            onClick={handleStartLabeling}
          >
            {t("teamPanel.startLabeling")}
          </Button>
        </div>
      </div>
    </div>
  );
}
