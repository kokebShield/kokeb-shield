import { Globe, Handshake, Lock, type LucideIcon } from 'lucide-react';
import { cn } from '../cn.js';

export type TrafficLightState = 'local' | 'consent' | 'public';

const states: Record<TrafficLightState, { label: string; Icon: LucideIcon; tone: string }> = {
  local: {
    label: 'Never leaves this phone',
    Icon: Lock,
    tone: 'text-danger',
  },
  consent: {
    label: 'Shared only with your consent',
    Icon: Handshake,
    tone: 'text-warning',
  },
  public: {
    label: 'Public information',
    Icon: Globe,
    tone: 'text-primary',
  },
};

export function TrafficLightChip({ state }: { state: TrafficLightState }) {
  const item = states[state];
  const Icon = item.Icon;

  return (
    <span className={cn('inline-flex min-h-tap items-center gap-2 text-[1rem]', item.tone)}>
      <Icon aria-hidden="true" size={20} strokeWidth={2} />
      <span>{item.label}</span>
    </span>
  );
}
