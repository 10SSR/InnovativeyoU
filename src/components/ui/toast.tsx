"use client";

import { create } from "zustand";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
  testId?: string;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
  action?: ToastAction;
}

interface ToastState {
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, "id">) => void;
  removeToast: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, toast.action ? 7000 : 4500);
  },
  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function toast(
  title: string,
  opts?: { description?: string; type?: ToastType; action?: ToastAction }
) {
  useToastStore.getState().addToast({
    title,
    description: opts?.description,
    type: opts?.type ?? "info",
    action: opts?.action,
  });
}

const icons = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const styles = {
  success: "border-success/40 bg-surface text-text",
  error: "border-danger/40 bg-surface text-text",
  warning: "border-warning/40 bg-surface text-text",
  info: "border-primary/40 bg-surface text-text",
};

const iconColors = {
  success: "text-success",
  error: "text-danger",
  warning: "text-warning",
  info: "text-primary",
};

export function Toaster() {
  const { toasts, removeToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-[76px] right-4 z-[130] flex max-w-sm flex-col gap-2"
    >
      {toasts.map((item) => {
        const Icon = icons[item.type];
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              "flex items-start gap-3 rounded-2xl border p-4 shadow-lg backdrop-blur-md",
              styles[item.type]
            )}
          >
            <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", iconColors[item.type])} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-xs text-muted">{item.description}</p>
              )}
              {item.action && (
                <button
                  type="button"
                  data-testid={item.action.testId ?? "toast-action-btn"}
                  onClick={() => {
                    item.action?.onClick();
                    removeToast(item.id);
                  }}
                  className="mt-2 inline-flex items-center rounded-full border border-primary/50 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/25"
                >
                  {item.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(item.id)}
              className="rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-text"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
