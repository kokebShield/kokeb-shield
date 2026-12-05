import { randomUUID } from 'node:crypto';
import type { StaffStreamEvent } from '@safe-path/shared';
import { API_ROUTES } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import { createStaffGuard, type AuthenticatedStaff } from '../../plugins/auth.js';

function shouldDeliverToStaff(staff: AuthenticatedStaff, evt: StaffStreamEvent): boolean {
  if (evt.event === 'heartbeat') {
    return true;
  }
  if (evt.event === 'alert.created') {
    return staff.role === 'responder' || staff.role === 'admin';
  }
  if (staff.role === 'admin') {
    return true;
  }
  return evt.data.serviceId === staff.serviceId;
}

export async function registerStaffStreamRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
  streamBus: StaffStreamBus,
): Promise<void> {
  const guard = createStaffGuard(db, env, {
    requireMfa: true,
  });

  const activeStreams = new Set<() => void>();

  app.addHook('onClose', async () => {
    for (const closeStream of activeStreams) {
      closeStream();
    }
    activeStreams.clear();
  });

  app.get(
    API_ROUTES.STAFF_STREAM,
    {
      preHandler: guard,
    },
    (request, reply) => {
      const staff = request.staff!;

      reply.hijack();
      const raw = reply.raw;
      raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });

      const writeEvent = (evt: StaffStreamEvent) => {
        if (raw.writableEnded) {
          return;
        }
        raw.write(`id: ${evt.id}\nevent: ${evt.event}\ndata: ${JSON.stringify(evt)}\n\n`);
      };

      writeEvent({
        event: 'heartbeat',
        id: randomUUID(),
        at: new Date().toISOString(),
        data: {},
      });

      const unsubscribe = streamBus.subscribe((evt) => {
        if (shouldDeliverToStaff(staff, evt)) {
          writeEvent(evt);
        }
      });

      const heartbeat = setInterval(() => {
        writeEvent({
          event: 'heartbeat',
          id: randomUUID(),
          at: new Date().toISOString(),
          data: {},
        });
      }, 25_000);
      heartbeat.unref();

      const cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        activeStreams.delete(cleanup);
        if (!raw.writableEnded) {
          raw.end();
        }
      };

      activeStreams.add(cleanup);
      request.raw.once('close', cleanup);
    },
  );
}
