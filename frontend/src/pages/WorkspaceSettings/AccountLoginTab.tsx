import { useCallback, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { getMe } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { getSessionUsername } from "@/lib/sessionUser";
import { clearAuthSession } from "@/lib/authSession";
import { ChangeEmailDialog } from "@/components/dialogs/ChangeEmailDialog";
import { DeleteAccountDialog } from "@/components/dialogs/DeleteAccountDialog";

const PRIVACY_OPT_OUT_KEY = "privacy_opt_out_rfuid_linking";

const PROVIDER_LABELS: Record<string, string> = {
  github: "Github",
  wechat: "微信",
  huawei: "华为 IAM",
  "huawei-consumer": "华为账号",
  password: "WAVE",
};

function authProviderLabel(): string {
  const stored = localStorage.getItem("auth_provider");
  if (stored && PROVIDER_LABELS[stored]) return PROVIDER_LABELS[stored];
  const avatar = localStorage.getItem("avatar_url") ?? "";
  if (avatar.includes("githubusercontent")) return "Github";
  return "WAVE";
}

export function AccountLoginTab() {
  const { t } = useTranslation("workspace");
  const navigate = useNavigate();
  const privacyId = useId();
  const [username, setUsername] = useState(getSessionUsername());
  const [avatarUrl, setAvatarUrl] = useState(localStorage.getItem("avatar_url"));
  const [email, setEmail] = useState(localStorage.getItem("user_email"));
  const provider = authProviderLabel();
  const [changeEmailOpen, setChangeEmailOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getMe()
      .then((profile) => {
        if (cancelled) return;
        setUsername(profile.display_name ?? profile.username);
        if (profile.avatar_url) {
          localStorage.setItem("avatar_url", profile.avatar_url);
          setAvatarUrl(profile.avatar_url);
        }
        const mail = profile.email ?? profile.username;
        if (mail.includes("@")) {
          localStorage.setItem("user_email", mail);
          setEmail(mail);
        }
      })
      .catch(() => {
        /* 保留 localStorage 缓存 */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [privacyOptOut, setPrivacyOptOut] = useState(() => {
    try {
      return localStorage.getItem(PRIVACY_OPT_OUT_KEY) === "true";
    } catch {
      return false;
    }
  });

  const signOut = useCallback(() => {
    clearAuthSession();
    void navigate("/login", { replace: true });
  }, [navigate]);

  function onPrivacyChange(checked: boolean) {
    setPrivacyOptOut(checked);
    try {
      localStorage.setItem(PRIVACY_OPT_OUT_KEY, checked ? "true" : "false");
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="mx-auto w-full max-w-[900px] p-6 pb-10 md:px-8">
      <div className="flex items-center gap-3 pb-6">
        <Link to="/home" className="flex size-10 items-center justify-center rounded-full transition-colors hover:bg-[var(--state-hover)] text-muted-foreground hover:text-foreground" aria-label="返回首页">
          <i className="far fa-arrow-left text-lg" aria-hidden />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("yourProfile")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("signedInWith", { provider })}</p>
        </div>
      </div>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        <div className="flex flex-col gap-6">
          <div className="mb-1 flex flex-wrap items-center gap-4 rounded-[var(--radius-md)] bg-[var(--surface-container-high)] p-4 md:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt=""
                  className="size-12 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
                  aria-hidden
                >
                  {username.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="flex min-w-0 flex-col break-all">
                <div className="font-medium">{username}</div>
                {email ? <div className="text-sm text-muted-foreground">{email}</div> : null}
              </div>
            </div>

            <Button type="button" variant="outline" size="sm" className="gap-2" onClick={signOut}>
              <i className="far fa-right-from-bracket" aria-hidden />
              {t("signOut")}
            </Button>
          </div>

          <section className="flex flex-col gap-3 border-t border-[var(--divider)] pt-4">
            <h3 className="text-[0.9375rem] font-semibold text-foreground">{t("modifyAccount")}</h3>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => setChangeEmailOpen(true)}
              >
                <i className="far fa-envelope" aria-hidden />
                {t("changeEmail")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-2 border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setDeleteAccountOpen(true)}
              >
                <i className="far fa-user-slash" aria-hidden />
                {t("deleteAccount")}
              </Button>
            </div>
          </section>

          <section className="flex flex-col gap-3 border-t border-[var(--divider)] pt-4">
            <h3 className="text-[0.9375rem] font-semibold text-foreground">{t("privacy")}</h3>
            <div className="flex items-start gap-3">
              <Checkbox
                id={privacyId}
                checked={privacyOptOut}
                onCheckedChange={(c) => onPrivacyChange(c === true)}
                className="mt-0.5"
              />
              <label htmlFor={privacyId} className="flex cursor-pointer flex-col gap-1 text-sm">
                <span className="font-semibold text-foreground">{t("privacyOptOutTitle")}</span>
                <span className="font-normal text-muted-foreground">{t("privacyOptOutDesc")}</span>
              </label>
            </div>
          </section>
        </div>
      </div>

      <ChangeEmailDialog open={changeEmailOpen} onOpenChange={setChangeEmailOpen} />
      <DeleteAccountDialog open={deleteAccountOpen} onOpenChange={setDeleteAccountOpen} />
    </div>
  );
}
