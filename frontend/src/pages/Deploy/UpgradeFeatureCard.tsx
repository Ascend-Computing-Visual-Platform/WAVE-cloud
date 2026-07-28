import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

type UpgradeFeatureCardProps = {
  icon: string;
  title: string;
  description: string;
  features: string[];
  notice?: string;
  primaryAction?: { label: string; onClick?: () => void; href?: string };
  secondaryAction?: { label: string; href: string };
  tertiaryAction?: { label: string; onClick?: () => void };
};

export function UpgradeFeatureCard({
  icon,
  title,
  description,
  features,
  notice,
  primaryAction,
  secondaryAction,
  tertiaryAction,
}: UpgradeFeatureCardProps) {
  return (
    <div className="flex items-center justify-center py-6">
      <div className="rounded-[var(--radius-lg)] bg-[var(--surface-container)] border border-white/[0.06] max-w-lg text-center shadow-none p-5">
        <div className="flex flex-col items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-full border border-border bg-secondary text-primary">
            <i className={`far ${icon} text-xl`} aria-hidden />
          </div>
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
          <div className="w-full rounded-lg bg-[var(--surface-container)] /30 p-4 text-left">
            <ul className="space-y-2">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-foreground">
                  <i className="far fa-check mt-0.5 text-primary" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
          </div>
          {notice ? (
            <div className="w-full rounded-lg border border-primary/20 bg-secondary/50 px-4 py-3 text-sm text-foreground">
              {notice}
            </div>
          ) : null}
          <div className="flex w-full flex-col gap-2">
            {primaryAction ? (
              primaryAction.href ? (
                <Button className="w-full gap-2" asChild>
                  <Link to={primaryAction.href}>{primaryAction.label}</Link>
                </Button>
              ) : (
                <Button className="w-full gap-2" onClick={primaryAction.onClick}>
                  {primaryAction.label}
                </Button>
              )
            ) : null}
            {secondaryAction ? (
              <Button variant="outline" className="w-full" asChild>
                <Link to={secondaryAction.href}>{secondaryAction.label}</Link>
              </Button>
            ) : null}
            {tertiaryAction ? (
              <Button variant="ghost" className="w-full gap-2" onClick={tertiaryAction.onClick}>
                <i className="far fa-message text-xs" aria-hidden />
                {tertiaryAction.label}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
