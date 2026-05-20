import { Component, type ErrorInfo, type ReactNode } from "react";
<<<<<<< Updated upstream
import { Btn } from "@/components/ui/Btn";

export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
=======

type Props = { children: ReactNode; fallback?: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
>>>>>>> Stashed changes
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
<<<<<<< Updated upstream
    console.error(error, info);
=======
    console.error("UI error:", error, info.componentStack);
>>>>>>> Stashed changes
  }

  render() {
    if (this.state.error) {
      return (
        this.props.fallback ?? (
<<<<<<< Updated upstream
          <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-sm text-gray-600">页面加载出错</p>
            <Btn variant="secondary" onClick={() => this.setState({ error: null })}>
              重试
            </Btn>
=======
          <div className="rounded-[var(--radius-md)] border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            <p className="font-medium">页面渲染出错</p>
            <p className="mt-2 text-red-600">{this.state.error.message}</p>
            <button
              type="button"
              className="mt-4 rounded-[var(--radius-sm)] bg-red-600 px-3 py-2 text-white hover:bg-red-700"
              onClick={() => this.setState({ error: null })}
            >
              重试
            </button>
>>>>>>> Stashed changes
          </div>
        )
      );
    }
    return this.props.children;
  }
}
