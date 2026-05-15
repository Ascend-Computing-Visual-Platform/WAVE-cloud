import { useEffect, useMemo, useState } from "react";
import { presignDatasetImage } from "@/api/datasets";

export function usePresignedImage(datasetId: string | undefined, imageId: string | undefined) {
  const [url, setUrl] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  const key = useMemo(() => `${datasetId ?? ""}:${imageId ?? ""}`, [datasetId, imageId]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!datasetId || !imageId) {
        setUrl(undefined);
        setError(undefined);
        return;
      }
      setLoading(true);
      setError(undefined);
      try {
        const res = await presignDatasetImage(datasetId, imageId);
        if (cancelled) return;
        setUrl(res.url);
      } catch (e) {
        if (cancelled) return;
        setUrl(undefined);
        setError(e instanceof Error ? e.message : "预签名失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [key, datasetId, imageId]);

  return { url, error, loading };
}
