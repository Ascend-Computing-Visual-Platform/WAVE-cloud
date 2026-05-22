import { useCallback, useMemo, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type OnConnect,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { translateDsl } from "@/api/editor";
import { validateWorkflow } from "@/api/workflow";
import type { DslDocument, DslEdge, DslNode, DslNodeType } from "@/types/dsl";

const initialNodes: Node[] = [
  { id: "n1", position: { x: 0, y: 0 }, data: { label: "Input", type: "Input" satisfies DslNodeType }, type: "default" },
  { id: "n2", position: { x: 220, y: 40 }, data: { label: "Conv2d", type: "Conv2d" satisfies DslNodeType }, type: "default" },
  { id: "n3", position: { x: 460, y: 0 }, data: { label: "Output", type: "Output" satisfies DslNodeType }, type: "default" },
];

const initialEdges: Edge[] = [
  { id: "e1", source: "n1", target: "n2" },
  { id: "e2", source: "n2", target: "n3" },
];

function isDslNodeType(v: unknown): v is DslNodeType {
  return v === "Input" || v === "Conv2d" || v === "Relu" || v === "Pool" || v === "Output";
}

function toDsl(nodes: Node[], edges: Edge[]): DslDocument {
  const dslNodes: DslNode[] = nodes.map((n) => {
    const tRaw = (n.data as { type?: unknown }).type ?? "Conv2d";
    const type: DslNodeType = isDslNodeType(tRaw) ? tRaw : "Conv2d";
    return {
      id: n.id,
      type,
      params: { label: String((n.data as { label?: unknown }).label ?? type) },
    };
  });
  const dslEdges: DslEdge[] = edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
  }));
  return { version: 1, nodes: dslNodes, edges: dslEdges };
}

export function GraphEditorPage() {
  const isDesktop = useIsDesktop();
  const [nodes, setNodes] = useState<Node[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>(initialEdges);
  const [preview, setPreview] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | undefined>(undefined);
  const [wfMsg, setWfMsg] = useState<string | undefined>(undefined);

  const dslText = useMemo(() => JSON.stringify(toDsl(nodes, edges), null, 2), [nodes, edges]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  const onConnect: OnConnect = useCallback((connection: Connection) => {
    setEdges((eds) => addEdge(connection, eds));
  }, []);

  async function onTranslate() {
    setBusy(true);
    setErr(undefined);
    try {
      const res = await translateDsl(toDsl(nodes, edges));
      setPreview(res.preview);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "翻译失败");
    } finally {
      setBusy(false);
    }
  }

  async function onValidateComfy() {
    setBusy(true);
    setErr(undefined);
    setWfMsg(undefined);
    try {
      const wfNodes = nodes.map((n) => ({
        id: n.id,
        type: String((n.data as { type?: unknown }).type ?? "node"),
        inputs: { in_port: { type: "tensor" } },
        outputs: { out_port: { type: "tensor" } },
      }));
      const wfEdges = edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: (e as { sourceHandle?: string }).sourceHandle,
        targetHandle: (e as { targetHandle?: string }).targetHandle,
      }));
      const res = await validateWorkflow({ nodes: wfNodes, edges: wfEdges });
      setWfMsg(res.valid ? "Comfy 式图：校验通过" : `校验失败：${res.errors.join("; ")}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "校验失败");
    } finally {
      setBusy(false);
    }
  }

  function onImportFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? "");
        const parsed = JSON.parse(text) as DslDocument;
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
          throw new Error("DSL 格式不正确");
        }
        const rfNodes: Node[] = parsed.nodes.map((n, idx) => ({
          id: n.id || `n_${idx}`,
          position: { x: (idx % 4) * 220, y: Math.floor(idx / 4) * 120 },
          data: { label: String(n.params.label ?? n.type), type: n.type },
          type: "default",
        }));
        const rfEdges: Edge[] = parsed.edges.map((e, idx) => ({
          id: e.id || `e_${idx}`,
          source: e.source,
          target: e.target,
        }));
        setNodes(rfNodes);
        setEdges(rfEdges);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "导入失败");
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div>
        <h1 className="text-lg sm:text-xl font-semibold text-white">模型画布（React Flow）</h1>
        <p className="mt-1 text-sm text-zinc-400">
          ComfyUI 风格：节点带类型化端口概念；导出 DSL JSON → 后端翻译；并支持 workflow JSON 校验。
        </p>
      </div>
      {err && <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{err}</div>}
      {wfMsg && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">{wfMsg}</div>}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button
          type="button"
          className="touch-target w-full rounded-md bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-white/15 disabled:opacity-40 sm:w-auto"
          disabled={busy}
          onClick={() => void onTranslate()}
        >
          {busy ? "生成中…" : "调用后端翻译 DSL"}
        </button>
        <button
          type="button"
          className="touch-target w-full rounded-md bg-emerald-800/80 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-emerald-700 disabled:opacity-40 sm:w-auto"
          disabled={busy}
          onClick={() => void onValidateComfy()}
        >
          校验 Comfy 式图
        </button>
        <label className="touch-target w-full cursor-pointer rounded-md bg-white/10 px-3 py-2 text-center text-sm text-white ring-1 ring-white/15 hover:bg-white/15 sm:w-auto">
          导入 DSL
          <input
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportFile(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="h-[40vh] sm:h-[520px] w-full overflow-hidden rounded-xl border border-white/10 bg-zinc-900/30">
        <ReactFlow nodes={nodes} edges={edges} fitView onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}>
          {isDesktop && <MiniMap />}
          <Controls />
          <Background />
        </ReactFlow>
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <div>
          <div className="mb-2 text-sm font-medium text-white">DSL（JSON）</div>
          <pre className="max-h-[240px] sm:max-h-[320px] overflow-auto rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-zinc-200">{dslText}</pre>
        </div>
        <div>
          <div className="mb-2 text-sm font-medium text-white">代码预览</div>
          <pre className="max-h-[240px] sm:max-h-[320px] overflow-auto rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-zinc-200">
            {preview || "// 点击「调用后端翻译 DSL」"}
          </pre>
        </div>
      </div>
    </div>
  );
}
