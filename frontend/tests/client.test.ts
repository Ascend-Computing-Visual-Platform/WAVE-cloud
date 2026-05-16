import type { AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import type { ApiEnvelope } from "@/types/api";
import { unwrapApi } from "@/api/client";

describe("unwrapApi", () => {
  it("returns data when ok is true", async () => {
    const envelope: ApiEnvelope<{ id: number }> = { ok: true, data: { id: 1 } };
    const promise = Promise.resolve({ data: envelope } as AxiosResponse<
      ApiEnvelope<{ id: number }>
    >);
    await expect(unwrapApi(promise)).resolves.toEqual({ id: 1 });
  });

  it("throws when ok is false", async () => {
    const envelope: ApiEnvelope<null> = { ok: false, error: "bad request" };
    const promise = Promise.resolve({ data: envelope } as AxiosResponse<ApiEnvelope<null>>);
    await expect(unwrapApi(promise)).rejects.toThrow("bad request");
  });
});
