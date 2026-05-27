import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  registerTierUpgradeListener,
  type TierRequiredPayload,
} from "@/lib/tierUpgradeStore";

const TIER_LABELS: Record<string, string> = {
  standard: "Standard",
  business: "Business",
};

export function UpgradePromptDialog() {
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<TierRequiredPayload | null>(null);

  useEffect(() => {
    registerTierUpgradeListener((next) => {
      setPayload(next);
      setOpen(true);
    });
    return () => registerTierUpgradeListener(null);
  }, []);

  const requiredLabel = payload ? (TIER_LABELS[payload.required] ?? payload.required) : "";
  const href = payload?.upgrade_url?.startsWith("/")
    ? payload.upgrade_url
    : "/workspace-settings/plan";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>需要 {requiredLabel} 工作区</DialogTitle>
          <DialogDescription>
            当前为 {TIER_LABELS[payload?.current ?? "standard"] ?? payload?.current} 档位。此功能需升级至{" "}
            {requiredLabel} 后方可使用。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => setOpen(false)}>
            稍后再说
          </Button>
          <Button asChild>
            <Link to={href} onClick={() => setOpen(false)}>
              查看升级选项
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
