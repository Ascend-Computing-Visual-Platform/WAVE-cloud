import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export type DetectResult = {
  filename: string;
  content_type: string;
  size_bytes: number;
  detections: Array<{
    label: string;
    confidence: number;
    bbox: { x: number; y: number; width: number; height: number };
  }>;
  stub: boolean;
};

export async function detectImage(file: File): Promise<DetectResult> {
  const fd = new FormData();
  fd.set("file", file);
  return unwrapApi(api.post<ApiEnvelope<DetectResult>>("/detect", fd));
}
