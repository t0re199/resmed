import type { ReactElement, ReactNode } from 'react';

import styles from './Status.module.css';
import ui from './ui.module.css';

export function Loading({ label = 'Loading…' }: { readonly label?: string }): ReactElement {
  return (
    <div className={styles.box} role="status" aria-live="polite">
      <div className={styles.spinner} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

interface ErrorStateProps {
  readonly title: string;
  readonly error: unknown;
  readonly onRetry?: () => void;
}

export function ErrorState({ title, error, onRetry }: ErrorStateProps): ReactElement {
  const message = error instanceof Error ? error.message : 'Unknown error';
  return (
    <div className={styles.error} role="alert">
      <span className={styles.title}>{title}</span>
      <span>{message}</span>
      {onRetry !== undefined && (
        <button type="button" className={ui.button} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  readonly title: string;
  readonly children?: ReactNode;
}

export function EmptyState({ title, children }: EmptyStateProps): ReactElement {
  return (
    <div className={styles.box}>
      <span className={styles.title}>{title}</span>
      {children}
    </div>
  );
}
