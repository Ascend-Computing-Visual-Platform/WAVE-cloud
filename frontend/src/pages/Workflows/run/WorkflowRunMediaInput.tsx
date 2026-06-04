import type { ChangeEvent, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollAreaFill, ScrollAreaX } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  WORKFLOW_RUN_MEDIA_TABS,
  type WorkflowRunMediaTab,
} from "./useWorkflowRun";

export function WorkflowRunMediaInput({
  tab,
  url,
  setUrl,
  selectedFile,
  previewUrl,
  fileInputId,
  fileInputRef,
  onTabChange,
  onDropzoneClick,
  onFileSelect,
  onUrlSubmit,
  variant = "sidebar",
}: {
  tab: WorkflowRunMediaTab;
  url: string;
  setUrl: (v: string) => void;
  selectedFile: File | null;
  previewUrl: string | null;
  fileInputId: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onTabChange: (id: WorkflowRunMediaTab) => void;
  onDropzoneClick: () => void;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onUrlSubmit: () => void;
  variant?: "sidebar" | "preview";
}) {
  const { t } = useTranslation("workflows");
  const tabBtnClass =
    variant === "preview"
      ? "flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors duration-150 md:min-h-[34px] md:py-1.5 md:text-xs"
      : "flex flex-1 items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-all";

  return (
    <ScrollAreaFill
      className={cn(
        "min-h-0 flex-1",
        variant === "sidebar" ? "" : "flex w-full min-w-0 flex-1 flex-col",
      )}
    >
      <div
        className={cn(
          variant === "sidebar" ? "px-4 py-3" : "flex w-full min-w-0 flex-1 flex-col px-0 py-0",
        )}
      >
      <div
        className={cn(
          "flex flex-col gap-2",
          variant === "preview" && "min-h-0 w-full flex-1",
        )}
      >
        {variant === "sidebar" ? (
          <div className="text-xs font-medium text-muted-foreground">{t("media")}</div>
        ) : null}
        <ScrollAreaX
          className={cn(
            "flex w-full shrink-0 gap-1 p-1",
            variant === "preview"
              ? "rounded-[var(--radius-md)] bg-muted"
              : "rounded-lg bg-muted",
          )}
        >
          <div className="flex gap-1">
          {WORKFLOW_RUN_MEDIA_TABS.map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              data-walkthrough={`media-type-${tabItem.id}`}
              className={cn(
                tabBtnClass,
                tab === tabItem.id
                  ? variant === "preview"
                    ? "workflow-segment-active"
                    : "border-border bg-card text-foreground shadow-none"
                  : variant === "preview"
                    ? "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:text-foreground",
              )}
              onClick={() => onTabChange(tabItem.id)}
            >
              <i className={cn("far", tabItem.icon, variant === "preview" && "shrink-0 text-xs md:text-[10px]")} aria-hidden />
              <span>{t(`mediaTabs.${tabItem.id}`)}</span>
            </button>
          ))}
          </div>
        </ScrollAreaX>

        {tab === "file" ? (
          <div
            className={cn(
              "group relative overflow-hidden transition-colors",
              variant === "preview"
                ? "flex min-h-0 w-full flex-1 cursor-pointer flex-col items-center justify-center rounded-[var(--radius-md)] border-2 border-dashed border-border bg-background px-6 pb-4 pt-6 hover:border-primary/40 hover:bg-[var(--state-hover)]"
                : "rounded-lg border-2 border-dashed border-border bg-gradient-to-br from-muted/50 to-muted p-6 hover:border-primary/50",
            )}
            onClick={onDropzoneClick}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") onDropzoneClick();
            }}
            role="button"
            tabIndex={0}
          >
            {variant === "sidebar" ? (
              <SidebarFileDropzone
                previewUrl={previewUrl}
                selectedFile={selectedFile}
                fileInputId={fileInputId}
                url={url}
                setUrl={setUrl}
                fileInputRef={fileInputRef}
                onFileSelect={onFileSelect}
                onUrlSubmit={onUrlSubmit}
              />
            ) : (
              <PreviewFileDropzone
                previewUrl={previewUrl}
                selectedFile={selectedFile}
                url={url}
                setUrl={setUrl}
                fileInputRef={fileInputRef}
                onFileSelect={onFileSelect}
                onUrlSubmit={onUrlSubmit}
              />
            )}
          </div>
        ) : (
          <p
            className={cn(
              "rounded-lg border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground",
              variant === "preview" && "flex min-h-0 flex-1 items-center justify-center",
            )}
          >
            {tab === "webcam"
              ? t("webcamNotAvailable")
              : t("streamConnectHint")}
          </p>
        )}
      </div>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={onFileSelect}
      />
    </ScrollAreaFill>
  );
}

function SidebarFileDropzone({
  previewUrl,
  selectedFile,
  fileInputId,
  url,
  setUrl,
  fileInputRef,
  onFileSelect,
  onUrlSubmit,
}: {
  previewUrl: string | null;
  selectedFile: File | null;
  fileInputId: string;
  url: string;
  setUrl: (v: string) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onUrlSubmit: () => void;
}) {
  const { t } = useTranslation("workflows");

  return (
    <>
      <div className="flex w-full flex-col justify-center gap-4">
        <div className="flex flex-col items-center gap-3">
          {previewUrl ? (
            <img src={previewUrl} alt={t("previewAlt")} className="max-h-40 rounded-lg object-contain" />
          ) : (
            <>
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-card p-4 shadow-none ring-1 ring-border transition-shadow group-hover:ring-primary/30">
                <i className="fas fa-photo-video text-3xl text-primary" aria-hidden />
              </div>
              <div className="text-center">
                <div className="text-sm font-medium text-foreground group-hover:text-primary">
                  {t("dropMediaHere")}
                </div>
                <div className="text-sm text-muted-foreground group-hover:text-primary/80">
                  {t("clickToBrowse")}
                </div>
              </div>
            </>
          )}
          {selectedFile ? (
            <p className="text-xs text-muted-foreground">{selectedFile.name}</p>
          ) : null}
        </div>
        <label
          htmlFor={fileInputId}
          data-walkthrough="choose-file-label"
          className="flex w-full cursor-pointer items-center justify-center rounded-lg border border-primary/30 bg-card px-4 py-3 text-sm font-medium text-primary transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <i className="fas fa-upload mr-2" aria-hidden />
          {t("chooseImageOrVideo")}
        </label>
      </div>
      <Input
        className="mt-2"
        placeholder={t("enterImageUrl")}
        type="text"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onUrlSubmit();
        }}
      />
      <input
        id={fileInputId}
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        hidden
        onChange={onFileSelect}
      />
    </>
  );
}

function PreviewFileDropzone({
  previewUrl,
  selectedFile,
  url,
  setUrl,
  fileInputRef,
  onFileSelect,
  onUrlSubmit,
}: {
  previewUrl: string | null;
  selectedFile: File | null;
  url: string;
  setUrl: (v: string) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onUrlSubmit: () => void;
}) {
  const { t } = useTranslation("workflows");

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col items-center justify-center gap-4">
      {previewUrl ? (
        <img
          src={previewUrl}
          alt={t("previewAlt")}
          className="max-h-48 rounded-[var(--radius-md)] object-contain"
        />
      ) : (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] bg-muted">
            <i className="fas fa-upload text-lg text-muted-foreground" aria-hidden />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">{t("uploadMediaHint")}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("supportedFormats")}
            </p>
          </div>
        </>
      )}
      {selectedFile ? (
        <p className="text-xs text-muted-foreground">{t("fileSelected", { name: selectedFile.name })}</p>
      ) : null}
      <div className="relative w-full pt-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <i className="fas fa-link absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" aria-hidden />
            <Input
              type="text"
              placeholder={t("pasteImageUrl")}
              className="h-9 py-2 pl-7 pr-8 text-sm md:h-8 md:text-xs"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onUrlSubmit();
              }}
            />
          </div>
          {url.trim() ? (
            <Button
              type="button"
              size="sm"
              className="shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                onUrlSubmit();
              }}
            >
              {t("load")}
            </Button>
          ) : null}
        </div>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={onFileSelect}
      />
    </div>
  );
}
