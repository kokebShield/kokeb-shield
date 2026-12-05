import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CareItemSchema,
  FrictionCardSchema,
  HelplineSchema,
  PlanStepSchema,
  RightsCardSchema,
  ScenarioSchema,
  ServiceSchema,
  TechAbuseItemSchema,
} from '@safe-path/shared';
import { describe, expect, it } from 'vitest';

const root = dirname(fileURLToPath(import.meta.url));

type SchemaLike = {
  safeParse: (input: unknown) => { success: true; data: unknown } | { success: false };
};

const contentFiles: Array<{ file: string; schema: SchemaLike }> = [
  { file: 'helplines.json', schema: HelplineSchema },
  { file: 'scenarios.json', schema: ScenarioSchema },
  { file: 'plan-steps.json', schema: PlanStepSchema },
  { file: 'care-sv.json', schema: CareItemSchema },
  { file: 'rights-cards.json', schema: RightsCardSchema },
  { file: 'friction-cards.json', schema: FrictionCardSchema },
  { file: 'tech-abuse.json', schema: TechAbuseItemSchema },
];

describe('@safe-path/content', () => {
  it.each(contentFiles)('validates all items in $file against its schema', ({ file, schema }) => {
    const raw = readFileSync(join(root, file), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    expect(Array.isArray(parsed)).toBe(true);
    const items = parsed as unknown[];
    expect(items.length).toBeGreaterThan(0);

    for (const item of items) {
      const result = schema.safeParse(item);
      expect(result.success).toBe(true);
      if (result.success) {
        const record = result.data as {
          status: 'draft' | 'reviewed';
          TODO_REVIEW: boolean;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        };
        if (record.status === 'reviewed') {
          expect(record.reviewed_by).toBeTruthy();
          expect(record.reviewed_at).toBeTruthy();
          expect(record.TODO_REVIEW).toBe(false);
        } else {
          expect(record.TODO_REVIEW).toBe(true);
          expect(record.reviewed_by ?? null).toBeNull();
          expect(record.reviewed_at ?? null).toBeNull();
        }
      }
    }
  });

  it('validates all synthetic directory entries in services-synthetic.json', () => {
    const raw = readFileSync(join(root, 'services-synthetic.json'), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    expect(Array.isArray(parsed)).toBe(true);
    const services = parsed as unknown[];
    expect(services.length).toBeGreaterThanOrEqual(6);
    expect(services.length).toBeLessThanOrEqual(8);

    for (const svc of services) {
      const result = ServiceSchema.safeParse(svc);
      expect(result.success).toBe(true);
    }
  });
});
