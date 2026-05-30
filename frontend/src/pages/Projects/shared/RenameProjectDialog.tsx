import { RenameEntityDialog } from "./RenameEntityDialog";

export function RenameProjectDialog({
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
      titleKey="renameDialog.title"
      fieldLabelKey="renameDialog.fieldLabel"
      inputId="rename-project-name"
      iconClassName="far fa-pencil"
      showCancel
      submitLabelKey="save"
    />
  );
}
