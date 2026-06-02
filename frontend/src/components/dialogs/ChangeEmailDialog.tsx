import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { M3DialogFrame, M3DialogHeader, M3DialogBody, M3DialogFooter } from "./M3DialogShell";

export function ChangeEmailDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("workspace");
  const navigate = useNavigate();

  return (
    <M3DialogFrame open={open} onOpenChange={onOpenChange}>
      <M3DialogHeader
        title={t("changeEmailDialogTitle")}
        icon="far fa-envelope"
        iconClassName="bg-primary/10 text-primary"
        onClose={() => onOpenChange(false)}
        closeLabel={t("close", { ns: "common" })}
      />
      <M3DialogBody>
        <div className="flex flex-col gap-4 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">{t("changeEmailStepsTitle")}</p>
          <ol className="flex list-none flex-col gap-3 pl-0">
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                1
              </span>
              <span>{t("changeEmailStep1")}</span>
            </li>
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                2
              </span>
              <span>
                {t("changeEmailStep2Prefix")}
                <button
                  type="button"
                  className="font-medium text-primary underline underline-offset-3 hover:text-primary/80"
                  onClick={() => {
                    onOpenChange(false);
                    void navigate("/settings/users");
                  }}
                >
                  {t("changeEmailStep2Link")}
                </button>
                {t("changeEmailStep2Suffix")}
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                3
              </span>
              <span>{t("changeEmailStep3")}</span>
            </li>
          </ol>
          <p className="text-xs text-muted-foreground/70">{t("changeEmailNote")}</p>
        </div>
      </M3DialogBody>
      <M3DialogFooter
        cancelLabel={t("close", { ns: "common" })}
        confirmLabel={t("changeEmailGotIt")}
        onCancel={() => onOpenChange(false)}
        onConfirm={() => onOpenChange(false)}
        confirmVariant="default"
        singleButton
      />
    </M3DialogFrame>
  );
}
