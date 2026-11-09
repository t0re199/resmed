import type { ReactElement } from 'react';
import { Link, Outlet } from 'react-router';

import { useMeta, useReloadData } from '../api/queries';
import { DISCLAIMER } from '../lib/glossary';
import { ErrorState, Loading } from './Status';
import styles from './AppLayout.module.css';
import ui from './ui.module.css';

function ReloadButton(): ReactElement {
  const reload = useReloadData();
  return (
    <>
      {reload.isError && <span role="alert">Reload failed: {reload.error.message}</span>}
      {reload.isSuccess && <span role="status">Data reloaded</span>}
      <button type="button" className={ui.button} disabled={reload.isPending} onClick={() => reload.mutate()}>
        {reload.isPending ? 'Reloading…' : 'Reload data'}
      </button>
    </>
  );
}

export function AppLayout(): ReactElement {
  const meta = useMeta();
  const device = meta.data?.device;
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to="/" className={styles.brand}>
          <svg className={styles.logo} viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#256abf" />
            <path d="M20.5 7.5a9 9 0 1 0 4 15.9A10 10 0 0 1 20.5 7.5z" fill="#fcfcfb" />
          </svg>
          <div>
            <h1>Sleep therapy</h1>
            {device !== undefined && (
              <div className={styles.device}>
                {device.model} · serial {device.serial}
                {meta.data?.lastNight !== undefined &&
                  meta.data.lastNight !== null &&
                  ` · last night recorded ${meta.data.lastNight}`}
              </div>
            )}
          </div>
        </Link>
        <div className={styles.headerActions}>
          <ReloadButton />
        </div>
      </header>
      <p className={styles.disclaimer}>
        <span aria-hidden="true">ⓘ</span>
        <span>{DISCLAIMER}</span>
      </p>
      <main>
        {/* Pages render only once Meta is loaded: it sets the display time zone. */}
        {meta.isSuccess ? (
          <Outlet />
        ) : meta.isError ? (
          <ErrorState title="Could not load the device data" error={meta.error} onRetry={() => void meta.refetch()} />
        ) : (
          <Loading />
        )}
      </main>
      <footer className={styles.footer}>Data from the machine’s SD card. Not a medical device.</footer>
    </div>
  );
}
