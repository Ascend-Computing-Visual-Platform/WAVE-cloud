import { useCallback, useEffect, useRef, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { listModels, presignModelDownload, uploadModelFile } from "@/api/models";
import type { ModelFileItem } from "@/types/api";
import { MyModelsEmptyState } from "./MyModelsEmptyState";
import { MyModelsList } from "./MyModelsList";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { OpenSourceModelsSection } from "./OpenSourceModelsSection";

export function ModelsPage() {
  const { t } = useTranslation("models");
  const { t: tc } = useTranslation("common");
  const [searchParams, setSearchParams] = useSearchParams();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<ModelFileItem[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (searchParams.has("tab")) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setItems(await listModels());
    } catch (e) {
      setError(e instanceof Error ? e.message : t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  function triggerUpload() {
    uploadRef.current?.click();
  }

  async function onPickFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(undefined);
    try {
      await uploadModelFile(file);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("uploadFailed"));
    } finally {
      setUploading(false);
    }
  }

  async function onDownload(id: string) {
    try {
      const { url } = await presignModelDownload(id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("downloadLinkFailed"));
    }
  }

  const hasMyModels = items.length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <ScrollAreaFill className="min-h-0 flex-1 bg-muted/20">
        <div className="px-4 pb-8 pt-4 md:px-8 md:pt-8">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("subtitle")}
            </p>
          </div>

          {error ? (
            <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          ) : null}

          <input
            ref={uploadRef}
            type="file"
            className="hidden"
            disabled={uploading}
            accept=".pt,.pth,.onnx,.ckpt,.bin,.safetensors"
            onChange={(e) => {
              void onPickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          <div className="flex flex-col gap-8">
            {loading ? (
              <p className="py-12 text-center text-sm text-muted-foreground">{tc("loading")}</p>
            ) : hasMyModels ? (
              <MyModelsList
                items={items}
                loading={loading}
                onDownload={(id) => void onDownload(id)}
                onUpload={triggerUpload}
                uploading={uploading}
              />
            ) : (
              <MyModelsEmptyState onUpload={triggerUpload} uploading={uploading} />
            )}
            <OpenSourceModelsSection />
          </div>
        </div>
      </ScrollAreaFill>
    </div>
  );
}
