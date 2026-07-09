import { useState } from "react";
import { useTranslation } from "react-i18next";
// FORCE_REFRESH_CI_2026
import { useLocation, useNavigate } from "react-router-dom";
import {
  githubAuthorize,
  huaweiConsumerAuthorize,
  huaweiDemoLogin,
  login,
  persistUserSession,
  register,
  wechatAuthorize,
} from "@/api/auth";
import { PRODUCT_NAME } from "@/brand";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MotionFade } from "@/components/ui/motion";
import { LineTabs } from "@/components/ui/line-tabs";

interface OAuthProvider {
  id: string;
  label?: string;
  labelKey?: string;
  icon: string;
  brandColor?: string;
  authorize: () => Promise<{ mode: string; url?: string; message?: string }>;
}

const OAUTH_PROVIDERS: OAuthProvider[] = [
  {
    id: "github",
    label: "GitHub",
    brandColor: "text-zinc-400 group-hover:text-white",
    icon: "M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z",
    authorize: githubAuthorize,
  },
  {
    id: "wechat",
    labelKey: "wechat",
    brandColor: "text-emerald-500 group-hover:text-emerald-400",
    icon: "M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 01.213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.295.295a.326.326 0 00.167-.054l1.903-1.114a.864.864 0 01.717-.098 10.16 10.16 0 002.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 01-1.162 1.178A1.17 1.17 0 014.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 01-1.162 1.178 1.17 1.17 0 01-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 01.598.082l1.584.926a.272.272 0 00.14.045c.134 0 .246-.11.246-.245 0-.06-.024-.12-.04-.178l-.325-1.233a.49.49 0 01.177-.554C23.028 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-7.062-6.122zm-2.18 2.769c.535 0 .969.44.969.982a.976.976 0 01-.969.983.976.976 0 01-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 01-.969.983.976.976 0 01-.969-.983c0-.542.434-.982.97-.982z",
    authorize: wechatAuthorize,
  },
  {
    id: "huawei-consumer",
    labelKey: "huaweiAccount",
    brandColor: "text-rose-500 group-hover:text-rose-400",
    icon: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z",
    authorize: huaweiConsumerAuthorize,
  },
];

export function LoginPage() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/home";

  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<string | null>(null);

  function providerLabel(provider: OAuthProvider): string {
    return provider.label ?? (provider.labelKey ? t(provider.labelKey) : provider.id);
  }

  async function onSubmit() {
    setError(undefined);
    setLoading(true);
    try {
      if (tab === "login") {
        const res = await login(username, password);
        persistUserSession(res, "password");
        void navigate(from, { replace: true });
      } else {
        await register(username, password, displayName || undefined);
        setTab("login");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("failed"));
    } finally {
      setLoading(false);
    }
  }

  async function onOAuthLogin(provider: OAuthProvider) {
    setError(undefined);
    setOauthBusy(provider.id);
    try {
      const info = await provider.authorize();
      if (info.mode === "oauth" && info.url) {
        window.location.assign(info.url);
        return;
      }
      if (info.message) {
        setError(info.message);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : t("oauthFailed", { provider: providerLabel(provider) }),
      );
    } finally {
      setOauthBusy(null);
    }
  }

  async function onHuaweiDemo() {
    setError(undefined);
    setOauthBusy("huawei-iam-demo");
    try {
      const res = await huaweiDemoLogin();
      persistUserSession(res, "huawei");
      void navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : t("huaweiDemoFailed"));
    } finally {
      setOauthBusy(null);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-muted/50 p-6 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-border bg-background p-6 shadow-none md:max-w-3xl md:p-8">
        <h1 className="mb-6 text-center text-2xl font-bold tracking-wide text-primary">
          {PRODUCT_NAME}
        </h1>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:divide-x md:divide-gray-200">
          {/* 左侧栏：原生登录 / 注册表单 */}
          <section className="flex flex-col justify-between md:pr-8">
              <LineTabs
                variant="underline"
                className="mb-4 w-full"
                tabs={[
                  { id: "login" as const, label: t("quickLogin") },
                  { id: "register" as const, label: t("createAccount") },
                ]}
                active={tab}
                onChange={setTab}
              />

              {/* 输入表单 */}
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1" htmlFor="login-username">
                    {t("username")}
                  </label>
                  <Input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    size="sm"
                    placeholder={t("usernamePlaceholder")}
                  />
                </div>

                {tab === "register" && (
                  <MotionFade>
                    <label className="block text-xs font-medium text-zinc-400 mb-1" htmlFor="login-display-name">
                      {t("displayName")}
                    </label>
                    <Input
                      id="login-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      size="sm"
                      placeholder={t("displayNamePlaceholder")}
                    />
                  </MotionFade>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1" htmlFor="login-password">
                    {t("password")}
                  </label>
                  <Input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    size="sm"
                    placeholder={t("passwordPlaceholder")}
                  />
                </div>
              </div>

            <div className="mt-4">
              {error ? (
                <MotionFade className="mb-3 rounded-lg border border-red-500/20 bg-red-950/30 p-2.5 text-xs text-red-400 backdrop-blur-sm dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </MotionFade>
              ) : null}

              <Button
                type="button"
                disabled={loading || username.length < 3 || password.length < 6}
                className="w-full"
                onClick={() => void onSubmit()}
              >
                {loading
                  ? t("processing")
                  : tab === "login"
                    ? t("loginSystem")
                    : t("registerSystem")}
              </Button>
            </div>
          </section>

          <section className="flex flex-col justify-between md:pl-8">
            {/* 移动端专属分割线 */}
            <div className="relative my-4 md:hidden">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/10" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-zinc-900/60 px-2 text-zinc-500">{t("oauthDivider")}</span>
              </div>
            </div>

            <div className="flex h-full flex-col justify-center gap-3.5">
              <p className="mb-1 hidden text-xs font-semibold uppercase tracking-wider text-zinc-500 md:block">
                {t("oauthTitle")}
              </p>
              {OAUTH_PROVIDERS.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  variant="outline"
                  disabled={oauthBusy !== null}
                  className="group w-full justify-center gap-3"
                  onClick={() => void onOAuthLogin(p)}
                >
                  <span className={cn("transition-transform group-hover:scale-110", p.brandColor)}>
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d={p.icon} />
                    </svg>
                  </span>
                  <span>
                    {oauthBusy === p.id
                      ? t("oauthRedirecting")
                      : t("oauthLogin", { provider: providerLabel(p) })}
                  </span>
                </Button>
              ))}

              <div className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={oauthBusy !== null}
                  className="w-full border-dashed"
                  onClick={() => void onHuaweiDemo()}
                >
                  {oauthBusy === "huawei-iam-demo" ? t("huaweiDemoDeploying") : t("huaweiDemo")}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
