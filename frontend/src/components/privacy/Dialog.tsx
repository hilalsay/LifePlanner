import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "@/hooks/useDialogFocus";

/** A modal window: the text scrolls, the buttons in `footer` stay in view. */
export function Dialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useDialogFocus(ref, onClose);
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl border bg-card shadow-xl outline-none sm:rounded-2xl"
      >
        <h2 id={id} className="px-5 pt-5 font-display text-xl font-semibold">{title}</h2>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-3 text-sm leading-relaxed">{children}</div>
        <div className="space-y-3 border-t px-5 py-4">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}

/** An unticked box with its sentence; the whole line can be tapped. */
export function Tick({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm font-medium">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
      <span>{children}</span>
    </label>
  );
}
