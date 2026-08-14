import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getLegalDocument, type LegalDocumentKind } from "@/privacy/legalContent";

export function LegalDocumentDialog({ document, onClose }: { document: LegalDocumentKind | null; onClose: () => void }) {
  const value = document ? getLegalDocument(document) : null;
  return (
    <Dialog open={document !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-0 p-0">
        <DialogHeader className="border-b border-[var(--divider)] px-6 py-5"><DialogTitle className="text-lg">{value?.title}</DialogTitle><DialogDescription className="sr-only">WAVE 法律文件全文</DialogDescription></DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 text-sm leading-7 text-muted-foreground">
          {value?.content.split("\n\n").map((paragraph) => <p key={paragraph} className="mb-4 whitespace-pre-line last:mb-0">{paragraph}</p>)}
        </div>
        <DialogFooter className="m-0 rounded-none px-6 py-4"><Button type="button" onClick={onClose}>我已阅读</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
