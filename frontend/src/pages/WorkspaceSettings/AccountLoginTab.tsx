import { useCallback, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { getMe } from "@/api/auth";
import {
  deleteObsStorageConfiguration,
  getObsStorageConfiguration,
  saveObsStorageConfiguration,
} from "@/api/storage";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { getSessionUsername } from "@/lib/sessionUser";
import { clearAuthSession } from "@/lib/authSession";
import { ChangeEmailDialog } from "@/components/dialogs/ChangeEmailDialog";
import { DeleteAccountDialog } from "@/components/dialogs/DeleteAccountDialog";
import { AccountDeletionRequestSection } from "./AccountDeletionRequestSection";
import { settingsPageClass } from "./planBillingConstants";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { LegalDocumentDialog } from "@/components/privacy/LegalDocumentDialog";
import type { LegalDocumentKind } from "@/privacy/legalContent";
import { withdrawPrivacyConsent } from "@/privacy/privacyConsent";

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
  const [obsLoading, setObsLoading] = useState(true);
  const [obsConfigured, setObsConfigured] = useState(false);
  const [obsUrl, setObsUrl] = useState("");
  const [obsAccessKey, setObsAccessKey] = useState("");
  const [obsSecretKey, setObsSecretKey] = useState("");
  const [obsSaving, setObsSaving] = useState(false);
  const [legalDocument, setLegalDocument] = useState<LegalDocumentKind | null>(null);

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


  useEffect(() => {
    let cancelled = false;
    void getObsStorageConfiguration()
      .then((configuration) => {
        if (cancelled) return;
        setObsConfigured(configuration.configured);
        setObsUrl(configuration.obs_url ?? "");
      })
      .catch(() => {
        if (!cancelled) toast.error(t("obsStorageLoadFailed"));
      })
      .finally(() => {
        if (!cancelled) setObsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function saveObsStorage() {
    if (!obsUrl.trim() || !obsAccessKey.trim() || !obsSecretKey.trim()) {
      toast.error(t("obsStorageFieldsRequired"));
      return;
    }
    setObsSaving(true);
    try {
      const configuration = await saveObsStorageConfiguration({
        obs_url: obsUrl.trim(),
        access_key: obsAccessKey.trim(),
        secret_key: obsSecretKey,
      });
      setObsConfigured(configuration.configured);
      setObsUrl(configuration.obs_url ?? "");
      setObsAccessKey("");
      setObsSecretKey("");
      toast.success(t("obsStorageSaved"));
    } catch {
      toast.error(t("obsStorageSaveFailed"));
    } finally {
      setObsSaving(false);
    }
  }

  async function removeObsStorage() {
    if (!confirm(t("obsStorageDeleteConfirm"))) return;
    setObsSaving(true);
    try {
      await deleteObsStorageConfiguration();
      setObsConfigured(false);
      setObsUrl("");
      setObsAccessKey("");
      setObsSecretKey("");
      toast.success(t("obsStorageDeleted"));
    } catch {
      toast.error(t("obsStorageDeleteFailed"));
    } finally {
      setObsSaving(false);
    }
  }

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

  function withdrawConsent() {
    if (!confirm("撤回后将退出当前账号并清除本地会话，但不会删除服务器已有数据。确定撤回吗？")) return;
    clearAuthSession();
    withdrawPrivacyConsent();
    void navigate("/login", { replace: true });
  }

  return (
    <ScrollAreaFill className="min-h-0 flex-1">
      <div className={settingsPageClass}>
      <p className="text-sm text-muted-foreground mb-4">{t("signedInWith", { provider })}</p>

      {/* Profile */}
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container-high)] p-5 shadow-none mb-6">
        <div className="flex flex-wrap items-center gap-4">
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
      </div>

      {/* Modify Account */}
      <h2 className="text-base font-semibold text-foreground mb-4">{t("modifyAccount")}</h2>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none mb-6">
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
      </div>

      {/* 账号删除申请（两步流程：申请 → 人工审核 → 执行） */}
      <AccountDeletionRequestSection />


      {/* Account object storage */}
      <h2 className="text-base font-semibold text-foreground mb-4">{t("obsStorageTitle")}</h2>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none mb-6">
        <div className="mb-4 flex items-center gap-2 text-sm">
          <span className={"inline-block size-2 rounded-full " + (obsConfigured ? "bg-emerald-500" : "bg-amber-400")} />
          <span className="font-medium text-foreground">
            {obsConfigured ? t("obsStorageConfigured") : t("obsStorageNotConfigured")}
          </span>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">{t("obsStorageDesc")}</p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
            <span className="font-medium text-foreground">OBS URL</span>
            <input
              value={obsUrl}
              onChange={(event) => setObsUrl(event.target.value)}
              placeholder="https://bucket.obs.cn-east-3.myhuaweicloud.com"
              disabled={obsLoading || obsSaving}
              className="h-10 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-3 text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-foreground">Access Key</span>
            <input
              type="password"
              value={obsAccessKey}
              onChange={(event) => setObsAccessKey(event.target.value)}
              autoComplete="off"
              disabled={obsLoading || obsSaving}
              className="h-10 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-3 text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-foreground">Secret Key</span>
            <input
              type="password"
              value={obsSecretKey}
              onChange={(event) => setObsSecretKey(event.target.value)}
              autoComplete="new-password"
              disabled={obsLoading || obsSaving}
              className="h-10 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-3 text-foreground outline-none focus:border-primary"
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={obsLoading || obsSaving} onClick={() => void saveObsStorage()}>
            {obsSaving ? t("obsStorageSaving") : t("obsStorageSave")}
          </Button>
          {obsConfigured ? (
            <Button type="button" variant="outline" size="sm" disabled={obsSaving} onClick={() => void removeObsStorage()}>
              {t("obsStorageDelete")}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Privacy */}
      <h2 className="text-base font-semibold text-foreground mb-4">{t("privacy")}</h2>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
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
        <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--divider)] pt-5">
          <Button type="button" variant="outline" size="sm" onClick={() => setLegalDocument("privacy")}>查看隐私政策</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setLegalDocument("agreement")}>查看用户协议</Button>
          <Button type="button" variant="outline" size="sm" className="border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={withdrawConsent}>撤回隐私同意</Button>
        </div>
      </div>

      <ChangeEmailDialog open={changeEmailOpen} onOpenChange={setChangeEmailOpen} />
      <DeleteAccountDialog open={deleteAccountOpen} onOpenChange={setDeleteAccountOpen} />
      <LegalDocumentDialog document={legalDocument} onClose={() => setLegalDocument(null)} />
      </div>
    </ScrollAreaFill>
  );
}
