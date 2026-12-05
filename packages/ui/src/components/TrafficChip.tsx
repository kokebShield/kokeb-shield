import { TrafficLightChip, type TrafficLightState } from './TrafficLightChip.js';

const map = {
  red: 'local',
  amber: 'consent',
  green: 'public',
} as const satisfies Record<string, TrafficLightState>;

export function TrafficChip({ level }: { level: keyof typeof map }) {
  return <TrafficLightChip state={map[level]} />;
}
