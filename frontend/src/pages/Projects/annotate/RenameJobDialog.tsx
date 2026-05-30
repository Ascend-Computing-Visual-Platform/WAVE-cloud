import { RenameEntityDialog } from "../shared/RenameEntityDialog";

export function RenameJobDialog({
  open,
  onOpenChange,
  currentName,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string;
  onSubmit: (newName: string) => void;
}) {
  return (
    <RenameEntityDialog
      open={open}
      onOpenChange={onOpenChange}
      currentName={currentName}
      onSubmit={onSubmit}
      titleKey="annotateBoard.renameJobDialog.title"
      fieldLabelKey="annotateBoard.renameJobDialog.fieldLabel"
      inputId="rename-job-name"
    />
  );
}
