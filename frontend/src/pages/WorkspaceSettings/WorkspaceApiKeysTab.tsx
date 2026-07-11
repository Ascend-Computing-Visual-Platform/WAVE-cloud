import { useCallback, useEffect, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  createWorkspaceApiKey,
  deleteWorkspaceApiKey,
  getWorkspace,
  listWorkspaceApiKeys,
  regenerateWorkspaceApiKey,
  renameWorkspaceApiKey,
} from "@/api/workspaces";
import type { WorkspaceApiKey } from "@/types/workspace";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { settingsPageClass } from "./membersConstants";

// ── helpers ──

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("zh-CN", { year: "numeric", month: "short", day: "numeric" });
}

function copyToClipboard(text: string, label: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast.success(label),
    () => toast.error(label),
  );
}

// ── component ──

export function WorkspaceApiKeysTab() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const wsSlug = getActiveWorkspaceId();

  const [workspaceName, setWorkspaceName] = useState(t("defaultWorkspaceName"));
  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState<WorkspaceApiKey[]>([]);
  const [generating, setGenerating] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());

  // ── fetch ──

  const fetchData = useCallback(async () => {
    if (!wsSlug) return;
    setLoading(true);
    try {
      const [ws, list] = await Promise.all([getWorkspace(wsSlug), listWorkspaceApiKeys(wsSlug)]);
      setWorkspaceName(ws.name);
      setKeys(list);
    } catch {
      setWorkspaceName(t(defaultWorkspaceName));
      toast.error(t(apiKeysLoadFailed));
    } finally {
      setLoading(false);
    }
  }, [wsSlug, t]);

  useEffect(() => {
    if (!wsSlug) return;
    startTransition(() => {
      void fetchData();
    });
  }, [wsSlug, fetchData]);

  // ── actions ──

  async function onGenerate() {
    if (!wsSlug) return;
    setGenerating(true);
    try {
      const key = await createWorkspaceApiKey(wsSlug, {});
      setKeys((prev) => [key, ...prev]);
      toast.success(t("apiKeyGenerated"));
      // auto-reveal the new key
      if (key.full_key) {
        setRevealedKeys((prev) => new Set(prev).add(key.id));
      }
    } catch {
      toast.error(t("apiKeyGenerateFailed"));
    } finally {
      setGenerating(false);
    }
  }

  async function onDelete(key: WorkspaceApiKey) {
    if (!wsSlug) return;
    if (!confirm(t("apiKeyDeleteConfirm", { name: key.name }))) return;
    try {
      await deleteWorkspaceApiKey(wsSlug, key.id);
      setKeys((prev) => prev.filter((k) => k.id !== key.id));
      toast.success(t("apiKeyDeleted"));
    } catch {
      toast.error(t("apiKeyDeleteFailed"));
    }
  }

  async function onRegenerate(key: WorkspaceApiKey) {
    if (!wsSlug) return;
    if (!confirm(t("apiKeyRegenerateConfirm", { name: key.name }))) return;
    try {
      const updated = await regenerateWorkspaceApiKey(wsSlug, key.id);
      setKeys((prev) => prev.map((k) => (k.id === key.id ? updated : k)));
      if (updated.full_key) {
        setRevealedKeys((prev) => new Set(prev).add(updated.id));
      }
      toast.success(t("apiKeyRegenerated"));
    } catch {
      toast.error(t("apiKeyRegenerateFailed"));
    }
  }

  async function onRename(key: WorkspaceApiKey) {
    if (!wsSlug) return;
    const next = window.prompt(t("apiKeyRenamePrompt"), key.name);
    if (!next?.trim() || next.trim() === key.name) return;
    try {
      const updated = await renameWorkspaceApiKey(wsSlug, key.id, next.trim());
      setKeys((prev) => prev.map((k) => (k.id === key.id ? updated : k)));
      toast.success(t("apiKeyRenamed"));
    } catch {
      toast.error(t("apiKeyRenameFailed"));
    }
  }

  function toggleReveal(keyId: string) {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(keyId)) next.delete(keyId);
      else next.add(keyId);
      return next;
    });
  }

  // ── render ──

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  const workspaceId = `${workspaceName.toLowerCase().replace(/\s+/g, "-")}-workspace`;

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle workspaceName={workspaceName} />

      <Card className="!gap-8">
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">{t("apiKeys")}</h2>
          <p className="text-sm text-muted-foreground">{t("apiKeysDesc")}</p>
        </CardHeader>

        <CardContent className="flex flex-col gap-8">
          {/* ── Private API Keys ── */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <label className="text-sm font-medium text-foreground">
                  {t("apiKeysPrivateLabel")}
                </label>
                <p
                  className="text-sm text-muted-foreground"
                  dangerouslySetInnerHTML={{ __html: t("apiKeysPrivateDesc") }}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 shrink-0 self-end"
                disabled={generating}
                onClick={() => void onGenerate()}
              >
                <i className="fa-regular fa-plus" aria-hidden />
                {generating ? t("apiKeyGenerating") : t("apiKeyGenerate")}
              </Button>
            </div>

            {/* Enterprise upsell banner */}
            <div className="flex flex-col items-start gap-2 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface-container)] p-4">
              <p className="text-sm font-semibold text-foreground">
                <i className="far fa-lock-keyhole mr-1.5" aria-hidden />
                {t("apiKeysEnterpriseTitle")}
              </p>
              <p className="text-sm text-muted-foreground">
                {t("apiKeysEnterpriseDesc")}
              </p>
              <Button type="button" variant="outline" size="sm" className="gap-2">
                {t("apiKeysTalkToSales")} <i className="far fa-arrow-up-right" aria-hidden />
              </Button>
            </div>

            {/* Keys table */}
            <div className="w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--divider)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-48">{tc("name")}</TableHead>
                    <TableHead>{t("apiKeyValue")}</TableHead>
                    <TableHead className="w-1" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading
                    ? Array.from({ length: 3 }).map((_, i) => (
                        <TableRow key={i}>
                          <TableCell><Skeleton className="h-10 w-40" /></TableCell>
                          <TableCell><Skeleton className="h-10 w-60" /></TableCell>
                          <TableCell><Skeleton className="h-10 w-20" /></TableCell>
                        </TableRow>
                      ))
                    : keys.length === 0
                      ? (
                        <TableRow>
                          <TableCell colSpan={3}>
                            <EmptyState
                              title={t("apiKeyNoKeys")}
                              description={t("apiKeyNoKeysDesc")}
                            />
                          </TableCell>
                        </TableRow>
                      )
                      : keys.map((key) => {
                          const revealed = revealedKeys.has(key.id);
                          return (
                            <TableRow key={key.id}>
                              <TableCell className="min-w-48 py-2 align-top">
                                <div className="flex flex-col gap-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-muted-foreground">
                                      {key.name}
                                    </span>
                                    <Chip color="muted" className="gap-1 rounded-md px-2 py-0.5 text-[11px]">
                                      <i className="far fa-key text-[10px]" aria-hidden />
                                      {t("apiKeyFullAccess")}
                                    </Chip>
                                  </div>
                                  <span className="text-xs text-muted-foreground">
                                    {t("apiKeyCreatedAt", {
                                      date: formatDate(key.created_at),
                                      by: key.created_by_name ?? "—",
                                    })}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center">
                                  <span className="font-mono text-sm text-foreground">
                                    {revealed && key.full_key
                                      ? key.full_key
                                      : `${key.prefix}${"•".repeat(16)}`}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="ml-1"
                                    title={revealed ? t("apiKeyHide") : t("apiKeyShow")}
                                    aria-label={revealed ? t("apiKeyHide") : t("apiKeyShow")}
                                    onClick={() => toggleReveal(key.id)}
                                  >
                                    <i className={revealed ? "fal fa-eye-slash" : "fal fa-eye"} aria-hidden />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="ml-1"
                                    title={tc("copy")}
                                    aria-label={tc("copy")}
                                    onClick={() =>
                                      copyToClipboard(
                                        key.full_key ?? key.prefix,
                                        t("apiKeyCopied"),
                                      )
                                    }
                                  >
                                    <i className="fal fa-copy" aria-hidden />
                                  </Button>
                                </div>
                              </TableCell>
                              <TableCell className="w-1 align-top">
                                <div className="flex items-center justify-end">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="mr-1"
                                    title={tc("rename")}
                                    aria-label={tc("rename")}
                                    onClick={() => void onRename(key)}
                                  >
                                    <i className="far fa-pen-to-square" aria-hidden />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    title={t("apiKeyRegenerate")}
                                    aria-label={t("apiKeyRegenerate")}
                                    onClick={() => void onRegenerate(key)}
                                  >
                                    <i className="fal fa-arrows-spin" aria-hidden />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="ml-1"
                                    title={tc("delete")}
                                    aria-label={tc("delete")}
                                    onClick={() => void onDelete(key)}
                                  >
                                    <i className="fal fa-trash" aria-hidden />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                </TableBody>
              </Table>
            </div>
          </section>

          <hr className="border-[var(--divider)]" />

          {/* ── Publishable API Key ── */}
          <section className="flex flex-col gap-3">
            <div>
              <label className="text-sm font-medium text-foreground">
                {t("apiKeysPublishableLabel")}
              </label>
              <p
                className="text-sm text-muted-foreground"
                dangerouslySetInnerHTML={{ __html: t("apiKeysPublishableDesc") }}
              />
            </div>
            <div className="flex items-center gap-0">
              <Input
                readOnly
                className="h-10 min-w-0 flex-1 rounded-r-none font-mono text-sm shadow-none"
                value={`rf_${wsSlug}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-l-none border border-l-0 border-[var(--input)] hover:bg-[var(--state-hover)]"
                title={tc("copy")}
                aria-label={t("apiKeyCopyPublishable")}
                onClick={() => copyToClipboard(`rf_${wsSlug}`, t("apiKeyCopied"))}
              >
                <i className="fa-regular fa-copy" aria-hidden />
              </Button>
            </div>
          </section>

          {/* ── Workspace ID ── */}
          <section className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground whitespace-nowrap">
              {t("apiKeysWorkspaceIdLabel")}
            </span>
            <div className="flex min-w-0 flex-1 items-center gap-0">
              <Input
                readOnly
                className="h-10 min-w-0 flex-1 rounded-r-none font-mono text-sm shadow-none"
                value={workspaceId}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-l-none border border-l-0 border-[var(--input)] hover:bg-[var(--state-hover)]"
                title={tc("copy")}
                aria-label={t("apiKeyCopyWorkspaceId")}
                onClick={() => copyToClipboard(workspaceId, t("apiKeyCopied"))}
              >
                <i className="fa-regular fa-copy" aria-hidden />
              </Button>
            </div>
          </section>
        </CardContent>
      </Card>
    </div>
  );
}
