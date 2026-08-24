import { type ReactNode, useEffect, useState } from "react";
import { IS_WAVE_CLIENT, PRODUCT_NAME } from "@/brand";
import { Button } from "@/components/ui/button";
import { LegalDocumentDialog } from "./LegalDocumentDialog";
import type { LegalDocumentKind } from "@/privacy/legalContent";
import { grantPrivacyConsent, hasCurrentPrivacyConsent, PRIVACY_CONSENT_CHANGED_EVENT } from "@/privacy/privacyConsent";

export function PrivacyConsentGate({ children }: { children: ReactNode }) {
  const [consented, setConsented] = useState(hasCurrentPrivacyConsent);
  const [document, setDocument] = useState<LegalDocumentKind | null>(null);
  useEffect(() => {
    const refresh = () => setConsented(hasCurrentPrivacyConsent());
    window.addEventListener(PRIVACY_CONSENT_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener(PRIVACY_CONSENT_CHANGED_EVENT, refresh); window.removeEventListener("storage", refresh); };
  }, []);
  if (consented) return children;
  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden bg-[var(--surface-container-lowest)] px-6 py-12">
      <div className="pointer-events-none absolute inset-0 opacity-20" aria-hidden style={{ background: "radial-gradient(circle at 50% 20%, var(--primary), transparent 55%)" }} />
      <main className="relative z-10 w-full max-w-xl rounded-3xl border border-[var(--outline-variant)] bg-[var(--surface-container)] p-7 shadow-xl sm:p-10">
        <img src="/wave.png" alt="" className="mx-auto mb-5 h-24 w-auto object-contain dark:hidden" aria-hidden />
        <img src="/wave_dark.png" alt="" className="mx-auto mb-5 hidden h-24 w-auto object-contain dark:block" aria-hidden />
        <h1 className="text-center text-2xl font-semibold text-foreground">欢迎使用 {PRODUCT_NAME}</h1>
        <p className="mt-4 text-sm leading-7 text-muted-foreground">在你同意前，我们不会恢复登录、同步业务数据或上传内容。请阅读隐私政策和用户协议后决定是否继续。</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button type="button" variant="outline" onClick={() => setDocument("privacy")}>查看隐私政策</Button>
          <Button type="button" variant="outline" onClick={() => setDocument("agreement")}>查看用户协议</Button>
        </div>
        <Button type="button" size="lg" className="mt-6 w-full" onClick={grantPrivacyConsent}>同意并继续</Button>
        <p className="mt-4 text-center text-xs leading-5 text-muted-foreground">如暂不同意，请关闭页面；你将无法使用需要网络和账户的功能。</p>
        {!IS_WAVE_CLIENT ? (
          <a
            href="https://beian.miit.gov.cn"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 block text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            湘ICP备2026034689号
          </a>
        ) : null}
      </main>
      <LegalDocumentDialog document={document} onClose={() => setDocument(null)} />
    </div>
  );
}
