"use client";

/**
 * Toast notification system for ClipForge.
 *
 * Lightweight, zero-deps, framer-motion-powered. Imported once at the root
 * layout via the QueryProvider tree.
 *
 * Usage:
 *   const toast = useToast();
 *   toast.success("Caption kaydedildi");
 *   toast.error("Bir hata oluştu", { description: "..." });
 *   toast.info("3 yeni klip hazır");
 *   toast.promise(myPromise, { loading, success, error });
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { motion, AnimatePresence } from "framer-motion";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ToastVariant = "success" | "error" | "info" | "warning" | "loading";

export interface ToastOptions {
  description?: string;
  duration?: number; // ms; default 4000. Pass 0 for sticky.
}

interface Toast {
  id: string;
  variant: ToastVariant;
  message: string;
  description?: string;
  duration: number;
}

interface ToastContextValue {
  show: (message: string, variant: ToastVariant, options?: ToastOptions) => string;
  success: (message: string, options?: ToastOptions) => string;
  error: (message: string, options?: ToastOptions) => string;
  info: (message: string, options?: ToastOptions) => string;
  warning: (message: string, options?: ToastOptions) => string;
  loading: (message: string, options?: ToastOptions) => string;
  dismiss: (id: string) => void;
  /** Show loading toast that swaps to success/error when the promise resolves */
  promise: <T>(
    p: Promise<T>,
    msgs: { loading: string; success: string | ((value: T) => string); error: string | ((err: unknown) => string) }
  ) => Promise<T>;
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Soft fallback — log to console rather than crash. Useful during SSR
    // boundaries or storybook-style isolation.
    return {
      show: (m, v) => {
        console.log(`[toast:${v}] ${m}`);
        return "noop";
      },
      success: (m) => {
        console.log(`[toast:success] ${m}`);
        return "noop";
      },
      error: (m) => {
        console.error(`[toast:error] ${m}`);
        return "noop";
      },
      info: (m) => {
        console.log(`[toast:info] ${m}`);
        return "noop";
      },
      warning: (m) => {
        console.warn(`[toast:warning] ${m}`);
        return "noop";
      },
      loading: (m) => {
        console.log(`[toast:loading] ${m}`);
        return "noop";
      },
      dismiss: () => {},
      promise: (p) => p,
    };
  }
  return ctx;
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (message: string, variant: ToastVariant, options: ToastOptions = {}): string => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const duration = options.duration ?? (variant === "error" ? 6000 : variant === "loading" ? 0 : 4000);
      const toast: Toast = {
        id,
        variant,
        message,
        description: options.description,
        duration,
      };
      setToasts((prev) => [...prev, toast]);

      // Auto-dismiss (unless duration is 0)
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }

      return id;
    },
    [dismiss]
  );

  const value: ToastContextValue = {
    show,
    success: (m, o) => show(m, "success", o),
    error: (m, o) => show(m, "error", o),
    info: (m, o) => show(m, "info", o),
    warning: (m, o) => show(m, "warning", o),
    loading: (m, o) => show(m, "loading", o),
    dismiss,
    promise: async (p, msgs) => {
      const loadingId = show(msgs.loading, "loading", { duration: 0 });
      try {
        const result = await p;
        dismiss(loadingId);
        const successMsg = typeof msgs.success === "function" ? msgs.success(result) : msgs.success;
        show(successMsg, "success");
        return result;
      } catch (err) {
        dismiss(loadingId);
        const errorMsg = typeof msgs.error === "function" ? msgs.error(err) : msgs.error;
        show(errorMsg, "error", { description: err instanceof Error ? err.message : undefined });
        throw err;
      }
    },
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Viewport
// ---------------------------------------------------------------------------

function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (toast.duration <= 0) return;
    const start = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const remaining = Math.max(0, 100 - (elapsed / toast.duration) * 100);
      setProgress(remaining);
      if (remaining <= 0) clearInterval(interval);
    }, 80);
    return () => clearInterval(interval);
  }, [toast.duration]);

  const variantClass = {
    success: "border-emerald-500/40 bg-emerald-500/10",
    error: "border-red-500/40 bg-red-500/10",
    info: "border-blue-500/40 bg-blue-500/10",
    warning: "border-amber-500/40 bg-amber-500/10",
    loading: "border-violet-500/40 bg-violet-500/10",
  }[toast.variant];

  const accentColor = {
    success: "bg-emerald-500",
    error: "bg-red-500",
    info: "bg-blue-500",
    warning: "bg-amber-500",
    loading: "bg-violet-500",
  }[toast.variant];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 80, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 80, scale: 0.9 }}
      transition={{ type: "spring", stiffness: 360, damping: 30 }}
      className={
        "pointer-events-auto relative overflow-hidden rounded-xl border bg-zinc-950 shadow-2xl shadow-black/50 backdrop-blur " +
        variantClass
      }
    >
      <div className="flex items-start gap-3 p-3.5">
        <ToastIcon variant={toast.variant} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">{toast.message}</p>
          {toast.description && (
            <p className="mt-0.5 text-xs text-zinc-400">{toast.description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Kapat"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-800 hover:text-white"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Auto-dismiss progress bar */}
      {toast.duration > 0 && (
        <div
          className={"absolute bottom-0 left-0 h-0.5 " + accentColor}
          style={{ width: `${progress}%`, transition: "width 80ms linear" }}
        />
      )}
    </motion.div>
  );
}

function ToastIcon({ variant }: { variant: ToastVariant }) {
  const className = {
    success: "text-emerald-400",
    error: "text-red-400",
    info: "text-blue-400",
    warning: "text-amber-400",
    loading: "text-violet-400",
  }[variant];

  if (variant === "loading") {
    return (
      <svg className={`mt-0.5 h-4 w-4 animate-spin ${className}`} fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    );
  }

  const paths: Record<Exclude<ToastVariant, "loading">, string> = {
    success: "M5 13l4 4L19 7",
    error: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.732 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
    info: "M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z",
    warning: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.732 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
  };

  return (
    <svg
      className={`mt-0.5 h-4 w-4 ${className}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={variant === "success" ? 3 : 2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={paths[variant]} />
    </svg>
  );
}
