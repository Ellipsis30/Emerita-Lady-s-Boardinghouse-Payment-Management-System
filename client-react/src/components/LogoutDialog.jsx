import { useEffect, useId, useRef } from 'react';
import '../styles/shared/logout-dialog.css';

const iconProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

const LogOutIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

export default function LogoutDialog({
  open,
  busy = false,
  title = 'Log out?',
  message,
  confirmLabel = 'Log out',
  busyLabel = 'Logging out…',
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => {
    if (!busy) onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="logout-dialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      <div className="logout-dialog-body">
        <span className="logout-dialog-icon">
          <LogOutIcon />
        </span>
        <div>
          <h2 id={titleId}>{title}</h2>
          <p id={messageId}>{message}</p>
        </div>
      </div>

      <div className="logout-dialog-actions">
        <button type="button" className="logout-dialog-cancel" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="logout-dialog-confirm" onClick={onConfirm} disabled={busy}>
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
