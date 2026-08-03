import { Component, type ErrorInfo, type ReactNode } from "react";
import i18n from "@/i18n";
import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";

export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info);
    logger.reportReactError(error, info.componentStack ?? "");
  }

  render() {
    if (this.state.error) {
      return (
        this.props.fallback ?? (
          <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-sm text-muted-foreground">{i18n.t("common:pageLoadError")}</p>
            <Button variant="outline" onClick={() => this.setState({ error: null })}>
              {i18n.t("common:retry")}
            </Button>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
