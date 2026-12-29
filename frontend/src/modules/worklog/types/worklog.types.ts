export type Priority = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH';
export type SourceType = 'TASK' | 'SUBTASK' | 'STEP' | 'MANUAL';
export type RowColor = 'gold' | 'red';

export interface WorklogEntry {
  id: number;
  date: string | null; // null = no day recorded
  natureOfWork: string | null;
  account: string | null;
  projectWork: string | null;
  importantTasksFeatures: string | null;
  toolsTechSkills: string | null;
  remarks: string | null;
  attachments: string | null;
  priority: Priority;
  rowColor: RowColor | null;
  status: string | null;
  achievement: boolean;
  month: string | null; // "2026-05", worked out by the server
  week: number | null; // ISO week number
  missing: string[]; // details still empty: Nature of Work, Account, Project / Work, Status
  sourceType: SourceType;
  sourceId: number | null;
  sourceTicketKey?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateWorklogData {
  date?: string | null;
  status?: string | null;
  achievement?: boolean;
  natureOfWork?: string | null;
  account?: string | null;
  projectWork?: string | null;
  importantTasksFeatures?: string | null;
  toolsTechSkills?: string | null;
  remarks?: string | null;
  attachments?: string | null;
  priority?: Priority;
  rowColor?: RowColor | null;
}

export interface CreateWorklogData {
  date: string | null;
  status?: string | null;
  achievement?: boolean;
  natureOfWork?: string | null;
  account?: string | null;
  projectWork?: string | null;
  importantTasksFeatures?: string | null;
  toolsTechSkills?: string | null;
  remarks?: string | null;
  attachments?: string | null;
  priority?: Priority;
  sourceType?: SourceType;
  sourceId?: number | null;
}

export type WorklogColumn = keyof Omit<WorklogEntry, 'id' | 'sourceType' | 'sourceId' | 'sourceTicketKey' | 'createdAt' | 'updatedAt'>;

// ─── Dropdown lists ───
export type OptionKind = 'NATURE' | 'ACCOUNT' | 'STATUS' | 'PROJECT' | 'TOOL';
export interface OptionItem {
  id: number;
  value: string;
  used: number; // entries that carry it
}
export interface AccountItem extends OptionItem {
  projects: OptionItem[];
}
export interface OptionLists {
  natures: OptionItem[];
  accounts: AccountItem[];
  statuses: OptionItem[];
  toolList: OptionItem[];
  tools: string[];
}

// ─── Search ───
export interface WorklogSearchResult {
  total: number;
  results: WorklogEntry[];
}

// ─── Dashboard ───
export interface Counted {
  name: string;
  count: number;
}
export interface WorklogDashboard {
  filter: { month: string; account: string };
  months: string[];
  accounts: string[];
  totals: {
    entries: number;
    projects: number;
    accounts: number;
    activeDays: number;
    achievements: number;
    incomplete: number;
    noDate: number;
    latestDate: string | null;
    firstDate: string | null;
    busiestDay: { date: string; count: number } | null;
    currentStreak: number;
    longestStreak: number;
  };
  byNature: Counted[];
  byAccount: Counted[];
  byStatus: Counted[];
  byProject: (Counted & { account: string | null })[];
  byTool: Counted[];
  byMonth: { month: string; count: number }[];
  byWeekday: number[];
  heatmap: { date: string; count: number }[];
  recentAchievements: WorklogEntry[];
  recent: WorklogEntry[];
}

// ─── Import ───
export interface WorklogImportResult {
  imported: number;
  duplicates: number;
  merged: number;
  undated: number;
  achievements: number;
  optionsAdded: { natures: number; accounts: number; statuses: number; projects: number };
  preview: boolean;
}
