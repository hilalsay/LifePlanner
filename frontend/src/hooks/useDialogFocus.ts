import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]';

function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length > 0,
  );
}

interface Options {
  /** False while the dialog is closed, for dialogs that stay mounted. */
  active?: boolean;
  /** Element to focus on opening. Defaults to the dialog itself, so phones don't open the keyboard. */
  initialFocus?: RefObject<HTMLElement>;
}

/**
 * Keyboard behaviour shared by every modal window: focus moves in on opening,
 * Tab stays inside, Escape closes, and focus returns to the opener on closing.
 * The dialog element needs `tabIndex={-1}`.
 */
export function useDialogFocus(
  ref: RefObject<HTMLElement>,
  onClose: () => void,
  { active = true, initialFocus }: Options = {},
) {
  // Kept in a ref so a new callback on each render doesn't re-run the effect and steal focus.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    const root = ref.current;
    if (!active || !root) return;
    const opener = document.activeElement as HTMLElement | null;
    (initialFocus?.current ?? root).focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === "Escape") {
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables(root);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      const outside = !root.contains(current);
      if (e.shiftKey && (outside || current === first || current === root)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || current === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      // The opener may be gone, e.g. the row of a habit that was just deleted.
      const target = opener?.isConnected ? opener : document.getElementById("main");
      target?.focus({ preventScroll: true });
    };
  }, [active, ref, initialFocus]);
}
