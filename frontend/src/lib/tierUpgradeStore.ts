export type TierRequiredPayload = {
  required: string;
  current: string;
  upgrade_url: string;
};

type Listener = (payload: TierRequiredPayload) => void;

let listener: Listener | null = null;

export function registerTierUpgradeListener(fn: Listener | null) {
  listener = fn;
}

export function notifyTierRequired(payload: TierRequiredPayload) {
  listener?.(payload);
}
