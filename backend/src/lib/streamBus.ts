import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { StaffStreamEvent } from '@safe-path/shared';

export class StaffStreamBus {
  private readonly emitter = new EventEmitter();

  publish(
    event: Exclude<StaffStreamEvent['event'], 'heartbeat'>,
    data: StaffStreamEvent['data'],
  ): StaffStreamEvent {
    const payload: StaffStreamEvent = {
      event,
      id: randomUUID(),
      at: new Date().toISOString(),
      data,
    };
    this.emitter.emit('staff-event', payload);
    return payload;
  }

  subscribe(listener: (event: StaffStreamEvent) => void): () => void {
    this.emitter.on('staff-event', listener);
    return () => {
      this.emitter.off('staff-event', listener);
    };
  }
}
