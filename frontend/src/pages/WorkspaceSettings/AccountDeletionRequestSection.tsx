import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  cancelAccountDeletionRequest,
  createAccountDeletionRequest,
  getLatestAccountDeletionRequest,
  type AccountDeletionRequestItem,
} from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  AccountDeletionRequestItem["status"],
  { key: string; className: string }
> = {
  pending: {
    key: "deleteRequestStatusPending",
    className: "bg-amber-500/15 text-amber-400",
  },
  processing: {
    key: "deleteRequestStatusProcessing",
    className: "bg-blue-500/15 text-blue-400",
  },
  completed: {
    key: "deleteRequestStatusCompleted",
    className: "bg-emerald-500/15 text-emerald-400",
  },
  cancelled: {
    key: "deleteRequestStatusCancelled",
    className: "bg-[var(--surface-container-high)] text-muted-foreground",
  },
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EmptyState({ icon, title, hint, action }: {
  icon: string;
  title: string;
  hint: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10">
        <i className={`far ${icon} text-xl text-primary/60`} aria-hidden />
      </span>
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </div>
      {action && (
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

export function AccountDeletionRequestSection() {
  const { t } = useTranslation("workspace");
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState<AccountDeletionRequestItem | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getLatestAccountDeletionRequest()
      .then((latest) => {
        if (!cancelled) setRequest(latest);
      })
      .catch(() => {
        if (!cancelled) setRequest(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit() {
    const trimmed = reason.trim();
    if (!trimmed) {
      toast.error(t("deleteRequestReasonPlaceholder"));
      return;
    }
    setSubmitting(true);
    try {
      const created = await createAccountDeletionRequest(trimmed);
      setRequest(created);
      setSheetOpen(false);
      setReason("");
      toast.success(t("deleteRequestSubmitted"));
    } catch {
      toast.error(t("deleteRequestSubmitFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (!request) return;
    if (!window.confirm(t("deleteRequestCancelConfirm"))) return;
    setCancelling(true);
    try {
      const updated = await cancelAccountDeletionRequest(request.id);
      setRequest(updated);
      toast.success(t("deleteRequestCancelled"));
    } catch {
      toast.error(t("deleteRequestCancelFailed"));
    } finally {
      setCancelling(false);
    }
  }

  const isPending = request?.status === "pending" || request?.status === "processing";

  return (
    <>
      <section className="mt-8 flex flex-col gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-destructive">
          {t("deleteRequestTitle")}
        </h3>

        <div className="flex flex-col gap-4 rounded-xl border-2 border-destructive/20 bg-destructive/5 p-5 sm:gap-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-foreground">{t("deleteRequestTitle")}</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("deleteRequestDesc")}</p>
          </div>

          {/* 当前申请状态 / 列表项 */}
          {loading ? (
            <div className="h-32 animate-pulse rounded-xl bg-[var(--surface-container)]" />
          ) : request ? (
            <article className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none transition-colors hover:border-white/[0.12]">
              <div className="flex flex-wrap items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                  <i className="far fa-user-slash text-base" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-semibold text-foreground">
                      {request.request_number}
                    </h3>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                        STATUS_META[request.status].className,
                      )}
                    >
                      {t(STATUS_META[request.status].key)}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                    <div className="flex gap-1.5">
                      <dt className="font-medium text-foreground/70">{t("deleteRequestCreatedLabel")}：</dt>
                      <dd>{formatDate(request.created_at)}</dd>
                    </div>
                    <div className="flex gap-1.5">
                      <dt className="font-medium text-foreground/70">{t("deleteRequestUpdatedLabel")}：</dt>
                      <dd>{formatDate(request.updated_at)}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {isPending && (
                <div className="mt-1 flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-2 border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={cancelling}
                    onClick={() => void handleCancel()}
                  >
                    <i
                      className={cn(
                        "far",
                        cancelling ? "fa-spinner fa-spin" : "fa-rotate-left",
                        "mr-1.5 text-xs",
                      )}
                      aria-hidden
                    />
                    {cancelling ? t("deleteRequestCancelling") : t("deleteRequestCancelButton")}
                  </Button>
                </div>
              )}
            </article>
          ) : (
            <EmptyState
              icon="fa-user-slash"
              title={t("deleteRequestNoPending")}
              hint={t("deleteRequestNoPendingHint")}
              action={{
                label: t("deleteRequestSubmitButton"),
                onClick: () => setSheetOpen(true),
              }}
            />
          )}

          {/* 操作区：待处理也允许重新发起（但通常按钮文本切换为“撤回”在卡片内） */}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              size="toolbar"
              className="shrink-0"
              disabled={loading || isPending}
              onClick={() => setSheetOpen(true)}
            >
              <i className="far fa-paper-plane mr-1.5 text-xs" aria-hidden />
              {t("deleteRequestSubmitButton")}
            </Button>
          </div>
        </div>
      </section>

      {/* 申请 Sheet（右侧抽屉） */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle className="text-base font-semibold text-foreground">
              {t("deleteRequestTitle")}
            </SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            <div className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive">
              <i className="far fa-triangle-exclamation mr-1.5 text-xs" aria-hidden />
              {t("deleteRequestIrreversible")}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="delete-request-reason" className="text-xs font-medium text-muted-foreground">
                {t("deleteRequestReasonLabel")}
              </label>
              <Textarea
                id="delete-request-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("deleteRequestReasonPlaceholder")}
                rows={4}
                className="bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-muted-foreground">
                <i className="far fa-shield-halved mr-1 text-[10px]" aria-hidden />
                {t("deleteRequestDesc")}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => setSheetOpen(false)}
                >
                  {t("cancel", { ns: "common" })}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting || !reason.trim()}
                  onClick={() => void handleSubmit()}
                >
                  <i
                    className={cn(
                      "far",
                      submitting ? "fa-spinner fa-spin" : "fa-paper-plane",
                      "mr-1.5 text-xs",
                    )}
                    aria-hidden
                  />
                  {submitting ? t("deleteRequestSubmitting") : t("deleteRequestSubmit")}
                </Button>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
