import { useEffect, useId, useRef } from 'react';
import styles from './UI.module.css';

export function Button({ variant = 'secondary', type = 'button', ...props }) {
  return <button type={type} className={[styles.button, styles[variant]].filter(Boolean).join(' ')} {...props} />;
}

export function Actions({ children }) {
  return <div className={styles.actions}>{children}</div>;
}

export function PageHeading({ title, description, children }) {
  return (
    <header className={styles.pageHeading}>
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}

export function Feedback({ error, children }) {
  if (!error && !children) return null;
  return <p className={error ? styles.error : styles.feedback} role={error ? 'alert' : 'status'}>{error || children}</p>;
}

export function Field({ label, children }) {
  return <label className={styles.field}><span>{label}</span>{children}</label>;
}

export function Modal({ title, onClose, busy, wide, children }) {
  const dialog = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={`${styles.dialog} ${wide ? styles.wide : ''}`}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    >
      <header className={styles.dialogHeader}>
        <h2 id={titleId}>{title}</h2>
        <button className={styles.close} type="button" aria-label="Cerrar diálogo" onClick={onClose} disabled={busy}>×</button>
      </header>
      <div className={styles.dialogBody}>{children}</div>
    </dialog>
  );
}

export function Confirmation({ children, details, label, onCancel, onConfirm, busy }) {
  return (
    <>
      <p>{children}</p>
      {details}
      <Actions>
        <Button onClick={onCancel} disabled={busy} autoFocus>Cancelar</Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>{label}</Button>
      </Actions>
    </>
  );
}
