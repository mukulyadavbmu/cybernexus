import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorState } from "@/shared/components/error-state";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * React error boundary isolating render-time failures within the main content region.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected rendering failure.",
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("CyberNexus ErrorBoundary caught an error:", error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <ErrorState
          title={this.props.fallbackTitle ?? "Unable to render this section"}
          message={this.state.errorMessage ?? undefined}
          onRetry={this.handleReset}
          retryLabel="Reload view"
        />
      );
    }

    return this.props.children;
  }
}
