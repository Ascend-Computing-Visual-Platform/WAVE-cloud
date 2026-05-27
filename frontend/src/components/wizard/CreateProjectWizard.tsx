import { useState } from "react";
import { createProject } from "@/api/projects";

const TASK_TYPES = [
  { id: "detection", label: "目标检测" },
  { id: "segmentation", label: "图像分割" },
  { id: "classification", label: "图像分类" },
  { id: "general", label: "通用" },
];

export function CreateProjectWizard({
  workspaceId,
  open,
  onClose,
  onCreated,
}: {
  workspaceId?: string;
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [step, setStep] = useState(0);
  const [taskType, setTaskType] = useState("detection");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | undefined>();

  if (!open) return null;

  async function finish() {
    if (!name.trim()) return;
    setBusy(true);
    setErr(undefined);
    try {
      const projectType =
        taskType === "detection"
          ? "object-detection"
          : taskType === "segmentation"
            ? "segmentation"
            : taskType === "classification"
              ? "classification"
              : "general";
      await createProject(name.trim(), workspaceId, projectType);
      onCreated();
      onClose();
      setStep(0);
      setName("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "创建失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-[var(--radius-md)] bg-background p-6 shadow-none">
        <h2 className="text-lg font-semibold">创建项目</h2>
        <p className="text-sm text-[var(--color-text-muted)]">步骤 {step + 1} / 3</p>
        {step === 0 && (
          <div className="mt-4 space-y-2">
            {TASK_TYPES.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded border p-3">
                <input
                  type="radio"
                  name="task"
                  checked={taskType === t.id}
                  onChange={() => setTaskType(t.id)}
                />
                {t.label}
              </label>
            ))}
          </div>
        )}
        {step === 1 && (
          <input
            className="mt-4 w-full rounded border px-3 py-2"
            placeholder="项目名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        {step === 2 && (
          <p className="mt-4 text-sm">
            将创建 <strong>{name}</strong>（{taskType}）。可在创建后上传数据集。
          </p>
        )}
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={onClose}>
            取消
          </button>
          {step < 2 ? (
            <button
              type="button"
              className="rounded bg-[var(--color-brand)] px-3 py-2 text-sm text-white"
              onClick={() => setStep((s) => s + 1)}
            >
              下一步
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              className="rounded bg-[var(--color-brand)] px-3 py-2 text-sm text-white disabled:opacity-50"
              onClick={() => void finish()}
            >
              {busy ? "创建中…" : "创建"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
