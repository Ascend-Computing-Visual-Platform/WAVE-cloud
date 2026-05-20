import {
  Group,
  Panel,
  Separator,
  type GroupProps,
} from "react-resizable-panels";

export function ResizablePanelGroup(props: GroupProps) {
  return <Group {...props} />;
}

export function ResizablePanel({
  defaultSize,
  minSize = 15,
  children,
  className = "",
}: {
  defaultSize?: number;
  minSize?: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Panel defaultSize={defaultSize} minSize={minSize} className={className}>
      {children}
    </Panel>
  );
}

export function ResizableHandle() {
  return (
<<<<<<< Updated upstream
    <Separator className="w-1 bg-gray-200 transition-colors hover:bg-violet-300 data-[resize-handle-active]:bg-violet-400" />
=======
    <Separator className="w-1.5 bg-[var(--color-border)] transition-colors hover:bg-[var(--color-brand)]" />
>>>>>>> Stashed changes
  );
}
