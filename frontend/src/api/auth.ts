import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockHuaweiAuthorize, mockHuaweiDemoLogin, mockLogin } from "@/mocks/mockApi";
import type { ApiEnvelope, HuaweiAuthorizeResponse, UserProfile } from "@/types/api";

export type LoginResult = { access_token: string; user: UserProfile };

const OAUTH_FLOW_KEY = "wave.oauth.flow";

type OAuthFlowMarker = {
  flow_nonce: string;
  provider: string;
  expires_at: number;
};

function rememberOAuthFlow(info: HuaweiAuthorizeResponse): HuaweiAuthorizeResponse {
  if (info.flow_nonce && info.provider) {
    const marker: OAuthFlowMarker = {
      flow_nonce: info.flow_nonce,
      provider: info.provider,
      expires_at: Date.now() + (info.expires_in ?? 600) * 1000,
    };
    sessionStorage.setItem(OAUTH_FLOW_KEY, JSON.stringify(marker));
  }
  return info;
}

export function verifyAndConsumeOAuthFlow(flowNonce: string, provider: string): boolean {
  const raw = sessionStorage.getItem(OAUTH_FLOW_KEY);
  sessionStorage.removeItem(OAUTH_FLOW_KEY);
  if (!raw) return false;
  try {
    const marker = JSON.parse(raw) as OAuthFlowMarker;
    return marker.flow_nonce === flowNonce
      && marker.provider === provider
      && marker.expires_at > Date.now();
  } catch {
    return false;
  }
}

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

export async function getAccountStats(): Promise<{ account_count: number }> {
  return unwrapApi(api.get<ApiEnvelope<{ account_count: number }>>("/auth/stats"));
}

export async function deleteMe(): Promise<{ deleted: boolean }> {
  const response = api.delete<ApiEnvelope<{ deleted: boolean }>>("/auth/me");
  return unwrapApi(response);
}

// ---------------------------------------------------------------------------
// 账号删除申请（两步流程：申请 → 审核 → 确认）
// ---------------------------------------------------------------------------

export type AccountDeletionRequestItem = {
  id: string;
  request_number: string;
  status: "pending" | "processing" | "completed" | "cancelled";
  created_at: string | null;
  updated_at: string | null;
};

export async function createAccountDeletionRequest(
  reason?: string,
): Promise<AccountDeletionRequestItem> {
  return unwrapApi(
    api.post<ApiEnvelope<AccountDeletionRequestItem>>("/auth/me/deletion-requests", {
      confirmation: "REQUEST ACCOUNT DELETION",
      reason: reason ?? null,
    }),
  );
}

export async function getLatestAccountDeletionRequest(): Promise<AccountDeletionRequestItem | null> {
  return unwrapApi(
    api.get<ApiEnvelope<AccountDeletionRequestItem | null>>("/auth/me/deletion-requests/latest"),
  );
}

export async function cancelAccountDeletionRequest(
  requestId: string,
): Promise<AccountDeletionRequestItem> {
  return unwrapApi(
    api.post<ApiEnvelope<AccountDeletionRequestItem>>(
      `/auth/me/deletion-requests/${requestId}/cancel`,
    ),
  );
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
  const info = await unwrapApi(
    api.get<ApiEnvelope<HuaweiAuthorizeResponse>>("/auth/github/authorize?client=web"),
  );
  return rememberOAuthFlow(info);
}

// ---------------------------------------------------------------------------
// WeChat Open Platform OAuth
// ---------------------------------------------------------------------------

export async function wechatAuthorize(): Promise<HuaweiAuthorizeResponse> {
  const info = await unwrapApi(
    api.get<ApiEnvelope<HuaweiAuthorizeResponse>>("/auth/wechat/authorize?client=web"),
  );
  return rememberOAuthFlow(info);
}

// ---------------------------------------------------------------------------
// Huawei Consumer Account OAuth
// ---------------------------------------------------------------------------

export async function huaweiConsumerAuthorize(): Promise<HuaweiAuthorizeResponse> {
  const info = await unwrapApi(
    api.get<ApiEnvelope<HuaweiAuthorizeResponse>>("/auth/huawei-consumer/authorize?client=web"),
  );
  return rememberOAuthFlow(info);
}

export async function exchangeOAuthGrant(
  grant: string,
  flowNonce: string,
): Promise<LoginResult> {
  return unwrapApi(
    api.post<ApiEnvelope<LoginResult>>("/auth/oauth/grant", {
      grant,
      flow_nonce: flowNonce,
      client: "web",
    }),
  );
}

// ---------------------------------------------------------------------------
// 认证补充：providers / test-login / wechat native（接口层对齐）
// ---------------------------------------------------------------------------

export type AuthProviders = {
  password: boolean;
  test_account: boolean;
  github: boolean;
  wechat: boolean;
  wechat_native: boolean;
  huawei_consumer: boolean;
};

export async function getAuthProviders(): Promise<AuthProviders> {
  return unwrapApi(api.get<ApiEnvelope<AuthProviders>>("/auth/providers"));
}

export async function testLogin(): Promise<LoginResult> {
  return unwrapApi(api.post<ApiEnvelope<LoginResult>>("/auth/test-login"));
}

export type WechatNativeAuthorizeResponse = {
  mode: "native";
  provider: string;
  client: string;
  app_id: string;
  state: string;
  flow_nonce: string;
  expires_in: number;
};

export async function wechatNativeAuthorize(): Promise<WechatNativeAuthorizeResponse> {
  return unwrapApi(
    api.get<ApiEnvelope<WechatNativeAuthorizeResponse>>("/auth/wechat/native/authorize"),
  );
}

export async function wechatNativeCallback(body: {
  flow_nonce: string;
  state: string;
  code: string;
}): Promise<LoginResult> {
  return unwrapApi(api.post<ApiEnvelope<LoginResult>>("/auth/wechat/native/callback", body));
}
