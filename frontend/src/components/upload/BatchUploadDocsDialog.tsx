import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog/Dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type DocTab = "python" | "rest" | "cli";

interface BatchUploadDocsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectSlug: string;
  projectName: string;
  apiBase?: string;
}

const TABS: { id: DocTab; label: string; icon: string }[] = [
  { id: "python", label: "Python SDK", icon: "fa-python" },
  { id: "rest", label: "REST API", icon: "fa-code" },
  { id: "cli", label: "CLI", icon: "fa-terminal" },
];

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] p-4">
      <code className="text-xs leading-relaxed text-foreground font-mono whitespace-pre">
        {code}
      </code>
    </pre>
  );
}

export function BatchUploadDocsDialog({
  open,
  onOpenChange,
  projectSlug,
  projectName,
  apiBase,
}: BatchUploadDocsDialogProps) {
  const { t } = useTranslation("projects");
  const [tab, setTab] = useState<DocTab>("python");

  const resolvedApiBase = apiBase ?? `${window.location.origin}/api`;
  const uploadUrl = `${resolvedApiBase}/projects/${projectSlug}/upload`;

  const snippets: Record<DocTab, string> = {
    python: `# 安装 SDK
# pip install wave-cloud

from wave_cloud import WAVECloud

client = WAVECloud(api_key="YOUR_API_KEY")

# 上传单张图片
client.upload_image(
    project="${projectSlug}",
    image_path="./photo.jpg",
    batch_name="${projectName}",
)

# 批量上传
import glob
for path in glob.glob("./images/*.jpg"):
    client.upload_image(
        project="${projectSlug}",
        image_path=path,
    )`,
    rest: `# 通过 REST API 上传图片
# POST ${uploadUrl}

curl -X POST "${uploadUrl}" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -F "file=@photo.jpg" \\
  -F "batch_name=${projectName}"

# 批量上传
for f in ./images/*.jpg; do
  curl -X POST "${uploadUrl}" \\
    -H "Authorization: Bearer YOUR_API_KEY" \\
    -F "file=@$f"
done`,
    cli: `# 安装 CLI
# npm install -g wave-cloud-cli

# 设置 API Key
wave config set api_key YOUR_API_KEY

# 上传单张图片
wave upload "${projectSlug}" ./photo.jpg

# 批量上传（目录下所有图片）
wave upload "${projectSlug}" ./images/ --recursive

# 带标注上传
wave upload "${projectSlug}" ./images/ \\
  --annotations ./annotations/`,
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>{t("tips.batchUploadDocs")}</DialogTitle>
          <DialogDescription>
            {t("tips.batchUploadDocsDesc")}
          </DialogDescription>
        </DialogHeader>

        {/* Tab bar */}
        <div className="flex gap-1 rounded-[var(--radius-full)] bg-muted p-1">
          {TABS.map((tItem) => (
            <Button
              key={tItem.id}
              type="button"
              variant={tab === tItem.id ? "default" : "ghost"}
              size="sm"
              className={cn(
                "flex-1 gap-1.5 rounded-[var(--radius-full)] text-xs",
                tab === tItem.id
                  ? ""
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setTab(tItem.id)}
            >
              <i className={cn("fab", tItem.icon, "text-xs")} aria-hidden />
              {tItem.label}
            </Button>
          ))}
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          <CodeBlock code={snippets[tab]} />
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[var(--outline-variant)] pt-4">
          <p className="text-xs text-muted-foreground">
            {t("tips.apiDocsLink")}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            {t("common:close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
