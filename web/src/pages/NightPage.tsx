import type { ReactElement } from 'react';
import { Link, useLocation, useParams } from 'react-router';

import { useMeta } from '../api/queries';
import { NightDetailContent } from '../components/night/NightDetailContent';
import { EmptyState } from '../components/Status';
import ui from '../components/ui.module.css';
import { formatNightLong, isDateKey } from '../lib/dates';
import { readOverviewSearch } from '../lib/navigation';
import styles from './Page.module.css';

export function NightPage(): ReactElement {
  const { date = '' } = useParams();
  const location = useLocation();
  const meta = useMeta();
  const overviewSearch = readOverviewSearch(location.state);
  const backTo = overviewSearch === null ? `/?from=${date}&to=${date}` : `/${overviewSearch}`;

  if (!isDateKey(date)) {
    return (
      <EmptyState title="Unknown night">
        <Link to="/">Back to overview</Link>
      </EmptyState>
    );
  }

  const nights = meta.data?.nights ?? [];
  const previous = nights.findLast((night) => night < date) ?? null;
  const next = nights.find((night) => night > date) ?? null;

  return (
    <div className={styles.page}>
      <div className={styles.nightHeader}>
        <div className={styles.nightTitle}>
          <Link to={backTo} className={styles.subtle}>
            ← Back to overview
          </Link>
          <h1>Night of {formatNightLong(date)}</h1>
          <span className={styles.subtle}>From the evening of this date to the next morning.</span>
        </div>
        <nav className={styles.nightNav} aria-label="Other nights">
          {previous === null ? (
            <span className={ui.button} aria-disabled="true" style={{ opacity: 0.45 }}>
              ‹ Previous night
            </span>
          ) : (
            <Link className={ui.button} to={`/night/${previous}`} state={location.state}>
              ‹ Previous night
            </Link>
          )}
          {next === null ? (
            <span className={ui.button} aria-disabled="true" style={{ opacity: 0.45 }}>
              Next night ›
            </span>
          ) : (
            <Link className={ui.button} to={`/night/${next}`} state={location.state}>
              Next night ›
            </Link>
          )}
        </nav>
      </div>
      <NightDetailContent key={date} date={date} />
    </div>
  );
}
