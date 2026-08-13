import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { formatMilliCny } from "../utils";
import { renderDatasetCheck } from "../renderers";
import { StepField, StepHeader } from "../ui";
import type { DatasetFormat } from "@/types/taskSpec";
import type { TrainStudioStore } from "../useTrainStudio";

export function StepDataset({ store }: { store: TrainStudioStore }) {
  const { t, project, form, update, datasetFormats, datasetCheck, huaweiWallet, busy, runDatasetCheck, refreshHuaweiWallet } = store;
  const isProjectMode = Boolean(project);
  const usesProjectDataset = isProjectMode && form.taskType !== "classify";
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepHeader title={t("dataset")} />

      {!isProjectMode ? (
        <StepField label={t("datasetId")}>
          <Input
            value={form.datasetId}
            onChange={(event) => update({ datasetId: event.target.value })}
          />
        </StepField>
      ) : (
        <div className="rounded-md border border-dashed border-[var(--outline-variant)] bg-white/[0.02] p-3 text-sm text-muted-foreground">
          数据集来自当前项目，无需填写。请选择数据集版本。
        </div>
      )}

      <StepField label={t("datasetVersion")}>
        {project?.versions?.length ? (
          <M3Select
            className="w-full"
            value={form.datasetVersionId}
            onValueChange={(v) => update({ datasetVersionId: v })}
            placeholder={t("noDatasetVersion")}
            options={(project?.versions ?? []).map((version) => ({
              value: version.id,
              label: version.label,
            }))}
          />
        ) : form.marketProvider === "huawei_cloud" ? (
          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground">
              {t("huaweiRealBalance")}{" "}
              {huaweiWallet ? formatMilliCny(huaweiWallet.cash_balance_milli_cny) : "--"}
            </span>
            {huaweiWallet ? (
              <div className="w-full text-xs text-muted-foreground">
                {t("huaweiBalanceBreakdown", {
                  cash: formatMilliCny(huaweiWallet.cash_balance_milli_cny),
                  bonus: formatMilliCny(huaweiWallet.bonus_balance_milli_cny),
                  credit: formatMilliCny(huaweiWallet.credit_limit_milli_cny),
                  deposit: formatMilliCny(huaweiWallet.deposit_balance_milli_cny),
                })}
              </div>
            ) : null}
            <div className="w-full text-xs text-muted-foreground">
              {t("huaweiBalanceSourceNote")}
            </div>
            {huaweiWallet && huaweiWallet.debt_milli_cny > 0 ? (
              <div className="w-full text-xs text-destructive">
                {t("huaweiDebt")}：{formatMilliCny(huaweiWallet.debt_milli_cny)}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="default"
                type="button"
                onClick={() => void refreshHuaweiWallet()}
                disabled={busy === "refresh-huawei-wallet"}
              >
                <RefreshCw className="size-4" />
                {busy === "refresh-huawei-wallet" ? t("refreshingBalance") : t("refreshBalance")}
              </Button>
              <Button variant="secondary" size="default" asChild>
                <a
                  href={huaweiWallet?.recharge_url ?? "https://account.huaweicloud.com/usercenter/"}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink className="size-4" />
                  {t("rechargeAtHuawei")}
                </a>
              </Button>
            </div>
          </div>
        ) : (
          <Input
            placeholder={project?.versionsLoading ? t("versionsLoading") : "v1 / optional"}
            value={form.datasetVersionId}
            onChange={(event) => update({ datasetVersionId: event.target.value })}
          />
        )}
      </StepField>

      <StepField label={t("datasetPath")}>
        <Input
          value={usesProjectDataset ? "使用项目中已完成标注的数据集" : form.datasetPath}
          readOnly={usesProjectDataset}
          disabled={usesProjectDataset}
          onChange={(event) => update({ datasetPath: event.target.value })}
        />
      </StepField>

      <StepField label={t("datasetFormat")}>
        <M3Select
          className="w-full"
          value={form.datasetFormat}
          onValueChange={(v) => update({ datasetFormat: v as DatasetFormat })}
          options={datasetFormats.map((format) => ({ value: format, label: format }))}
        />
      </StepField>

      {!usesProjectDataset ? (
        <>
          <Button
            variant="secondary"
            size="default"
            className="w-fit gap-2"
            type="button"
            onClick={() => void runDatasetCheck()}
            disabled={busy === "yolo" || !form.datasetPath.trim()}
          >
            <i className="fa-solid fa-list-check" />
            {busy === "yolo"
              ? t("checking")
              : form.taskType === "classify"
                ? "校验 ImageFolder"
                : t("validateYolo")}
          </Button>

          {renderDatasetCheck(datasetCheck, form.taskType, t)}
        </>
      ) : null}
    </div>
  );
}
