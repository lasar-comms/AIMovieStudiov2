import { create } from "zustand";

/**
 * App-wide feedback: toasts and confirmation dialogs.
 * Rendered once by <FeedbackHost /> in the root layout.
 */

export type ToastKind = "error" | "success" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  detail?: string;
  action?: ToastAction;
}

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel: string;
  danger?: boolean;
  /** An extra choice, off until the user turns it on. */
  checkbox?: { label: string; detail?: string };
}

interface ConfirmAnswer {
  ok: boolean;
  checked: boolean;
}

interface PendingConfirm extends ConfirmOptions {
  id: number;
  resolve: (answer: ConfirmAnswer) => void;
}

interface FeedbackState {
  toasts: Toast[];
  confirm: PendingConfirm | null;
}

export const useFeedbackStore = create<FeedbackState>(() => ({ toasts: [], confirm: null }));

const MAX_TOASTS = 4;
const AUTO_DISMISS_MS = 5000;
let nextId = 1;

export function dismissToast(id: number) {
  useFeedbackStore.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

function show(kind: ToastKind, title: string, detail?: string, action?: ToastAction) {
  const { toasts } = useFeedbackStore.getState();
  const id = nextId++;
  // A repeated message replaces the earlier one instead of stacking up.
  const rest = toasts.filter((t) => !(t.kind === kind && t.title === title && t.detail === detail));
  useFeedbackStore.setState({ toasts: [...rest, { id, kind, title, detail, action }].slice(-MAX_TOASTS) });
  // Errors stay until dismissed: they usually need to be read and acted on.
  if (kind !== "error") setTimeout(() => dismissToast(id), AUTO_DISMISS_MS);
}

export function errorText(err: unknown, fallback = "Something went wrong. Try again."): string {
  if (err instanceof Error && err.message) return err.message;
  return typeof err === "string" && err ? err : fallback;
}

export const toast = {
  success: (title: string, detail?: string) => show("success", title, detail),
  info: (title: string, detail?: string) => show("info", title, detail),
  /** `title` says what failed; `err` supplies the reason. */
  error: (title: string, err?: unknown, action?: ToastAction) => {
    if (err !== undefined) console.error(title, err);
    show("error", title, err === undefined ? undefined : errorText(err), action);
  },
};

/** A confirmation that also reports whether its checkbox was on. */
export function confirmWithCheckbox(options: ConfirmOptions): Promise<ConfirmAnswer> {
  useFeedbackStore.getState().confirm?.resolve({ ok: false, checked: false });
  return new Promise((resolve) => useFeedbackStore.setState({ confirm: { ...options, id: nextId++, resolve } }));
}

/** Promise-based replacement for window.confirm(). */
export async function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return (await confirmWithCheckbox(options)).ok;
}

export function settleConfirm(ok: boolean, checked = false) {
  const pending = useFeedbackStore.getState().confirm;
  useFeedbackStore.setState({ confirm: null });
  pending?.resolve({ ok, checked: ok && checked });
}
