// The Bristol Stool Scale: the single source of truth for the seven types.
// The backend serves it at GET /api/v1/ibs/reference and the frontend loads it from there, adding only
// presentation (colour, icon) keyed by the type number. Do not copy these texts into the frontend.
//
// Transit times are rough, rounded averages for whole-gut transit. They vary a lot between people and
// from day to day, they are shown for orientation only, and nothing is calculated from them.

export type BristolNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type BristolBand = 'CONSTIPATED' | 'HEALTHY' | 'WATCH' | 'LOOSE';

export interface BristolType {
  number: BristolNumber;
  name: string; // short name
  description: string; // what it looks like
  band: BristolBand;
  transitHours: number; // approximate average, hours
  meaning: string; // plain-language meaning
}

// Typed as a full record so the build fails if any of the seven types is missing.
const BRISTOL_BY_NUMBER: Record<BristolNumber, BristolType> = {
  1: {
    number: 1,
    name: 'Hard lumps',
    description: 'Separate hard lumps, like nuts',
    band: 'CONSTIPATED',
    transitHours: 100,
    meaning: 'Severe constipation',
  },
  2: {
    number: 2,
    name: 'Lumpy sausage',
    description: 'Sausage-shaped but lumpy',
    band: 'CONSTIPATED',
    transitHours: 72,
    meaning: 'Mild constipation',
  },
  3: {
    number: 3,
    name: 'Cracked sausage',
    description: 'Sausage with cracks on the surface',
    band: 'HEALTHY',
    transitHours: 48,
    meaning: 'Normal',
  },
  4: {
    number: 4,
    name: 'Smooth sausage',
    description: 'Smooth, soft sausage or snake',
    band: 'HEALTHY',
    transitHours: 32,
    meaning: 'Normal, the ideal',
  },
  5: {
    number: 5,
    name: 'Soft blobs',
    description: 'Soft blobs with clear-cut edges',
    band: 'WATCH',
    transitHours: 24,
    meaning: 'Low fibre, or trending loose',
  },
  6: {
    number: 6,
    name: 'Mushy',
    description: 'Fluffy, mushy pieces with ragged edges',
    band: 'LOOSE',
    transitHours: 15,
    meaning: 'Mild diarrhoea',
  },
  7: {
    number: 7,
    name: 'Watery',
    description: 'Watery, no solid pieces',
    band: 'LOOSE',
    transitHours: 10,
    meaning: 'Severe diarrhoea',
  },
};

export const BRISTOL_TYPES: BristolType[] = [1, 2, 3, 4, 5, 6, 7].map((n) => BRISTOL_BY_NUMBER[n as BristolNumber]);

export const bristolBand = (n: number): BristolBand =>
  (BRISTOL_BY_NUMBER[n as BristolNumber] ?? BRISTOL_BY_NUMBER[4]).band;

export const BRISTOL_NOTE =
  'Transit times are approximate averages and vary a lot between people. This is a tracking tool, not medical advice.';
