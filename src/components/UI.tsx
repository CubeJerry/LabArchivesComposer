import * as Dialog from "@radix-ui/react-dialog";
import { X, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useState, type ReactNode } from "react";
export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content
          className={"modal " + (wide ? "wide" : "")}
          aria-describedby={description ? "modal-description" : undefined}
        >
          <div className="modal-heading">
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              {description && (
                <Dialog.Description id="modal-description">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="Close dialog">
                <X size={20} />
              </button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Numeric({
  label,
  value,
  onChange,
  min = 0,
  max = 5000,
  unit,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  unit?: string;
}) {
  // Keep incomplete input out of the document/history. In particular, clearing a
  // height or typing its first digit must not immediately replace it with min.
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = (text: string) => {
    const parsed = text.trim() === "" ? NaN : Number(text);
    const next = Number.isFinite(parsed)
      ? Math.max(min, Math.min(max, parsed))
      : value;
    setDraft(String(next));
    if (next !== value) onChange(next);
  };
  return (
    <Field label={label}>
      <span className="number-field">
        <input
          type="number"
          aria-label={label}
          title="Enter or Tab to apply · Escape to cancel"
          value={draft}
          min={min}
          max={max}
          step="any"
          onChange={(e) => setDraft(e.currentTarget.value)}
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              commit(e.currentTarget.value);
              e.currentTarget.select();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(String(value));
              e.currentTarget.select();
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s")
              commit(e.currentTarget.value);
            // Native text undo should not undo the report while a number is being typed.
            if (
              (e.ctrlKey || e.metaKey) &&
              ["z", "y"].includes(e.key.toLowerCase()) &&
              draft !== String(value)
            )
              e.stopPropagation();
          }}
        />
        {unit && <span>{unit}</span>}
      </span>
    </Field>
  );
}
export function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="warning-note">
      <WarningCircle size={18} />
      <div>{children}</div>
    </div>
  );
}
export async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const el = document.createElement("textarea");
  el.value = text;
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand("copy");
  el.remove();
  if (!ok)
    throw new Error(
      "Clipboard access is unavailable. Download the HTML file instead.",
    );
}
