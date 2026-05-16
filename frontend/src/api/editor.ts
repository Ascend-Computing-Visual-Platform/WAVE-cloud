import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockTranslateDsl } from "@/mocks/mockApi";
import type { ApiEnvelope, TranslateDslResponse } from "@/types/api";
import type { DslDocument } from "@/types/dsl";

export async function translateDsl(dsl: DslDocument): Promise<TranslateDslResponse> {
  if (isMockEnabled()) {
    const res = await mockTranslateDsl(dsl);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.post<ApiEnvelope<TranslateDslResponse>>("/model/dsl/translate", dsl));
}
