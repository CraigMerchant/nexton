import { useEffect, useRef } from 'react'

/**
 * Modal confirm dialog built on the native <dialog> element, so focus trapping,
 * Escape-to-close and the backdrop come from the browser.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="confirm"
      aria-labelledby="confirm-title"
      // Escape key fires "cancel"; keep React state in sync.
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      // Clicking the backdrop (the dialog element itself, not its contents) cancels.
      onClick={(e) => e.target === ref.current && onCancel()}
    >
      <div className="confirm-body">
        <h2 id="confirm-title">{title}</h2>
        {message && <p className="muted">{message}</p>}
        <div className="confirm-actions">
          {/* Cancel gets focus first so a stray Enter doesn't delete anything. */}
          <button className="pill" onClick={onCancel} autoFocus>
            {cancelLabel}
          </button>
          <button className={`pill ${destructive ? 'pill-danger' : 'pill-accent'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
