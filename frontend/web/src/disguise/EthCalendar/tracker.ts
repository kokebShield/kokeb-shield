import { addDaysToKey, diffDaysKeys, toDateKey } from './ethiopic.js';

export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';

export type DayEntry = {
  flow?: FlowLevel | undefined;
  moods: string[];
  sleep?: string | undefined;
  symptoms: string[];
  note?: string | undefined;
};

export type TrackerState = {
  entries: Record<string, DayEntry>;
  isSample: boolean;
};

const STORAGE_KEY = 'cycle_tracker_v1';
const DEFAULT_CYCLE_LENGTH = 28;
const DEFAULT_PERIOD_LENGTH = 5;

export function buildSampleState(referenceDate = new Date()): TrackerState {
  const todayKey = toDateKey(referenceDate);
  // Seed a realistic cycle starting 18 days ago (26d avg -> Day 19, next period in 8 days)
  const periodStart = addDaysToKey(todayKey, -18);
  const entries: Record<string, DayEntry> = {};

  const flows: FlowLevel[] = ['medium', 'heavy', 'medium', 'light', 'light'];
  for (let i = 0; i < flows.length; i += 1) {
    entries[addDaysToKey(periodStart, i)] = {
      flow: flows[i] ?? 'none',
      moods: i === 0 ? ['Tired'] : [],
      symptoms: i < 2 ? ['Cramps'] : [],
    };
  }

  entries[addDaysToKey(todayKey, -5)] = {
    flow: 'none',
    moods: ['Energized'],
    sleep: 'Moderate (6-7h)',
    symptoms: [],
  };

  entries[addDaysToKey(todayKey, -2)] = {
    flow: 'none',
    moods: ['Calm'],
    sleep: 'Restful (8h+)',
    symptoms: [],
  };

  entries[todayKey] = {
    flow: 'none',
    moods: ['Steady', 'Calm'],
    sleep: 'Restful (8h+)',
    symptoms: [],
  };

  return { entries, isSample: true };
}

export function loadTrackerState(referenceDate = new Date()): TrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildSampleState(referenceDate);
    const parsed = JSON.parse(raw) as Partial<TrackerState>;
    if (parsed && typeof parsed.entries === 'object' && parsed.entries !== null) {
      return {
        entries: parsed.entries,
        isSample: Boolean(parsed.isSample),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return buildSampleState(referenceDate);
}

export function saveTrackerState(state: TrackerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage write errors
  }
}

export function isFlowEntry(entry?: DayEntry): boolean {
  return Boolean(entry?.flow && entry.flow !== 'none');
}

export function hasAnyLog(entry?: DayEntry): boolean {
  if (!entry) return false;
  return (
    isFlowEntry(entry) ||
    entry.moods.length > 0 ||
    Boolean(entry.sleep) ||
    entry.symptoms.length > 0 ||
    Boolean(entry.note?.trim())
  );
}

export type CycleRange = {
  start: string;
  end: string;
  lengthDays: number;
};

export type CycleAnalysis = {
  cycles: CycleRange[];
  avgCycleLength: number;
  avgPeriodLength: number;
  latestCycleStart: string | null;
  nextPredictedStart: string | null;
  predictedPeriodKeys: Set<string>;
  fertileKeys: Set<string>;
  ovulationKeys: Set<string>;
};

export function analyzeCycles(
  entries: Record<string, DayEntry>,
  referenceKey = toDateKey(new Date()),
): CycleAnalysis {
  const flowKeys = Object.keys(entries)
    .filter((key) => isFlowEntry(entries[key]))
    .sort();

  const cycles: CycleRange[] = [];
  for (const key of flowKeys) {
    const last = cycles[cycles.length - 1];
    if (!last || diffDaysKeys(last.end, key) > 6) {
      cycles.push({ start: key, end: key, lengthDays: 1 });
    } else {
      last.end = key;
      last.lengthDays = diffDaysKeys(last.start, key) + 1;
    }
  }

  let avgCycleLength = DEFAULT_CYCLE_LENGTH;
  if (cycles.length >= 2) {
    const diffs: number[] = [];
    for (let i = 1; i < cycles.length; i += 1) {
      const diff = diffDaysKeys(cycles[i - 1]!.start, cycles[i]!.start);
      if (diff >= 18 && diff <= 45) diffs.push(diff);
    }
    if (diffs.length > 0) {
      avgCycleLength = Math.round(diffs.reduce((acc, v) => acc + v, 0) / diffs.length);
    }
  } else if (cycles.length === 1) {
    // Default 26d cycle baseline for a single logged period (matching preview metrics)
    avgCycleLength = 26;
  }

  const avgPeriodLength =
    cycles.length > 0
      ? Math.max(
          2,
          Math.min(8, Math.round(cycles.reduce((acc, c) => acc + c.lengthDays, 0) / cycles.length)),
        )
      : DEFAULT_PERIOD_LENGTH;

  const latestCycleStart = cycles.length > 0 ? cycles[cycles.length - 1]!.start : null;
  const predictedPeriodKeys = new Set<string>();
  const fertileKeys = new Set<string>();
  const ovulationKeys = new Set<string>();

  let nextPredictedStart: string | null = null;
  if (latestCycleStart) {
    // Also mark fertile windows & predicted remaining days for recorded cycles
    for (let i = 0; i < cycles.length; i += 1) {
      const cycStart = cycles[i]!.start;
      const nextRealStart = cycles[i + 1]?.start ?? addDaysToKey(cycStart, avgCycleLength);
      const ovulKey = addDaysToKey(nextRealStart, -14);
      ovulationKeys.add(ovulKey);
      for (let offset = -3; offset <= 1; offset += 1) {
        fertileKeys.add(addDaysToKey(ovulKey, offset));
      }
      // If a current period just began with 1-2 logged days, predict remaining flow days up to avgPeriodLength
      if (i === cycles.length - 1 && cycles[i]!.lengthDays < avgPeriodLength) {
        for (let d = 0; d < avgPeriodLength; d += 1) {
          const pKey = addDaysToKey(cycStart, d);
          if (!isFlowEntry(entries[pKey]) && diffDaysKeys(cycStart, pKey) < avgPeriodLength) {
            predictedPeriodKeys.add(pKey);
          }
        }
      }
    }

    // Project future cycles forward up to 90 days past referenceKey
    let cycleStart = latestCycleStart;
    while (diffDaysKeys(referenceKey, cycleStart) < 90) {
      const nextStart = addDaysToKey(cycleStart, avgCycleLength);
      if (!nextPredictedStart && diffDaysKeys(referenceKey, nextStart) >= 0) {
        nextPredictedStart = nextStart;
      }

      const ovulKey = addDaysToKey(nextStart, -14);
      ovulationKeys.add(ovulKey);
      for (let offset = -3; offset <= 1; offset += 1) {
        fertileKeys.add(addDaysToKey(ovulKey, offset));
      }

      for (let d = 0; d < avgPeriodLength; d += 1) {
        const pKey = addDaysToKey(nextStart, d);
        if (!isFlowEntry(entries[pKey])) {
          predictedPeriodKeys.add(pKey);
        }
      }

      cycleStart = nextStart;
    }
    if (!nextPredictedStart) {
      nextPredictedStart = addDaysToKey(latestCycleStart, avgCycleLength);
    }
  }

  return {
    cycles,
    avgCycleLength,
    avgPeriodLength,
    latestCycleStart,
    nextPredictedStart,
    predictedPeriodKeys,
    fertileKeys,
    ovulationKeys,
  };
}

export function getDayCycleSummary(
  dateKey: string,
  entries: Record<string, DayEntry>,
  analysis: CycleAnalysis,
): {
  cycleDay: number | null;
  daysUntilNext: number | null;
  phase: 'period' | 'fertile' | 'ovulation' | 'follicular' | 'luteal' | 'untracked';
} {
  const { cycles, latestCycleStart, avgCycleLength, fertileKeys, ovulationKeys } = analysis;
  if (!latestCycleStart) {
    return { cycleDay: null, daysUntilNext: null, phase: 'untracked' };
  }

  // Use the recorded cycle active on dateKey (most recent cycle starting <= dateKey) when viewing history
  let anchorStart = latestCycleStart;
  for (let i = cycles.length - 1; i >= 0; i -= 1) {
    if (diffDaysKeys(cycles[i]!.start, dateKey) >= 0) {
      anchorStart = cycles[i]!.start;
      break;
    }
  }

  const rawDiff = diffDaysKeys(anchorStart, dateKey);
  const offset =
    rawDiff >= 0
      ? rawDiff % avgCycleLength
      : ((rawDiff % avgCycleLength) + avgCycleLength) % avgCycleLength;
  const cycleDay = offset + 1;
  const daysUntilNext = avgCycleLength - offset;

  if (isFlowEntry(entries[dateKey])) {
    return { cycleDay, daysUntilNext, phase: 'period' };
  }
  if (ovulationKeys.has(dateKey)) {
    return { cycleDay, daysUntilNext, phase: 'ovulation' };
  }
  if (fertileKeys.has(dateKey)) {
    return { cycleDay, daysUntilNext, phase: 'fertile' };
  }
  if (cycleDay <= 13) {
    return { cycleDay, daysUntilNext, phase: 'follicular' };
  }
  return { cycleDay, daysUntilNext, phase: 'luteal' };
}
