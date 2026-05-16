import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { huaweiExchangeCode } from "@/api/auth";

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [msg, setMsg] = useState("正在处理华为 IAM 回调…");

  useEffect(() => {
    const code = params.get("code");
    const err = params.get("error");
    let cancelled = false;
    async function run() {
      if (err) {
        setMsg(`登录失败：${err}`);
        return;
      }
      if (!code) {
        setMsg("缺少授权 code，请从登录页重新发起。");
        return;
      }
      try {
        const res = await huaweiExchangeCode(code);
        if (cancelled) return;
        localStorage.setItem("access_token", res.access_token);
        localStorage.setItem("username", res.user.username);
        navigate("/datasets", { replace: true });
      } catch (e) {
        if (!cancelled) setMsg(e instanceof Error ? e.message : "交换令牌失败");
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [navigate, params]);

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-zinc-950 p-6 text-zinc-200">
      <p className="text-sm">{msg}</p>
      <p className="mt-4 max-w-md text-center text-xs text-zinc-500">
        开发环境可在后端开启 <code className="text-zinc-300">HUAWEI_IAM_DEMO</code>，或使用登录页的「IAM 演示登录」跳过 OIDC。
      </p>
    </div>
  );
}
