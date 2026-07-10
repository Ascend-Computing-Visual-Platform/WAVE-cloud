import { api, isMockEnabled, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export type ParsedTemplate = {
  title: string;
  labels: Array<{ value: string; background: string }>;
  labels_name?: string;
  image_name: string;
  image_value: string;
};

export type TemplatePreviewResponse = {
  label_config_xml: string;
  parsed: ParsedTemplate;
  updated_at: string | null;
};

export type ImagePreviewResponse = {
  url: string | null;
  expires_at: string | null;
  source: "obs" | "local" | "default";
  default_url?: string;
};

export type PreviewHealthResponse = {
  status: string;
  has_custom_template: boolean;
  has_custom_image: boolean;
  template_source: string;
  image_source: string;
  checked_at: string;
};

const MOCK_TEMPLATE: TemplatePreviewResponse = {
  label_config_xml: `<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image">
    <Label value="Airbus" background="blue"/>
    <Label value="Boeing" background="red"/>
  </PolygonLabels>
</View>`,
  parsed: {
    title: "Label the image with polygons",
    labels: [
      { value: "Airbus", background: "blue" },
      { value: "Boeing", background: "red" },
    ],
    labels_name: "label",
    image_name: "image",
    image_value: "$image",
  },
  updated_at: null,
};

const MOCK_IMAGE: ImagePreviewResponse = {
  url: null,
  expires_at: null,
  source: "default",
  default_url:
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
        <rect width="800" height="600" fill="#1e1e2e"/>
        <text x="400" y="300" text-anchor="middle" dominant-baseline="middle"
              font-family="system-ui,sans-serif" font-size="20" fill="#6c6c8a">
          图片加载中...
        </text>
      </svg>`,
    ),
};

const MOCK_HEALTH: PreviewHealthResponse = {
  status: "ready",
  has_custom_template: false,
  has_custom_image: false,
  template_source: "default",
  image_source: "default",
  checked_at: new Date().toISOString(),
};

export async function getPreviewTemplate(
  workspaceSlug: string,
  projectSlug: string,
): Promise<TemplatePreviewResponse> {
  if (isMockEnabled()) return MOCK_TEMPLATE;
  return unwrapApi(
    api.get<ApiEnvelope<TemplatePreviewResponse>>(
      `/workspaces/${workspaceSlug}/projects/${projectSlug}/preview/template`,
    ),
  );
}

export async function updatePreviewTemplate(
  workspaceSlug: string,
  projectSlug: string,
  labelConfigXml: string,
): Promise<TemplatePreviewResponse> {
  if (isMockEnabled()) return { ...MOCK_TEMPLATE, label_config_xml: labelConfigXml };
  return unwrapApi(
    api.put<ApiEnvelope<TemplatePreviewResponse>>(
      `/workspaces/${workspaceSlug}/projects/${projectSlug}/preview/template`,
      { label_config_xml: labelConfigXml },
    ),
  );
}

export async function getPreviewImage(
  workspaceSlug: string,
  projectSlug: string,
): Promise<ImagePreviewResponse> {
  if (isMockEnabled()) return MOCK_IMAGE;
  return unwrapApi(
    api.get<ApiEnvelope<ImagePreviewResponse>>(
      `/workspaces/${workspaceSlug}/projects/${projectSlug}/preview/image`,
    ),
  );
}

export async function getPreviewHealth(
  workspaceSlug: string,
  projectSlug: string,
): Promise<PreviewHealthResponse> {
  if (isMockEnabled()) return MOCK_HEALTH;
  return unwrapApi(
    api.get<ApiEnvelope<PreviewHealthResponse>>(
      `/workspaces/${workspaceSlug}/projects/${projectSlug}/preview/health`,
    ),
  );
}

export async function logPreviewEvent(
  workspaceSlug: string,
  projectSlug: string,
  event: string,
  detail?: string,
): Promise<void> {
  if (isMockEnabled()) return;
  await unwrapApi(
    api.post<ApiEnvelope<{ logged: boolean }>>(
      `/workspaces/${workspaceSlug}/projects/${projectSlug}/preview/events`,
      { event, detail, timestamp: new Date().toISOString() },
    ),
  );
}
