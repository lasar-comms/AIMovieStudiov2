"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { dismissToast, settleConfirm, useFeedbackStore, type ConfirmOptions } from "@/lib/feedback";
import { useDialog } from "@/lib/useDialog";

const toastStyle = {
  error: { icon: AlertCircle, color: "text-red-400", border: "border-red-500/40" },
  success: { icon: CheckCircle2, color: "text-studio-success", border: "border-studio-success/40" },
  info: { icon: Info, color: "text-studio-accentHover", border: "border-studio-accent/40" },
};

function ConfirmModal({ title, body, confirmLabel, danger, checkbox }: ConfirmOptions) {
  const [checked, setChecked] = useState(false);
  const ref = useDialog<HTMLDivElement>(() => settleConfirm(false));
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => { e.stopPropagation(); settleConfirm(false); }}
    >
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={body ? "confirm-body" : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-xl border border-studio-borderHover bg-studio-panel p-5 shadow-2xl outline-none"
      >
        <h2 id="confirm-title" className="text-sm font-semibold break-words">{title}</h2>
        {body && <p id="confirm-body" className="mt-2 text-xs leading-relaxed text-studio-muted break-words">{body}</p>}
        {checkbox && (
          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border border-studio-border bg-studio-bg p-3">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 shrink-0 accent-studio-accent"
            />
            <span className="min-w-0 break-words">
              <span className="block text-xs font-medium">{checkbox.label}</span>
              {checkbox.detail && <span className="mt-1 block text-xs leading-relaxed text-studio-muted">{checkbox.detail}</span>}
            </span>
          </label>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            data-autofocus
            onClick={() => settleConfirm(false)}
            className="rounded-lg border border-studio-border px-3 py-2 text-xs font-medium text-studio-text hover:bg-studio-panelHover"
          >
            Cancel
          </button>
          <button
            onClick={() => settleConfirm(true, checked)}
            className={`rounded-lg px-3 py-2 text-xs font-medium text-white ${
              danger ? "bg-red-600 hover:bg-red-500" : "bg-studio-accent hover:bg-studio-accentDim"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FeedbackHost() {
  const toasts = useFeedbackStore((s) => s.toasts);
  const confirm = useFeedbackStore((s) => s.confirm);

  return (
    <>
      {confirm && <ConfirmModal key={confirm.id} {...confirm} />}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
      >
        {toasts.map((t) => {
          const { icon: Icon, color, border } = toastStyle[t.kind];
          return (
            <div
              key={t.id}
              role={t.kind === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-studio-panel p-3 shadow-2xl animate-fade-in ${border}`}
            >
              <Icon aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium break-words">{t.title}</p>
                {t.detail && <p className="mt-1 max-h-32 overflow-y-auto text-xs leading-relaxed text-studio-muted break-words">{t.detail}</p>}
                {t.action && (
                  <button
                    onClick={() => { dismissToast(t.id); t.action!.onClick(); }}
                    className="mt-2 text-xs font-medium text-studio-accentHover hover:underline"
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss message"
                className="-m-1 rounded-md p-1.5 text-studio-muted hover:bg-studio-panelHover hover:text-studio-text"
              >
                <X aria-hidden className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
