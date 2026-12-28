"use client";
import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

type Props = {
  children: React.ReactNode;
  fallback?: React.ReactNode;
};

type State = {
  error: Error | null;
  info: string | null;
};

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { error, info: null };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    this.setState({ info: errorInfo.componentStack ?? null });
    console.error("[Prysm ErrorBoundary]", error, errorInfo.componentStack);
  }

  render() {
    const { error } = this.state;
    const { children, fallback } = this.props;

    if (error) {
      const content =
        fallback ?? (
          <div className="panel" style={{ padding: 40, textAlign: "center" }}>
            <AlertCircle size={32} />
            <h2 style={{ marginTop: 16 }}>Something went wrong</h2>
            <p style={{ marginTop: 8, color: "var(--steel)" }}>
              {error.message ?? "An unexpected error occurred."}
            </p>
            <button
              className="primary"
              onClick={() => {
                this.setState({ error: null, info: null });
                window.location.reload();
              }}
            >
              <RefreshCw size={14} /> Refresh page
            </button>
          </div>
        );
      return <>{content}</>;
    }
    return <>{children}</>;
  }
}
