import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { huaweiAuthorize, huaweiDemoLogin, login, register } from "@/api/auth";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/datasets";

  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [iamBusy, setIamBusy] = useState(false);

  const title = useMemo(() => (tab === "login" ? "登录" : "注册"), [tab]);

  async function onSubmit() {
    setError(undefined);
    setLoading(true);
    try {
      if (tab === "login") {
        const res = await login(username, password);
        localStorage.setItem("access_token", res.access_token);
        localStorage.setItem("username", res.user.username);
        navigate(from, { replace: true });
      } else {
        await register(username, password, displayName || undefined);
        setTab("login");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "失败");
    } finally {
      setLoading(false);
    }
  }

  async function onHuaweiIam() {
    setError(undefined);
    setIamBusy(true);
    try {
      const info = await huaweiAuthorize();
      if (info.mode === "oidc" && info.url) {
        window.location.assign(info.url);
        return;
      }
      if (info.mode === "demo" || info.message) {
        setError("当前为演示/未配置 OIDC：请使用下方「IAM 演示登录」或配置 OIDC_ISSUER 等环境变量。");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "获取授权地址失败");
    } finally {
      setIamBusy(false);
    }
  }

  async function onHuaweiDemo() {
    setError(undefined);
    setIamBusy(true);
    try {
      const res = await huaweiDemoLogin();
      localStorage.setItem("access_token", res.access_token);
      localStorage.setItem("username", res.user.username);
      navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "演示登录失败（需后端开启 HUAWEI_IAM_DEMO 或关闭 Mock 联调）");
    } finally {
      setIamBusy(false);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-zinc-950 p-6 text-zinc-50">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900/40 p-6 shadow-2xl ring-1 ring-white/10 backdrop-blur">
        <div className="mb-6 text-center">
          <div className="text-lg font-semibold">EdgeDistillDet</div>
          <div className="mt-1 text-sm text-zinc-400">华为 IAM + OBS + CodeArts 示例（可 Mock）</div>
        </div>
        <div className="mb-4 space-y-2 rounded-lg border border-white/10 bg-black/20 p-3">
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">华为 IAM</div>
          <button
            type="button"
            disabled={iamBusy}
            className="w-full rounded-md bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-white/15 disabled:opacity-40"
            onClick={() => void onHuaweiIam()}
          >
            {iamBusy ? "处理中…" : "跳转 OIDC 授权（已配置 issuer 时）"}
          </button>
          <button
            type="button"
            disabled={iamBusy}
            className="w-full rounded-md bg-emerald-700/80 px-3 py-2 text-sm text-white hover:bg-emerald-600 disabled:opacity-40"
            onClick={() => void onHuaweiDemo()}
          >
            IAM 演示登录（后端 HUAWEI_IAM_DEMO）
          </button>
        </div>
        <div className="mb-4 flex rounded-lg bg-black/30 p-1 ring-1 ring-white/10">
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-2 text-sm ${tab === "login" ? "bg-white/10 text-white" : "text-zinc-300"}`}
            onClick={() => setTab("login")}
          >
            登录
          </button>
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-2 text-sm ${tab === "register" ? "bg-white/10 text-white" : "text-zinc-300"}`}
            onClick={() => setTab("register")}
          >
            注册
          </button>
        </div>
        <div className="space-y-3">
          <label className="block text-sm text-zinc-300">
            用户名
            <input
              className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500/40"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </label>
          <label className="block text-sm text-zinc-300">
            密码
            <input
              className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500/40"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete={tab === "login" ? "current-password" : "new-password"}
            />
          </label>
          {tab === "register" ? (
            <label className="block text-sm text-zinc-300">
              显示名（可选）
              <input
                className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500/40"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
          ) : null}
          {error ? <div className="text-sm text-red-300">{error}</div> : null}
          <button
            type="button"
            disabled={loading || username.length < 3 || password.length < 6}
            className="mt-2 w-full rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => void onSubmit()}
          >
            {loading ? "处理中…" : title}
          </button>
        </div>
      </div>
    </div>
  );
}
