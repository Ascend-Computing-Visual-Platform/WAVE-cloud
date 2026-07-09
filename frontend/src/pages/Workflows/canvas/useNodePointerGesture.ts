import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * 管理画布节点的"点击展开 / 拖拽不展开"手势，以及选中状态联动。
 *
 * 节点被选中后点击展开面板，再次选中或拖拽后不展开。
 * 取消选中时自动收起展开状态，并触发 onDeselect 回调。
 */
export function useNodePointerGesture(
  selected: boolean,
  { onDeselect }: { onDeselect?: () => void } = {},
) {
  const [expanded, setExpanded] = useState(false);
  const prevSelectedRef = useRef(selected);
  const selectedRef = useRef(selected);
  const expandedRef = useRef(expanded);
  const onDeselectRef = useRef(onDeselect);

  useLayoutEffect(() => {
    onDeselectRef.current = onDeselect;
  }, [onDeselect]);

  useLayoutEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useLayoutEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  useLayoutEffect(() => {
    if (prevSelectedRef.current && !selected) {
      setExpanded(false);
      onDeselectRef.current?.();
    }
    prevSelectedRef.current = selected;
  }, [selected]);

  const beginNodePointerGesture = useCallback((event: React.PointerEvent) => {
    if ((event.target as HTMLElement).closest(".nodrag")) return;

    const start = { x: event.clientX, y: event.clientY };
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (dx * dx + dy * dy > 25) {
        moved = true;
      }
    };

    const onUp = () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      if (moved) return;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (selectedRef.current && !expandedRef.current) {
            setExpanded(true);
          }
        });
      });
    };

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
  }, []);

  return { expanded, setExpanded, beginNodePointerGesture };
}
