import type { ReactElement } from 'react';

import { type AhiSeverity, severityInfo } from '../lib/severity';
import styles from './SeverityBadge.module.css';

function SeverityIcon({ severity }: { readonly severity: AhiSeverity }): ReactElement {
  const className = `${styles.icon} ${styles[severity] ?? ''}`;
  switch (severity) {
    case 'normal':
      return (
        <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path
            d="M4.8 8.2l2.1 2.1 4.3-4.6"
            stroke="#fff"
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'mild':
      return (
        <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.5l7 12.5H1z" fill="currentColor" />
          <path d="M8 6v3.6" stroke="#0b0b0b" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="8" cy="11.6" r="0.9" fill="#0b0b0b" />
        </svg>
      );
    case 'moderate':
      return (
        <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
          <rect x="1" y="1" width="14" height="14" rx="3" fill="currentColor" />
          <path d="M8 4.5v4.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="8" cy="11.3" r="1" fill="#fff" />
        </svg>
      );
    case 'severe':
      return (
        <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
          <path d="M5 1h6l4 4v6l-4 4H5l-4-4V5z" fill="currentColor" />
          <path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

/** AHI severity: always icon + label, never color alone. */
export function SeverityBadge({ ahi }: { readonly ahi: number }): ReactElement {
  const info = severityInfo(ahi);
  return (
    <span className={styles.badge} title={`${info.label}: ${info.range}`}>
      <SeverityIcon severity={info.severity} />
      {info.label}
    </span>
  );
}
