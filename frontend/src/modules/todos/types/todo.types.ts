export type Priority = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH';
export type RepeatUnit = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type SmartView = 'myday' | 'important' | 'planned' | 'all';

export interface TaskList {
  id: number;
  name: string;
  icon: string | null;
  color: string | null;
  sortOrder: number;
  keyPrefix: string; // ticket ids in this list look like PER-12
  taskCount: number;
}

// Task (level 0) > Sub-task (level 1) > Step (level 2). One shape for all three.
export interface TaskRef {
  id: number;
  title: string;
  ticketKey: string;
  level: number;
}

// The Workbook details an item will be logged with when completed: its own, else the nearest item above it that has them
export interface WorkbookDetails {
  nature: string | null;
  account: string | null;
  project: string | null;
  tools: string | null;
}

// An item shown under its parent: a task's sub-tasks, or a sub-task's steps
export interface TaskChild {
  id: number;
  title: string;
  completed: boolean;
  important: boolean;
  priority: Priority;
  dueDate: string | null;
  level: number;
  ticketKey: string;
  sortOrder: number;
  parentId: number | null;
  wlNature: string | null;
  wlAccount: string | null;
  wlProject: string | null;
  wlTools: string | null;
  wlEffective: WorkbookDetails;
  children?: TaskChild[];
}
export interface Task {
  id: number;
  title: string;
  note: string | null;
  completed: boolean;
  completedAt: string | null;
  important: boolean;
  myDay: boolean;
  myDayDate: string | null;
  startTime: string | null; // "HH:mm", a time slot in My Day
  endTime: string | null;
  dueDate: string | null;
  priority: Priority;
  sortOrder: number;
  repeatUnit: RepeatUnit | null;
  repeatEvery: number;
  repeatDays: string | null; // weekly only, "1,3,5" (0 = Sunday)
  spawnedTaskId: number | null;
  listId: number | null;
  list: TaskList | null;
  parentId: number | null;
  level: number; // 0 task, 1 sub-task, 2 step
  ticketKey: string; // e.g. PER-12, assigned once
  wlNature: string | null; // Workbook details filled in ahead of time; the rest is asked for on completion
  wlAccount: string | null;
  wlProject: string | null;
  wlTools: string | null;
  wlEffective: WorkbookDetails;
  children: TaskChild[];
  ancestors: TaskRef[]; // the path above it, top-down (empty for a task)
  createdAt: string;
  updatedAt: string;
}

export interface TaskStats {
  myDay: number;
  important: number;
  planned: number;
  all: number;
  lists: Record<number, number>;
}

export interface CreateTaskData {
  title: string;
  note?: string;
  dueDate?: string;
  priority?: Priority;
  listId?: number;
  parentId?: number; // makes it a sub-task (of a task) or a step (of a sub-task)
  important?: boolean;
  myDay?: boolean;
  startTime?: string | null;
  endTime?: string | null;
}

export interface UpdateTaskData {
  title?: string;
  note?: string | null;
  completed?: boolean;
  completeChildren?: boolean; // with completed: true, also completes everything open under it
  important?: boolean;
  myDay?: boolean;
  startTime?: string | null; // null = no time slot
  endTime?: string | null;
  dueDate?: string | null;
  priority?: Priority;
  listId?: number | null; // null = take the task out of its list
  sortOrder?: number;
  repeatUnit?: RepeatUnit | null; // null = stop repeating
  repeatEvery?: number;
  repeatDays?: string | null;
  wlNature?: string | null;
  wlAccount?: string | null;
  wlProject?: string | null;
  wlTools?: string | null;
  worklog?: CompletionDetails; // with completed: true: what was asked for when ticking it
}

// The Workbook row a completion creates: what the dialog collected
export interface CompletionDetails {
  date?: string;
  natureOfWork?: string | null;
  account?: string | null;
  projectWork?: string | null;
  toolsTechSkills?: string | null;
  status?: string | null;
  remarks?: string | null;
  achievement?: boolean;
}

// What updating a task returns. Completing a repeating task also returns the occurrence it just created.
export type UpdatedTask = Task & { nextTask?: Task };
