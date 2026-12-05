// OWNER: Jemmy & Sosena | TASK: A2 / D3
import { z } from 'zod';
import {
  CategorySchema,
  ContentDrawerSchema,
  ContentStatusSchema,
  ContentTypeSchema,
  LanguageSchema,
} from '../enums.js';

const baseContentFields = {
  id: z.string().min(1),
  type: ContentTypeSchema,
  category: CategorySchema,
  title: z.string().min(1),
  body: z.string().min(1),
  steps: z.array(z.string().min(1)).optional(),
  status: ContentStatusSchema,
  TODO_REVIEW: z.boolean(),
  safety_critical: z.boolean(),
  source: z.string().min(1),
  locales: z.array(LanguageSchema).min(1),
  reviewed_by: z.string().min(1).nullable().optional(),
  reviewed_at: z.string().min(1).nullable().optional(),
};

type ReviewMetadataCheck = {
  status: 'draft' | 'reviewed';
  TODO_REVIEW: boolean;
  reviewed_by?: string | null | undefined;
  reviewed_at?: string | null | undefined;
};

function enforceReviewMetadata(data: ReviewMetadataCheck, ctx: z.RefinementCtx): void {
  if (data.status === 'reviewed') {
    if (!data.reviewed_by || data.reviewed_by.trim().length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['reviewed_by'],
        message: 'reviewed_by is required when status is "reviewed"',
      });
    }
    if (!data.reviewed_at || data.reviewed_at.trim().length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['reviewed_at'],
        message: 'reviewed_at is required when status is "reviewed"',
      });
    }
    if (data.TODO_REVIEW) {
      ctx.addIssue({
        code: 'custom',
        path: ['TODO_REVIEW'],
        message: 'TODO_REVIEW must be false when status is "reviewed"',
      });
    }
  } else {
    if (data.reviewed_by !== undefined && data.reviewed_by !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['reviewed_by'],
        message: 'reviewed_by must be null or omitted when status is "draft"',
      });
    }
    if (data.reviewed_at !== undefined && data.reviewed_at !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['reviewed_at'],
        message: 'reviewed_at must be null or omitted when status is "draft"',
      });
    }
    if (!data.TODO_REVIEW) {
      ctx.addIssue({
        code: 'custom',
        path: ['TODO_REVIEW'],
        message: 'TODO_REVIEW must be true when status is "draft"',
      });
    }
  }
}

export const ContentItemSchema = z.object(baseContentFields).superRefine(enforceReviewMetadata);
export type ContentItem = z.infer<typeof ContentItemSchema>;

export const HelplineSchema = z
  .object({
    ...baseContentFields,
    type: z.literal('helpline'),
    phone: z.string().min(1),
    hours: z.string().min(1),
    toll_free: z.boolean(),
    region: z.string().min(1).optional(),
    synthetic: z.boolean(),
  })
  .superRefine(enforceReviewMetadata);
export type Helpline = z.infer<typeof HelplineSchema>;

export const ScenarioSchema = z
  .object({
    ...baseContentFields,
    type: z.literal('scenario'),
    drawer: ContentDrawerSchema,
    triggers: z.array(z.string().min(1)).optional(),
  })
  .superRefine(enforceReviewMetadata);
export type Scenario = z.infer<typeof ScenarioSchema>;

export const PlanStepSchema = z
  .object({
    ...baseContentFields,
    type: z.literal('plan_step'),
    drawer: ContentDrawerSchema,
    order: z.number().int().nonnegative(),
    urgent: z.boolean(),
  })
  .superRefine(enforceReviewMetadata);
export type PlanStep = z.infer<typeof PlanStepSchema>;

export const CareItemSchema = z
  .object({
    ...baseContentFields,
    type: z.literal('care_item'),
    timeframe: z.string().min(1).optional(),
  })
  .superRefine(enforceReviewMetadata);
export type CareItem = z.infer<typeof CareItemSchema>;

export const RightsCardSchema = z
  .object({
    ...baseContentFields,
    type: z.literal('rights_card'),
    legal_basis: z.string().min(1).optional(),
  })
  .superRefine(enforceReviewMetadata);
export type RightsCard = z.infer<typeof RightsCardSchema>;

export const FrictionCardSchema = z
  .object({
    ...baseContentFields,
    type: z.literal('friction_card'),
    context: z.string().min(1).optional(),
  })
  .superRefine(enforceReviewMetadata);
export type FrictionCard = z.infer<typeof FrictionCardSchema>;

export const TechAbuseItemSchema = z
  .object({
    ...baseContentFields,
    type: z.literal('tech_abuse_item'),
    platform: z.string().min(1).optional(),
  })
  .superRefine(enforceReviewMetadata);
export type TechAbuseItem = z.infer<typeof TechAbuseItemSchema>;

export const AnyContentItemSchema = z.discriminatedUnion('type', [
  HelplineSchema,
  ScenarioSchema,
  PlanStepSchema,
  CareItemSchema,
  RightsCardSchema,
  FrictionCardSchema,
  TechAbuseItemSchema,
]);
export type AnyContentItem = z.infer<typeof AnyContentItemSchema>;
