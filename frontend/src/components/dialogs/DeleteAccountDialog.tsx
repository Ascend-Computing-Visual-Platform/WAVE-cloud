import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { deleteMe } from "@/api/auth";
import { M3DialogFrame, M3DialogHeader, M3DialogBody, M3DialogFooter } from "./M3DialogShell";
import { Label } from "@/components/ui/label";
import { clearAuthSession } from "@/lib/authSession";
import { cn } from "@/lib/utils";

export function DeleteAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("workspace");
  const navigate = useNavigate();
  const [reason, setReason] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handleDelete = useCallback(() => {
    if (!reason.trim()) return;
    setDeleting(true);
    void (async () => {
      try {
        await deleteMe();
        clearAuthSession();
        onOpenChange(false);
        toast.success(t("deleteAccountSuccess"));
        void navigate("/login", { replace: true });
      } catch {
        toast.error(t("deleteAccountFailed"));
      } finally {
        setDeleting(false);
      }
    })();
  }, [reason, onOpenChange, navigate, t]);

  return (
    <M3DialogFrame open={open} onOpenChange={onOpenChange}>
      <M3DialogHeader
        title={t("deleteAccountDialogTitle")}
        icon="far fa-user-slash"
        iconClassName="bg-destructive/10 text-destructive"
        onClose={() => onOpenChange(false)}
        closeLabel={t("close", { ns: "common" })}
      />
      <M3DialogBody>
        <p className="text-sm text-muted-foreground">
          {t("deleteAccountDialogDesc")}{" "}
          <span className="font-medium text-destructive">{t("deleteAccountDialogWarning")}</span>
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="delete-reason">{t("deleteAccountReasonLabel")}</Label>
          <textarea
            id="delete-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("deleteAccountReasonPlaceholder")}
            rows={3}
            className={cn(
              "flex w-full rounded-[var(--radius-sm)] border border-input bg-transparent px-3 py-2 text-sm",
              "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "resize-none"
            )}
          />
        </div>
      </M3DialogBody>
      <M3DialogFooter
        cancelLabel={t("cancel", { ns: "common" })}
        confirmLabel={deleting ? t("deleteAccountDeleting") : t("deleteAccountButton")}
        onCancel={() => onOpenChange(false)}
        onConfirm={handleDelete}
        confirmDisabled={!reason.trim()}
        confirmBusy={deleting}
        confirmVariant="destructive"
      />
    </M3DialogFrame>
  );
}
