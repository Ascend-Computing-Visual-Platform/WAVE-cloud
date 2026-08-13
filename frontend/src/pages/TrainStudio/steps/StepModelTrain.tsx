import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { StepField, StepHeader } from "../ui";
import type { TrainStudioStore } from "../useTrainStudio";

export function StepModelTrain({ store }: { store: TrainStudioStore }) {
  const { t, form, update, updateTrain, loadingTemplates, modelOptions } = store;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepHeader title={t("modelAndTrain")} />

      <StepField label={t("model")}>
        <M3Select
          className="w-full"
          value={form.modelName}
          onValueChange={(v) => update({ modelName: v, modelCheckpoint: "" })}
          disabled={loadingTemplates}
          options={modelOptions.map((model) => ({
            value: model.name,
            label: model.label,
          }))}
        />
      </StepField>

      {form.modelCheckpoint ? (
        <StepField label="模型市场权重">
          <Input value={form.modelCheckpoint} readOnly />
        </StepField>
      ) : null}

      <StepField label={t("epochs")}>
        <Input
          type="number"
          min={1}
          value={form.train.epochs}
          onChange={(event) => updateTrain({ epochs: Number(event.target.value) })}
        />
      </StepField>

      <StepField label={t("batch")}>
        <M3Select
          className="w-full"
          value={String(form.train.batch)}
          onValueChange={(v) =>
            updateTrain({
              batch: v === "auto" ? "auto" : Number(v),
            })
          }
          options={[
            { value: "auto", label: "auto" },
            ...[4, 8, 16, 32, 64].map((batch) => ({
              value: String(batch),
              label: String(batch),
            })),
          ]}
        />
      </StepField>

      <StepField label={t("imageSize")}>
        <Input
          type="number"
          min={32}
          value={form.train.imgsz}
          onChange={(event) => updateTrain({ imgsz: Number(event.target.value) })}
        />
      </StepField>

      <StepField label={t("optimizer")}>
        <Input
          value={form.train.optimizer}
          onChange={(event) => updateTrain({ optimizer: event.target.value })}
        />
      </StepField>

      <StepField label={t("learningRate")}>
        <Input
          type="number"
          step="0.0001"
          value={form.train.lr}
          onChange={(event) => updateTrain({ lr: Number(event.target.value) })}
        />
      </StepField>
    </div>
  );
}
