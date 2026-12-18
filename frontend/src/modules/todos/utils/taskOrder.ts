import dayjs from 'dayjs';
import type { Task } from '../types/todo.types';

export type SortKey = 'MANUAL' | 'DUE' | 'PRIORITY' | 'TITLE' | 'NEWEST';

export const SORT_LABELS: Record<SortKey, string> = {
  MANUAL: 'Manual order',
  DUE: 'Due date',
  PRIORITY: 'Priority',
  TITLE: 'Title (A-Z)',
  NEWEST: 'Newest first',
};

const PRIORITY_RANK: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2, NONE: 3 };

// Sorts a copy. Items with no due date go last when sorting by due date; ties keep the order the server sent.
export function sortTasks(tasks: Task[], key: SortKey): Task[] {
  if (key === 'MANUAL') return tasks;
  const copy = [...tasks];
  copy.sort((a, b) => {
    switch (key) {
      case 'DUE':
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      case 'PRIORITY':
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      case 'TITLE':
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      case 'NEWEST':
        return b.createdAt.localeCompare(a.createdAt);
    }
  });
  return copy;
}

export type DueGroup = 'Overdue' | 'Today' | 'Tomorrow' | 'This week' | 'Later';
export const DUE_GROUPS: DueGroup[] = ['Overdue', 'Today', 'Tomorrow', 'This week', 'Later'];

// Which bucket a due date falls in, relative to `now` ("This week" means the next 2 to 7 days)
export function dueGroup(dueDate: string, now = dayjs()): DueGroup {
  const days = dayjs(dueDate).startOf('day').diff(now.startOf('day'), 'day');
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days <= 7) return 'This week';
  return 'Later';
}

export function groupByDue(tasks: Task[]): { group: DueGroup; tasks: Task[] }[] {
  const buckets = new Map<DueGroup, Task[]>();
  for (const t of tasks) {
    const g = t.dueDate ? dueGroup(t.dueDate) : 'Later';
    buckets.set(g, [...(buckets.get(g) ?? []), t]);
  }
  return DUE_GROUPS.filter((g) => buckets.has(g)).map((g) => ({ group: g, tasks: buckets.get(g)! }));
}
