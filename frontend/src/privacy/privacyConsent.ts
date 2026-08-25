import { PRIVACY_POLICY_VERSION } from "./legalContent";

export const PRIVACY_CONSENT_STORAGE_KEY = "wave.privacy-consent";
export const PRIVACY_CONSENT_CHANGED_EVENT = "wave:privacy-consent-changed";
type Consent = { policyVersion: string; consentedAt: string };

function notify() {
  window.dispatchEvent(new Event(PRIVACY_CONSENT_CHANGED_EVENT));
}

export function hasCurrentPrivacyConsent(): boolean {
  try {
    const raw = localStorage.getItem(PRIVACY_CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const value = JSON.parse(raw) as Partial<Consent>;
    return value.policyVersion === PRIVACY_POLICY_VERSION
      && typeof value.consentedAt === "string"
      && !Number.isNaN(Date.parse(value.consentedAt));
  } catch {
    return false;
  }
}

export function grantPrivacyConsent() {
  localStorage.setItem(PRIVACY_CONSENT_STORAGE_KEY, JSON.stringify({ policyVersion: PRIVACY_POLICY_VERSION, consentedAt: new Date().toISOString() }));
  notify();
}

export function withdrawPrivacyConsent() {
  localStorage.removeItem(PRIVACY_CONSENT_STORAGE_KEY);

  notify();
}
