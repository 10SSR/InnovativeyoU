"use client";

import React from "react";
import { AlertTriangle, Layers, List, RotateCcw } from "lucide-react";

interface ViewerErrorBoundaryProps {
  children: React.ReactNode;
  onBackToDrawing: () => void;
  onRebuild: () => void;
  onOpenPartsList?: () => void;
  resetKey?: string | number;
}

interface ViewerErrorBoundaryState {
  hasError: boolean;
  message: string;
  refId: string;
  stack: string;
}

function makeRefId(): string {
  return `ERR-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export class StudioViewerErrorBoundary extends React.Component<
  ViewerErrorBoundaryProps,
  ViewerErrorBoundaryState
> {
  constructor(props: ViewerErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: "",
      refId: "",
      stack: "",
    };
  }

  static getDerivedStateFromError(error: Error): ViewerErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error in the 3D viewer.",
      refId: makeRefId(),
      stack: error?.stack || String(error),
    };
  }

  componentDidUpdate(prevProps: ViewerErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: "", refId: "", stack: "" });
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[studio-3d-boundary]", this.state.refId || "ERR", error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        data-testid="studio-3d-error-boundary"
        className="flex min-h-[420px] flex-col items-center justify-center gap-4 rounded-2xl border border-red-500/30 bg-surface p-8 text-center"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="max-w-md space-y-1.5">
          <h3 className="text-base font-semibold text-foreground">
            The 3D viewer hit an unexpected problem
          </h3>
          <p className="text-xs text-muted">
            Your design spec and 2D drawing are completely safe. You can switch back to the drawing,
            rebuild the 3D view, or inspect the parts list.
          </p>
          <p className="font-mono text-[11px] text-muted">Reference: {this.state.refId}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            data-testid="studio-error-back-2d"
            onClick={this.props.onBackToDrawing}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:opacity-90"
          >
            <Layers className="h-3.5 w-3.5" />
            Back to drawing
          </button>
          <button
            type="button"
            data-testid="studio-error-rebuild"
            onClick={() => {
              this.setState({ hasError: false, message: "", refId: "", stack: "" });
              this.props.onRebuild();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium hover:bg-muted/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Rebuild
          </button>
          {this.props.onOpenPartsList && (
            <button
              type="button"
              data-testid="studio-error-open-parts"
              onClick={this.props.onOpenPartsList}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium hover:bg-muted/10"
            >
              <List className="h-3.5 w-3.5" />
              Open parts list
            </button>
          )}
        </div>

        <details className="mt-2 w-full max-w-lg text-left text-[11px] text-muted">
          <summary className="cursor-pointer select-none hover:text-foreground">
            Details
          </summary>
          <pre className="mt-1.5 max-h-40 overflow-auto rounded-xl border border-border bg-background p-3 font-mono text-[10px] whitespace-pre-wrap">
            {this.state.message}
            {"\n"}
            {this.state.stack}
          </pre>
        </details>
      </div>
    );
  }
}
