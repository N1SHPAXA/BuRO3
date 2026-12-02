import { Component, type ErrorInfo, type ReactNode } from "react";
import { DragonEmblem } from "./DragonEmblem";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: "",
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || "An unexpected error occurred.",
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("BuRo3 ErrorBoundary caught error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#070914] p-6 text-[#f4f3ff]">
          <div className="w-full max-w-md rounded-2xl border border-[#a68bff]/25 bg-[#10142a] p-7 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center">
              <DragonEmblem className="h-14 w-14" />
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Something went wrong
            </h2>
            <p className="mt-2 text-sm text-[#a6a8c4]">
              BuRo3 encountered an unexpected state. Reload to recover cleanly.
            </p>
            <p className="mt-3 rounded-lg border border-[#99a0ff]/15 bg-[#090c1c] p-3 font-mono text-xs text-[#d1baff] break-words">
              {this.state.errorMessage.slice(0, 260)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-xl border border-[#a68bff]/35 bg-gradient-to-br from-[#6248b5] to-[#2c537e] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              Reload BuRo3
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
