// What is new in Garage, newest first. The texts are in src/i18n as news.<id>.title and news.<id>.text.
// To add one: put it at the top here, and write its two texts in every language. Never change an old id,
// since settings.newsSeen refers to it.
export const NEWS = [
  { id: 'recent', date: '2026-12-23' },
  { id: 'strava', date: '2026-12-23' },
  { id: 'rides', date: '2026-12-23' },
  { id: 'wheelsets', date: '2026-12-23' },
];

/** The news that has been added since the user last opened the list. */
export function unreadNews({ settings, bikes, shoes }) {
  // Everything is new to someone who has just arrived, so nothing is marked as news.
  if (!settings.newsSeen && !bikes.length && !shoes.length) return [];
  const seen = NEWS.findIndex(n => n.id === settings.newsSeen);
  return seen < 0 ? NEWS : NEWS.slice(0, seen);
}

export function markNewsSeen({ settings }) {
  settings.newsSeen = NEWS[0].id;
}
