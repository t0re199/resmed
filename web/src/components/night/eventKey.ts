import type { NightEvent } from '../../api/types';

/** Stable identity of an event across series resolutions. */
export function eventKey(event: NightEvent): string {
  return `${event.time}|${event.type}`;
}
