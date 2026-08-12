import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { StepField, SubSection } from "../ui";
import type { TrainStudioStore } from "../useTrainStudio";

type SavedConfigsMode = "load" | "save" | "full";

export function SavedConfigsPanel({
  store,
  mode = "full",
}: {
  store: TrainStudioStore;
  mode?: SavedConfigsMode;
}) {
  const {
    t,
    configName,
    updateSavedConfigsUi,
    selectedConfigId,
    savedConfigs,
    saveCurrentConfig,
    loadSelectedConfig,
    deleteSelectedConfig,
    setStep,
  } = store;

  if (mode === "load") {
    return (
      <SubSection>
        <div className="flex flex-col gap-3">
          {savedConfigs.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--outline-variant)] bg-white/[0.02] p-4 text-sm text-muted-foreground">
              还没有保存的训练配置。可以先跳过本步，填完表单后在最后一步保存当前配置。
            </div>
          ) : (
            <>
              <StepField label={t("savedConfigs")}>
                <M3Select
                  className="w-full"
                  value={selectedConfigId}
                  onValueChange={(v) => updateSavedConfigsUi({ selectedConfigId: v })}
                  placeholder={t("noSavedConfig")}
                  options={savedConfigs.map((config) => ({ value: config.id, label: config.name }))}
                />
              </StepField>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="default"
                  size="default"
                  type="button"
                  onClick={loadSelectedConfig}
                  disabled={!selectedConfigId}
                >
                  <i className="fa-solid fa-folder-open" />
                  {t("loadConfig")}
                </Button>
                <Button
                  variant="secondary"
                  size="default"
                  type="button"
                  onClick={deleteSelectedConfig}
                  disabled={!selectedConfigId}
                >
                  <i className="fa-solid fa-trash" />
                  {t("deleteConfig")}
                </Button>
              </div>
              <div className="border-t border-[var(--outline-variant)] pt-3">
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  onClick={() => {
                    updateSavedConfigsUi({ selectedConfigId: "" });
                    setStep(2);
                  }}
                >
                  不使用配置，从头填写
                  <i className="fa-solid fa-arrow-right" />
                </Button>
              </div>
            </>
          )}
        </div>
      </SubSection>
    );
  }

  if (mode === "save") {
    return (
      <SubSection title={t("savedConfigs")} icon="fa-floppy-disk">
        <div className="flex flex-col gap-3">
          <StepField label={t("configName")}>
            <Input
              placeholder={t("configNamePlaceholder")}
              value={configName}
              onChange={(event) => updateSavedConfigsUi({ configName: event.target.value })}
            />
          </StepField>
          <Button
            variant="default"
            size="default"
            className="w-fit gap-2"
            type="button"
            onClick={saveCurrentConfig}
          >
            <i className="fa-solid fa-floppy-disk" />
            {t("saveConfig")}
          </Button>
        </div>
      </SubSection>
    );
  }

  return (
    <SubSection title={t("savedConfigs")} icon="fa-floppy-disk">
      <div className="flex flex-col gap-3">
        <StepField label={t("configName")}>
          <Input
            placeholder={t("configNamePlaceholder")}
            value={configName}
            onChange={(event) => updateSavedConfigsUi({ configName: event.target.value })}
          />
        </StepField>
        <StepField label={t("savedConfigs")}>
          <M3Select
            className="w-full"
            value={selectedConfigId}
            onValueChange={(v) => updateSavedConfigsUi({ selectedConfigId: v })}
            placeholder={t("noSavedConfig")}
            options={savedConfigs.map((config) => ({ value: config.id, label: config.name }))}
          />
        </StepField>
        <div className="flex flex-wrap gap-2">
          <Button variant="default" size="default" type="button" onClick={saveCurrentConfig}>
            <i className="fa-solid fa-floppy-disk" />
            {t("saveConfig")}
          </Button>
          <Button
            variant="secondary"
            size="default"
            type="button"
            onClick={loadSelectedConfig}
            disabled={!selectedConfigId}
          >
            <i className="fa-solid fa-folder-open" />
            {t("loadConfig")}
          </Button>
          <Button
            variant="secondary"
            size="default"
            type="button"
            onClick={deleteSelectedConfig}
            disabled={!selectedConfigId}
          >
            <i className="fa-solid fa-trash" />
            {t("deleteConfig")}
          </Button>
        </div>
      </div>
    </SubSection>
  );
}
