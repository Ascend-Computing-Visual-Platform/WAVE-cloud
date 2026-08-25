import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import {
  getAuthProviders,
  githubAuthorize,
  huaweiConsumerAuthorize,
  huaweiDemoLogin,
  login,
  persistUserSession,
  register,
  testLogin,
  wechatAuthorize,
  type AuthProviders,
} from "@/api/auth";
import { IS_WAVE_CLIENT, PRODUCT_NAME } from "@/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LegalDocumentDialog } from "@/components/privacy/LegalDocumentDialog";
import type { LegalDocumentKind } from "@/privacy/legalContent";

type Tab = "login" | "register";

export function LoginPage() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const requestedFrom = (location.state as { from?: string } | null)?.from;
  const from = !requestedFrom || requestedFrom === "/" ? "/home" : requestedFrom;

  const [tab, setTab] = useState<Tab>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [providers, setProviders] = useState<AuthProviders | null>(null);
  const [legalDocument, setLegalDocument] = useState<LegalDocumentKind | null>(null);

  useState(() => { requestAnimationFrame(() => setMounted(true)); });

  useEffect(() => {
    let cancelled = false;
    void getAuthProviders()
      .then((p) => { if (!cancelled) setProviders(p); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  async function handleTestLogin() {
    setOauthBusy("test-login");
    setError(undefined);
    try {
      const res = await testLogin();
      persistUserSession(res, "test");
      void navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : t("oauthFailed", { provider: "test" }));
    } finally {
      setOauthBusy(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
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

  async function handleOAuth(
    id: string,
    authorize: () => Promise<{ mode: string; url?: string; message?: string }>,
    label: string,
  ) {
    setError(undefined);
    setOauthBusy(id);
    try {
      const info = await authorize();
      if (info.mode === "oauth" && info.url) { window.location.assign(info.url); return; }
      if (info.message) setError(info.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("oauthFailed", { provider: label }));
    } finally {
      setOauthBusy(null);
    }
  }

  async function handleHuaweiDemo() {
    setError(undefined);
    setOauthBusy("huawei-demo");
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
    <div className="relative flex min-h-full flex-col overflow-hidden bg-[var(--surface-container-lowest)]">
      {/* ── Animated background mesh ── */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div
          className="absolute -top-1/4 left-1/4 h-[600px] w-[600px] animate-[float_12s_ease-in-out_infinite] rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle, var(--primary) 0%, transparent 70%)" }}
        />
        <div
          className="absolute top-1/3 -right-1/4 h-[500px] w-[500px] animate-[float_16s_ease-in-out_infinite_2s] rounded-full opacity-15 blur-3xl"
          style={{ background: "radial-gradient(circle, #7c4dff 0%, transparent 70%)" }}
        />
        <div
          className="absolute -bottom-1/4 left-1/3 h-[400px] w-[400px] animate-[float_14s_ease-in-out_infinite_-4s] rounded-full opacity-10 blur-3xl"
          style={{ background: "radial-gradient(circle, #3b82f6 0%, transparent 70%)" }}
        />
        <div
          className="absolute bottom-0 right-0 h-[300px] w-[300px] animate-[float_10s_ease-in-out_infinite_6s] rounded-full opacity-15 blur-3xl"
          style={{ background: "radial-gradient(circle, var(--primary) 0%, transparent 70%)" }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,var(--surface-container-highest)_1px,transparent_1px)] bg-[size:32px_32px] opacity-30" />
      </div>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-10 px-6 py-16 md:flex-row md:gap-20">
        {/* ── 左：Logo（无容器，浅色/深色双图切换）── */}
        <div className={cn(
          "flex w-full max-w-[520px] items-center justify-center transition-all duration-500",
          mounted ? "scale-100 opacity-100" : "scale-90 opacity-0",
        )}>
          <img
            src="/wave.png"
            alt={PRODUCT_NAME}
            className="h-[420px] w-auto object-contain dark:hidden md:h-[560px]"
          />
          <img
            src="/wave_dark.png"
            alt={PRODUCT_NAME}
            className="hidden h-[420px] w-auto object-contain dark:block md:h-[560px]"
          />
        </div>

        {/* ── 右：标题 + 表单 ── */}
        <div className={cn(
          "flex w-full max-w-[420px] flex-col gap-8 transition-all duration-700",
          mounted ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
        )}>
          <div className="text-center md:text-left">
            <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-foreground">
              {tab === "login" ? t("signIn") : t("createAccount")}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {tab === "login"
                ? t("signInDesc", { product: PRODUCT_NAME })
                : t("createAccountDesc", { product: PRODUCT_NAME })}
            </p>
          </div>

          {/* ── Form ── */}
          <form onSubmit={(e) => { void handleSubmit(e); }} className="flex w-full flex-col gap-5">
            {tab === "register" && (
              <Field id="login-display-name" label={t("displayName")} placeholder={t("displayNamePlaceholder")} value={displayName} onChange={setDisplayName} />
            )}

            <Field id="login-username" label={t("username")} placeholder={t("usernamePlaceholder")} value={username} onChange={setUsername} />
            <Field id="login-password" label={t("password")} placeholder={t("passwordPlaceholder")} value={password} onChange={setPassword} type="password" />

            {error && (
              <div className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive animate-in fade-in-0 slide-in-from-top-4 duration-300" role="alert">
                <i className="fas fa-circle-exclamation mr-1.5 text-xs" aria-hidden />
                {error}
              </div>
            )}

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {tab === "login" ? t("noAccount") : t("hasAccount")}
              </span>
              <button
                type="button"
                className="font-medium text-primary underline-offset-4 transition-colors hover:text-primary/80 hover:underline"
                onClick={() => { setTab(tab === "login" ? "register" : "login"); setError(undefined); }}
              >
                {tab === "login" ? t("createAccount") : t("quickLogin")}
              </button>
            </div>

            <Button
              type="submit"
              variant="default"
              size="lg"
              className="w-full"
              disabled={loading || username.length < 3 || password.length < 6}
              ripple={false}
            >
              <span className={cn("transition-all", loading && "opacity-0")}>
                {tab === "login" ? t("signIn") : t("registerSystem")}
              </span>
              {loading && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <i className="fas fa-circle-notch animate-spin" aria-hidden />
                </span>
              )}
            </Button>
          </form>

          {IS_WAVE_CLIENT ? (
            <div className="w-full rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
              <i className="fas fa-shield-halved mr-2 text-primary" aria-hidden />
              离线隐私模式：账户、训练数据和模型仅保存在本机。
            </div>
          ) : (
            <>
              {/* ── Divider ── */}
              <div className="flex w-full items-center gap-3">
                <div className="h-px flex-1 bg-[var(--divider)]" />
                <span className="text-xs text-muted-foreground">{t("or")}</span>
                <div className="h-px flex-1 bg-[var(--divider)]" />
              </div>

              {/* ── Third‑party ── */}
              <div className="flex w-full flex-col gap-3">
                {providers?.github !== false ? (
                  <SocialButton
                    busy={oauthBusy}
                    id="github"
                    icon={<i className="fab fa-github text-xl" />}
                    label={t("continueWith", { provider: "GitHub" })}
                    onClick={() => { void handleOAuth("github", githubAuthorize, "GitHub"); }}
                  />
                ) : null}
                {providers?.wechat !== false ? (
                  <SocialButton
                    busy={oauthBusy}
                    id="wechat"
                    icon={<i className="fab fa-weixin text-xl text-emerald-500" />}
                    label={t("continueWith", { provider: t("wechat") })}
                    onClick={() => { void handleOAuth("wechat", wechatAuthorize, t("wechat")); }}
                  />
                ) : null}
                {providers?.huawei_consumer !== false ? (
                  <SocialButton
                    busy={oauthBusy}
                    id="huawei-consumer"
                    icon={<i className="fas fa-cloud text-xl text-rose-500" />}
                    label={t("continueWith", { provider: t("huaweiAccount") })}
                    onClick={() => { void handleOAuth("huawei-consumer", huaweiConsumerAuthorize, t("huaweiAccount")); }}
                  />
                ) : null}
              </div>

              {/* ── Demo / Test ── */}
              <div className="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1">
                {providers?.test_account ? (
                  <button
                    type="button"
                    disabled={oauthBusy !== null}
                    className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-40"
                    onClick={() => void handleTestLogin()}
                  >
                    {oauthBusy === "test-login" ? t("testLoginDeploying") : t("testLogin")}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={oauthBusy !== null}
                  className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-40"
                  onClick={() => void handleHuaweiDemo()}
                >
                  {oauthBusy === "huawei-demo" ? t("huaweiDemoDeploying") : t("huaweiDemo")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Footer ── */}
      <footer className="relative z-10 flex flex-col items-center justify-center gap-2 px-4 py-6 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <span>&copy; {PRODUCT_NAME}</span>
          <span aria-hidden>&middot;</span>
          <button type="button" onClick={() => setLegalDocument("privacy")} className="underline-offset-4 hover:text-foreground hover:underline transition-colors">{t("privacy")}</button>
          <span aria-hidden>&middot;</span>
          <button type="button" onClick={() => setLegalDocument("agreement")} className="underline-offset-4 hover:text-foreground hover:underline transition-colors">{t("terms")}</button>
        </div>
        {!IS_WAVE_CLIENT ? (
          <a
            href="https://beian.miit.gov.cn"
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            湘ICP备2026034689号
          </a>
        ) : null}
      </footer>
      <LegalDocumentDialog document={legalDocument} onClose={() => setLegalDocument(null)} />
    </div>
  );
}

/* ── Input field ── */
function Field({
  id, label, placeholder, value, onChange, type = "text",
}: {
  id: string; label: string; placeholder: string; value: string; onChange: (v: string) => void; type?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm text-foreground" htmlFor={id}>{label}</label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-14 text-base"
      />
    </div>
  );
}

/* ── Social login button ── */
function SocialButton({
  id, busy, icon, label, onClick,
}: {
  id: string; busy: string | null; icon: ReactNode; label: string; onClick: () => void;
}) {
  const isLoading = busy === id;
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={busy !== null}
      onClick={onClick}
    >
      {isLoading ? <i className="fas fa-circle-notch animate-spin text-base" aria-hidden /> : icon}
      <span>{label}</span>
    </Button>
  );
}
