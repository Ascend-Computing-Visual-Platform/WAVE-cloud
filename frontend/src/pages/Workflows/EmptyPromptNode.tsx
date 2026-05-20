import { useState } from "react";
import { type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";

const HERO_CARD_SHADOW =
  "rgba(111, 45, 189, 0.1) 0px 0px 80px 30px, " +
  "rgba(111, 45, 189, 0.05) 0px 0px 160px 80px, " +
  "rgba(0, 0, 0, 0.06) 0px 8px 32px";

const QUICK_CHIPS = [
  "Count Animals",
  "Alert Safety Violation",
  "Weld Defect Inspection",
];

export function EmptyPromptNode(props: NodeProps<Node<RFNodeData>>) {
  void props;
  const [minimized, setMinimized] = useState(false);
  const [draft, setDraft] = useState("");
  const sendFromCanvas = useWorkflowStore((s) => s.sendFromCanvas);

  function handleSubmit(text?: string) {
    const value = (text ?? draft).trim();
    if (!value) return;
    sendFromCanvas(value);
    setDraft("");
    setMinimized(true);
  }

  function handleMinimize() {
    setMinimized(true);
    sendFromCanvas("");
  }

  if (minimized) {
    return (
      <div className="nodrag nowheel nopan flex w-[576px] flex-col items-center" style={{ pointerEvents: "all" }}>
        <button
          type="button"
          className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-600 shadow-sm hover:bg-gray-50"
          onClick={() => setMinimized(false)}
        >
          <i className="far fa-plus mr-2 text-xs" />
          Expand workflow prompt
        </button>
      </div>
    );
  }

  return (
    <div className="nodrag nowheel nopan flex w-[576px] flex-col items-center" style={{ pointerEvents: "all", transform: "translateY(-50%)" }}>
      <div
        className="w-full rounded-3xl bg-white/95 p-8 pb-4 backdrop-blur-sm"
        style={{ boxShadow: HERO_CARD_SHADOW }}
      >
        <div className="mb-6 flex items-start justify-between">
          <div className="w-7" aria-hidden />
          <h2 className="text-xl font-semibold text-gray-800">
            What are you trying to build?
          </h2>
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
            aria-label="Minimize"
            onClick={handleMinimize}
          >
            <i className="far fa-minus text-xs" />
          </button>
        </div>

        <div className="relative">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="I want to build a workflow that..."
            rows={4}
            className="w-full resize-none rounded-xl border-0 bg-gray-50/80 px-4 py-3 pr-12 font-sans text-sm text-gray-700 placeholder-gray-400 ring-1 ring-gray-200/60 focus:outline-none focus:ring-2 focus:ring-purple-400/50"
            style={{ overflowY: "hidden", minHeight: 110, height: 110 }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
          />
          <button
            type="button"
            disabled={!draft.trim()}
            className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-purple-600 text-white transition-colors hover:bg-purple-700 disabled:bg-gray-300 disabled:text-gray-500"
            aria-label="Send"
            onClick={() => handleSubmit()}
          >
            <i className="fas fa-arrow-up text-sm" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="rounded-full bg-gray-100/80 px-2.5 py-1 text-[11px] text-gray-500 transition-colors hover:bg-purple-50 hover:text-purple-600"
              onClick={() => handleSubmit(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex w-full items-center gap-3 px-4 transition-opacity duration-200" style={{ opacity: 1 }}>
        <div className="h-px flex-1 bg-gray-300/50" />
        <span className="text-xs text-gray-400">or</span>
        <div className="h-px flex-1 bg-gray-300/50" />
      </div>

      <div className="mt-3 flex items-center gap-2 transition-opacity duration-200" style={{ opacity: 1 }}>
        <button
          type="button"
          className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-gray-500 transition-colors hover:bg-white/80 hover:text-gray-700"
          onClick={() => {
            sendFromCanvas("Add a new detection block to my workflow");
            setMinimized(true);
          }}
        >
          <i className="far fa-plus text-[10px]" />
          Add Block
        </button>
        <span className="text-gray-300">·</span>
        <button
          type="button"
          className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-gray-500 transition-colors hover:bg-white/80 hover:text-gray-700"
          onClick={() => {
            toast.info("模板库即将推出");
          }}
        >
          <i className="far fa-layer-group text-[10px]" />
          Load Template
        </button>
      </div>
    </div>
  );
}
