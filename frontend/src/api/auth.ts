import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockHuaweiAuthorize, mockHuaweiDemoLogin, mockLogin } from "@/mocks/mockApi";
import type { ApiEnvelope, HuaweiAuthorizeResponse, UserProfile } from "@/types/api";

export type LoginResult = { access_token: string; user: UserProfile };

export function persistUserSession(res: LoginResult, authProvider?: string) {
  localStorage.setItem("access_token", res.access_token);
  localStorage.setItem("username", res.user.username);
  if (authProvider) {
    localStorage.setItem("auth_provider", authProvider);
  }
  if (res.user.avatar_url) {
    localStorage.setItem("avatar_url", res.user.avatar_url);
  } else {
    localStorage.removeItem("avatar_url");
  }
  const email = res.user.email ?? res.user.username;
  if (email.includes("@")) {
    localStorage.setItem("user_email", email);
  } else {
    localStorage.removeItem("user_email");
  }
}

export async function getMe(): Promise<UserProfile> {
  return unwrapApi(api.get<ApiEnvelope<UserProfile>>("/auth/me"));
}

export async function deleteMe(): Promise<{ deleted: boolean }> {
  const response = api.delete<ApiEnvelope<{ deleted: boolean }>>("/auth/me");
  return unwrapApi(response);
}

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

// ---------------------------------------------------------------------------
// Huawei IAM (existing)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// GitHub OAuth
// ---------------------------------------------------------------------------

export async function githubAuthorize(): Promise<HuaweiAuthorizeResponse> {
  return unwrapApi(api.get<ApiEnvelope<HuaweiAuthorizeResponse>>("/auth/github/authorize"));
}

export async function githubExchangeCode(code: string): Promise<LoginResult> {
  return unwrapApi(api.post<ApiEnvelope<LoginResult>>("/auth/github/token", { code }));
}

// ---------------------------------------------------------------------------
// WeChat Open Platform OAuth
// ---------------------------------------------------------------------------

export async function wechatAuthorize(): Promise<HuaweiAuthorizeResponse> {
  return unwrapApi(api.get<ApiEnvelope<HuaweiAuthorizeResponse>>("/auth/wechat/authorize"));
}

export async function wechatExchangeCode(code: string): Promise<LoginResult> {
  return unwrapApi(api.post<ApiEnvelope<LoginResult>>("/auth/wechat/token", { code }));
}

// ---------------------------------------------------------------------------
// Huawei Consumer Account OAuth
// ---------------------------------------------------------------------------

export async function huaweiConsumerAuthorize(): Promise<HuaweiAuthorizeResponse> {
  return unwrapApi(api.get<ApiEnvelope<HuaweiAuthorizeResponse>>("/auth/huawei-consumer/authorize"));
}

export async function huaweiConsumerExchangeCode(code: string): Promise<LoginResult> {
  return unwrapApi(api.post<ApiEnvelope<LoginResult>>("/auth/huawei-consumer/token", { code }));
}
