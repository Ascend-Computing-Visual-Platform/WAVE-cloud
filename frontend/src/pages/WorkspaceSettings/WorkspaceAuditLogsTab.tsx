import { useCallback, useEffect, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { getWorkspaceAuditLogs } from "@/api/workspaces";
import type { AuditLogEntry } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { settingsPageClass } from "./membersConstants";

export function WorkspaceAuditLogsTab() {
  const { t } = useTranslation("workspace");
  const wsSlug = getActiveWorkspaceId();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!wsSlug) return;
    setLoading(true);
    try {
      const auditLogs = await getWorkspaceAuditLogs(wsSlug);
      setLogs(auditLogs);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug]);

  useEffect(() => {
    if (!wsSlug) return;
    startTransition(() => {
      void fetchData();
    });
  }, [wsSlug, fetchData]);

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <h2 className="text-base font-semibold text-foreground mb-4">{t("auditLogs")}</h2>
      <p className="text-sm text-muted-foreground mb-4">{t("auditLogsDesc")}</p>
      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--divider)]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-40">{t("auditLogsAction")}</TableHead>
                <TableHead className="min-w-28">{t("auditLogsCategory")}</TableHead>
                <TableHead className="min-w-32">{t("auditLogsActor")}</TableHead>
                <TableHead className="min-w-52">{t("auditLogsTarget")}</TableHead>
                <TableHead className="min-w-44">{t("auditLogsTimestamp")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-44" /></TableCell>
                    </TableRow>
                  ))
                : logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                        {t("noAuditLogs")}
                      </TableCell>
                    </TableRow>
                  )
                : logs.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="font-medium text-foreground">{entry.action}</TableCell>
                      <TableCell>
                        <Chip color={entry.category === "api" || entry.category === "member" ? "muted" : "accent"} className="text-[11px]">
                          {t(`auditCat_${entry.category}`)}
                        </Chip>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{entry.actor}</TableCell>
                      <TableCell className="max-w-52 truncate text-muted-foreground">{entry.target}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {entry.timestamp
                          ? new Date(entry.timestamp).toLocaleString("zh-CN", {
                              month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
                            })
                          : "--"}
                      </TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
