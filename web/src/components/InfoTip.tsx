import { type ReactElement, useEffect, useId, useRef, useState } from 'react';

import { GLOSSARY, type GlossaryKey } from '../lib/glossary';
import styles from './InfoTip.module.css';

interface InfoTipProps {
  readonly topic: GlossaryKey;
  /** Accessible label of the trigger, e.g. "What is AHI?" */
  readonly label: string;
}

/** A small "?" button that toggles a plain-language explanation. */
export function InfoTip({ topic, label }: InfoTipProps): ReactElement {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapperRef = useRef<HTMLSpanElement>(null);

  // Close on outside click or Escape while open.
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function handlePointer(event: PointerEvent): void {
      const wrapper = wrapperRef.current;
      if (wrapper !== null && event.target instanceof Node && !wrapper.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <span className={styles.wrapper} ref={wrapperRef}>
      <button
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((previous) => !previous)}
      >
        ?
      </button>
      {open && (
        <span id={panelId} role="note" className={styles.panel}>
          {GLOSSARY[topic]}
        </span>
      )}
    </span>
  );
}
