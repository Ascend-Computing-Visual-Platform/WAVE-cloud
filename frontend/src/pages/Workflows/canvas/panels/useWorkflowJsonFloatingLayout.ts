import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  clampWorkflowJsonPanelLayout,
  type WorkflowJsonPanelLayout,
} from "./panelLayouts";

type DragMode = "move" | "resize" | null;

export function useWorkflowJsonFloatingLayout(
  loadLayout: () => WorkflowJsonPanelLayout,
  saveLayout: (layout: WorkflowJsonPanelLayout) => void,
) {
  const panelRef = useRef<HTMLDivElement>(null);
  const editorWrapRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState(loadLayout);
  const [editorHeight, setEditorHeight] = useState(200);

  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    origin: WorkflowJsonPanelLayout;
  } | null>(null);

  const clampToParent = useCallback((next: WorkflowJsonPanelLayout) => {
    const parent = panelRef.current?.offsetParent as HTMLElement | null;
    const bounds = parent?.getBoundingClientRect();
    if (!bounds) return next;
    return clampWorkflowJsonPanelLayout(next, {
      width: bounds.width,
      height: bounds.height,
    });
  }, []);

  useEffect(() => {
    const parent = panelRef.current?.offsetParent as HTMLElement | null;
    if (!parent) return;
    const ro = new ResizeObserver(() => {
      setLayout((prev) => clampToParent(prev));
    });
    ro.observe(parent);
    setLayout((prev) => clampToParent(prev));
    return () => ro.disconnect();
  }, [clampToParent]);

  useEffect(() => {
    const el = editorWrapRef.current;
    if (!el) return;
    const measure = () => {
      const h = Math.floor(el.getBoundingClientRect().height);
      if (h > 0) setEditorHeight(h);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout.width, layout.height]);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag?.mode) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (drag.mode === "move") {
        setLayout(
          clampToParent({
            ...drag.origin,
            x: drag.origin.x + dx,
            y: drag.origin.y + dy,
          }),
        );
      } else {
        setLayout(
          clampToParent({
            ...drag.origin,
            width: drag.origin.width + dx,
            height: drag.origin.height + dy,
          }),
        );
      }
    };

    const onPointerUp = () => {
      if (!dragRef.current?.mode) return;
      dragRef.current = null;
      setLayout((prev) => {
        const clamped = clampToParent(prev);
        saveLayout(clamped);
        return clamped;
      });
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [clampToParent, saveLayout]);

  const startDrag = useCallback(
    (mode: Exclude<DragMode, null>, event: ReactPointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      dragRef.current = {
        mode,
        startX: event.clientX,
        startY: event.clientY,
        origin: layout,
      };
      (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    },
    [layout],
  );

  return { panelRef, editorWrapRef, layout, editorHeight, startDrag };
}
