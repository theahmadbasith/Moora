export interface Timeline<T> {
  past: T[];
  now: T;
  next: T[];
  tag?: string;
}

const LIMIT = 80;

/** Perubahan beruntun dengan `tag` sama, misalnya satu geseran, menjadi satu langkah urungkan. */
export function change<T>(
  time: Timeline<T>,
  now: T,
  tag?: string,
): Timeline<T> {
  if (now === time.now) return time;
  if (tag && tag === time.tag) return { ...time, now, next: [] };
  return {
    past: [...time.past.slice(1 - LIMIT), time.now],
    now,
    next: [],
    tag,
  };
}
export function undo<T>(time: Timeline<T>): Timeline<T> {
  if (!time.past.length) return time;
  return {
    past: time.past.slice(0, -1),
    now: time.past[time.past.length - 1],
    next: [time.now, ...time.next],
  };
}
export function redo<T>(time: Timeline<T>): Timeline<T> {
  if (!time.next.length) return time;
  return {
    past: [...time.past, time.now],
    now: time.next[0],
    next: time.next.slice(1),
  };
}
