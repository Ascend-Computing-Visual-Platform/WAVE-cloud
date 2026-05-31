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
    <Separator className="w-1 bg-transparent transition-colors hover:bg-primary/20 data-[resize-handle-active]:bg-primary/35" />
  );
}

export function ResizableHorizontalHandle() {
  return (
    <Separator className="h-1 w-full bg-transparent transition-colors hover:bg-primary/20 data-[resize-handle-active]:bg-primary/35" />
  );
}
