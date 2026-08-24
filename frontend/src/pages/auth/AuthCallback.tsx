import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  exchangeOAuthGrant,
  huaweiExchangeCode,
  persistUserSession,
  type LoginResult,
  verifyAndConsumeOAuthFlow,
} from "@/api/auth";

const PROVIDER_LABELS: Record<string, string> = {
  huawei: "华为 IAM",
  github: "GitHub",
  wechat: "微信",
  "huawei-consumer": "华为账号",
};

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const provider = params.get("provider") || "huawei";
  const label = PROVIDER_LABELS[provider] || provider;
  const [msg, setMsg] = useState(`正在处理${label}回调…`);

  useEffect(() => {
    const code = params.get("code");
    const grant = params.get("grant");
    const flow = params.get("flow");
    const err = params.get("error");
    let cancelled = false;
    async function run() {
      if (err) {
        setMsg(`登录失败：${err}`);
        return;
      }
      try {
        let res: LoginResult;
        if (grant && flow) {
          if (!verifyAndConsumeOAuthFlow(flow, provider)) {
            setMsg("登录状态不匹配或已经过期，请从登录页重新发起。");
            return;
          }
          res = await exchangeOAuthGrant(grant, flow);
        } else if (provider === "huawei" && code) {
          // Enterprise Huawei IAM OIDC remains a separate configured flow.
          res = await huaweiExchangeCode(code);
        } else {
          setMsg("缺少安全登录票据，请从登录页重新发起。");
          return;
        }
        if (cancelled) return;
        persistUserSession(res, provider);
        void navigate("/home", { replace: true });
      } catch (e) {
        if (!cancelled) setMsg(e instanceof Error ? e.message : "交换令牌失败");
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [navigate, params, provider]);

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-background p-6 text-foreground">
      <p className="text-sm">{msg}</p>
      <p className="mt-4 max-w-md text-center text-xs text-muted-foreground">
        开发环境可在后端开启 <code className="text-foreground">HUAWEI_IAM_DEMO</code>，或使用登录页的「IAM 演示登录」跳过 OIDC。
      </p>
    </div>
  );
}
