// Mirrors the backend module (backend/src/modules/ibs). The Bristol reference texts come from the API
// (GET /ibs/reference); only presentation (colour, icon) lives in the frontend.

export type Status = 'GOOD' | 'OKAY' | 'FLARE' | 'SICK';
export type SickReason = 'IBS_FLARE' | 'COLD_FEVER' | 'FOOD_POISONING' | 'STOMACH_BUG' | 'OTHER';
export type GutBand = 'GOOD' | 'OKAY' | 'ROUGH' | 'SEVERE';
export type BristolBand = 'CONSTIPATED' | 'HEALTHY' | 'WATCH' | 'LOOSE';
export type MealKind = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK' | 'DRINK';
export type TriggerCategory = 'FOOD' | 'DRINK' | 'OTHER';
export type RedFlag = 'BLOOD' | 'MUCUS' | 'SEVERE_PAIN' | 'FEVER';

export interface BristolType {
  number: number;
  name: string;
  description: string;
  band: BristolBand;
  transitHours: number;
  meaning: string;
}

export interface Reference {
  bristol: BristolType[];
  note: string;
}

export interface GutScore {
  score: number | null;
  band: GutBand | null;
  components: { name: 'bristol' | 'pain' | 'bloating' | 'urgency' | 'blood'; badness: number; weight: number }[];
}

export interface Movement {
  id: number;
  date: string;
  time: string | null;
  bristol: number;
  urgency: number;
  pain: number | null;
  blood: boolean;
  mucus: boolean;
  notes: string | null;
}

export interface TriggerRef {
  id: number;
  name: string;
  category: TriggerCategory;
}

export interface Meal {
  id: number;
  date: string;
  time: string | null;
  kind: MealKind;
  description: string;
  triggers: TriggerRef[];
}

export interface Medication {
  id: number;
  date: string;
  time: string | null;
  name: string;
  dose: string | null;
  notes: string | null;
}

export type MedicationData = {
  date: string;
  time?: string | null;
  name: string;
  dose?: string | null;
  notes?: string | null;
};

export interface MedicationName {
  name: string;
  lastDose: string | null;
  count: number;
}

export type HabitAuto = 'ALL_MEALS' | 'EARLY_DINNER' | 'NO_OUTSIDE_FOOD' | 'NO_SPICY_OILY';

export interface DayHabit {
  id: number;
  name: string;
  archived: boolean;
  auto: HabitAuto | null;
  done: boolean;
  autoValue: boolean | null; // what the meal rule says (automatic habits only)
  overridden: boolean; // changed by hand for this day
}

export interface Habit {
  id: number;
  name: string;
  archived: boolean;
  sortOrder: number;
  auto: HabitAuto | null;
  last7: number;
  last30: number;
  total: number;
}

export interface IbsDay {
  date: string;
  status: Status | null;
  sickReason: SickReason | null;
  fever: boolean;
  vomiting: boolean;
  tookMedication: boolean;
  bloating: number | null;
  painMax: number | null;
  notes: string | null;
  movements: Movement[];
  meals: Meal[];
  medications: Medication[];
  // The yes/no switch itself; tookMedication is also true when any dose is logged
  medicationSwitch: boolean;
  habits: DayHabit[];
  habitsDone: number;
  habitsTotal: number;
  gut: GutScore;
  disagrees: boolean;
  redFlags: RedFlag[];
  excludedFromInsights: boolean;
  hasData: boolean;
}

export interface SaveDayData {
  status?: Status | null;
  sickReason?: SickReason | null;
  fever?: boolean;
  vomiting?: boolean;
  tookMedication?: boolean;
  bloating?: number | null;
  painMax?: number | null;
  notes?: string | null;
}

export type MovementData = {
  date: string;
  time?: string | null;
  bristol: number;
  urgency?: number;
  pain?: number | null;
  blood?: boolean;
  mucus?: boolean;
  notes?: string | null;
};

export type MealData = {
  date: string;
  time?: string | null;
  kind: MealKind;
  description?: string;
  triggerIds?: number[];
};

export interface TriggerTag {
  id: number;
  name: string;
  category: TriggerCategory;
  archived: boolean;
  mealCount: number;
}

export interface Summary {
  streak: { current: number; best: number };
  counts: { good: number; okay: number; flare: number; sick: number; sickByReason: Record<string, number> };
  redFlag: { flaggedDays: number; windowDays: number; show: boolean };
}

export interface BristolStats {
  total: number;
  healthyPct: number | null;
  avgType: number | null;
  perLoggedDay: number | null;
  longestGapHours: number | null;
  daysSinceHealthy: number | null;
  distribution: number[];
}

export interface TrendNote {
  kind: string;
  text: string;
  current: number;
  previous: number;
}

export interface BristolReport {
  from: string;
  to: string;
  days: number;
  heat: 'worst' | 'avg';
  points: { id: number; date: string; time: string | null; bristol: number; band: BristolBand }[];
  heatmap: { date: string; value: number | null; count: number }[];
  stats: BristolStats;
  trend: TrendNote;
}

export type InsightLabel = 'possible_link' | 'no_clear_link' | 'not_enough_data';

export interface TriggerInsight {
  trigger: string;
  exposureDays: number;
  exposureBad: number;
  exposureRate: number | null;
  otherDays: number;
  otherBad: number;
  otherRate: number | null;
  gapPts: number | null;
  label: InsightLabel;
  confidence: 'low' | 'solid' | null; // low: fewer than 10 days on either side
}

export interface Insights {
  excluded: { total: number; byReason: Record<string, number> };
  daysConsidered: number;
  tagsTested: number; // tags with at least one meal in range
  triggers: TriggerInsight[];
}

export interface IbsImportConflict {
  date: string;
  field: string;
  existing: string;
  incoming: string;
}

export interface IbsImportResult {
  triggersCreated: number;
  habitsCreated: number;
  habitChecksAdded: number;
  daysAdded: number;
  daysMerged: number;
  daysSkipped: number;
  conflicts: IbsImportConflict[];
  conflictsTotal: number;
  preview: boolean;
  movementsAdded: number;
  movementsDuplicate: number;
  mealsAdded: number;
  mealsDuplicate: number;
  medicationsAdded: number;
  medicationsDuplicate: number;
}
