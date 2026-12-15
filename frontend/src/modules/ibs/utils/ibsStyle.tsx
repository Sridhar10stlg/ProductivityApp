import SentimentVerySatisfiedIcon from '@mui/icons-material/SentimentVerySatisfied';
import SentimentSatisfiedIcon from '@mui/icons-material/SentimentSatisfied';
import SentimentDissatisfiedIcon from '@mui/icons-material/SentimentDissatisfied';
import SickIcon from '@mui/icons-material/Sick';
import type { ReactElement } from 'react';
import type { BristolBand, GutBand, HabitAuto, MealKind, RedFlag, SickReason, Status } from '../types/ibs.types';

// ─── Daily status ───────────────────────────────────────────
// Colours are green, light green, amber and red as asked, but colour is never the only signal: every
// status also has its own icon and a text label.

export const STATUS_ORDER: Status[] = ['GOOD', 'OKAY', 'FLARE', 'SICK'];

export const STATUS_STYLE: Record<Status, { label: string; color: string; text: string; icon: ReactElement }> = {
  GOOD: { label: 'Good', color: '#2e7d32', text: '#ffffff', icon: <SentimentVerySatisfiedIcon /> },
  OKAY: { label: 'Okay', color: '#9ccc65', text: '#1b1b1b', icon: <SentimentSatisfiedIcon /> },
  FLARE: { label: 'Flare', color: '#ffb300', text: '#1b1b1b', icon: <SentimentDissatisfiedIcon /> },
  SICK: { label: 'Sick', color: '#c62828', text: '#ffffff', icon: <SickIcon /> },
};

export const SICK_REASON_LABEL: Record<SickReason, string> = {
  IBS_FLARE: 'IBS flare',
  COLD_FEVER: 'Cold or fever',
  FOOD_POISONING: 'Food poisoning',
  STOMACH_BUG: 'Stomach bug',
  OTHER: 'Other',
};

// ─── Computed gut band (same four levels as the manual status) ──

export const GUT_BAND_STYLE: Record<GutBand, { label: string; color: string; text: string }> = {
  GOOD: { label: 'Good', color: '#2e7d32', text: '#ffffff' },
  OKAY: { label: 'Okay', color: '#9ccc65', text: '#1b1b1b' },
  ROUGH: { label: 'Rough', color: '#ffb300', text: '#1b1b1b' },
  SEVERE: { label: 'Severe', color: '#c62828', text: '#ffffff' },
};

// ─── Bristol: colours from the Okabe-Ito palette (no red versus green), always paired with the type
// number and a glyph, so a type is never identified by colour alone ──

export const BRISTOL_STYLE: Record<number, { color: string; text: string }> = {
  1: { color: '#0072B2', text: '#ffffff' },
  2: { color: '#56B4E9', text: '#1b1b1b' },
  3: { color: '#009E73', text: '#0b0b0b' },
  4: { color: '#009E73', text: '#0b0b0b' },
  5: { color: '#E69F00', text: '#1b1b1b' },
  6: { color: '#D55E00', text: '#1b1b1b' },
  7: { color: '#CC79A7', text: '#1b1b1b' },
};

export const BAND_LABEL: Record<BristolBand, string> = {
  CONSTIPATED: 'Constipated (1-2)',
  HEALTHY: 'Healthy (3-4)',
  WATCH: 'Watch (5)',
  LOOSE: 'Loose (6-7)',
};

// A different marker shape per band, for charts, so bands differ by shape as well as colour.
export const BAND_SHAPE: Record<BristolBand, 'diamond' | 'circle' | 'triangle' | 'square'> = {
  CONSTIPATED: 'diamond',
  HEALTHY: 'circle',
  WATCH: 'triangle',
  LOOSE: 'square',
};

// ─── Other labels ───────────────────────────────────────────

export const MEAL_KIND_LABEL: Record<MealKind, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
  SNACK: 'Snack',
  DRINK: 'Drink',
};

export const URGENCY_LABEL = ['No urgency', 'Mild urgency', 'Strong urgency', 'Could not wait'];

export const RED_FLAG_LABEL: Record<RedFlag, string> = {
  BLOOD: 'Blood',
  MUCUS: 'Mucus',
  SEVERE_PAIN: 'Severe pain',
  FEVER: 'Fever',
};

export const DISCLAIMER = 'Tracking, not medical advice. This log helps you spot patterns and never diagnoses anything.';
export const RED_FLAG_HINT =
  'These have shown up several times recently. If they keep happening, consider speaking to a doctor.';

// What makes an automatic food habit tick (worked out from the meal log; the tag names match the backend rules)
export const HABIT_AUTO_LABEL: Record<HabitAuto, string> = {
  ALL_MEALS: 'Ticked when breakfast, lunch and dinner are all logged',
  EARLY_DINNER: 'Ticked when dinner is logged before 8 pm',
  NO_OUTSIDE_FOOD: 'Ticked when meals are logged and none is tagged Outside food or Fast food',
  NO_SPICY_OILY: 'Ticked when meals are logged and none is tagged Spicy food, Oily food or Fatty or fried food',
};
