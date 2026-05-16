import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockHuaweiAuthorize, mockHuaweiDemoLogin, mockLogin } from "@/mocks/mockApi";
import type { ApiEnvelope, HuaweiAuthorizeResponse, UserProfile } from "@/types/api";

export type LoginResult = { access_token: string; user: UserProfile };

export async function login(username: string, password: string): Promise<LoginResult> {
  if (isMockEnabled()) {
    const env = await mockLogin(username);
    if (!env.ok) throw new Error(env.error);
    return env.data;
  }
  const body = new URLSearchParams();
  body.set("username", username);
  body.set("password", password);
  return unwrapApi(
    api.post<ApiEnvelope<LoginResult>>("/auth/login", body, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
  );
}

export async function register(username: string, password: string, display_name?: string): Promise<UserProfile> {
  if (isMockEnabled()) {
    return { id: 2, username, display_name: display_name ?? username, created_at: new Date().toISOString() };
  }
  return unwrapApi(
    api.post<ApiEnvelope<UserProfile>>("/auth/register", { username, password, display_name }),
  );
}

export async function huaweiAuthorize(): Promise<HuaweiAuthorizeResponse> {
  if (isMockEnabled()) {
    const res = await mockHuaweiAuthorize();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<HuaweiAuthorizeResponse>>("/auth/huawei/authorize"));
}

export async function huaweiExchangeCode(code: string): Promise<LoginResult> {
  if (isMockEnabled()) {
    return huaweiDemoLogin();
  }
  return unwrapApi(api.post<ApiEnvelope<LoginResult>>("/auth/huawei/token", { code }));
}

export async function huaweiDemoLogin(): Promise<LoginResult> {
  if (isMockEnabled()) {
    const res = await mockHuaweiDemoLogin();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.post<ApiEnvelope<LoginResult>>("/auth/huawei/demo", {}));
}
