import { describe, expect, it } from 'vitest';
import {
  ApiErrorSchema,
  CategorySchema,
  ContentItemSchema,
  ContentStatusSchema,
  LanguageSchema,
  PASSPORT_CODE_LENGTH,
  ScriptSchema,
} from './index.js';

describe('@safe-path/shared', () => {
  it('validates the standard error shape and constants', () => {
    const parsed = ApiErrorSchema.parse({
      error: { code: 'NOT_FOUND', message: 'Resource not found' },
    });
    expect(parsed.error.code).toBe('NOT_FOUND');
    expect(PASSPORT_CODE_LENGTH).toBe(6);
  });

  it('validates language, script, category, and content status enums', () => {
    expect(LanguageSchema.parse('am')).toBe('am');
    expect(ScriptSchema.parse('geez')).toBe('geez');
    expect(CategorySchema.parse('tech_facilitated')).toBe('tech_facilitated');
    expect(ContentStatusSchema.parse('draft')).toBe('draft');
  });

  it('accepts a valid draft item with TODO_REVIEW=true and no review metadata', () => {
    const result = ContentItemSchema.safeParse({
      id: 'item-draft-01',
      type: 'rights_card',
      category: 'unknown',
      title: 'Draft Title',
      body: 'TODO_REVIEW: content to be written and reviewed',
      status: 'draft',
      TODO_REVIEW: true,
      safety_critical: false,
      source: 'TODO_REVIEW: source pending',
      locales: ['en'],
    });
    expect(result.success).toBe(true);
  });

  it('accepts a valid reviewed item with reviewed_by, reviewed_at, and TODO_REVIEW=false', () => {
    const result = ContentItemSchema.safeParse({
      id: 'item-reviewed-01',
      type: 'rights_card',
      category: 'physical',
      title: 'Reviewed Title',
      body: 'Reviewed body text',
      status: 'reviewed',
      TODO_REVIEW: false,
      safety_critical: true,
      source: 'Test Source',
      locales: ['en', 'am'],
      reviewed_by: 'Test Reviewer',
      reviewed_at: '2026-12-04T00:00:00Z',
    });
    expect(result.success).toBe(true);
  });

  it('rejects a reviewed item missing reviewed_by or reviewed_at', () => {
    const missingBy = ContentItemSchema.safeParse({
      id: 'item-bad-01',
      type: 'rights_card',
      category: 'unknown',
      title: 'Title',
      body: 'Body',
      status: 'reviewed',
      TODO_REVIEW: false,
      safety_critical: false,
      source: 'Source',
      locales: ['en'],
      reviewed_at: '2026-12-04T00:00:00Z',
    });
    expect(missingBy.success).toBe(false);

    const missingAt = ContentItemSchema.safeParse({
      id: 'item-bad-02',
      type: 'rights_card',
      category: 'unknown',
      title: 'Title',
      body: 'Body',
      status: 'reviewed',
      TODO_REVIEW: false,
      safety_critical: false,
      source: 'Source',
      locales: ['en'],
      reviewed_by: 'Test Reviewer',
    });
    expect(missingAt.success).toBe(false);
  });

  it('rejects a draft item with TODO_REVIEW=false or with review metadata', () => {
    const missingTodo = ContentItemSchema.safeParse({
      id: 'item-bad-03',
      type: 'rights_card',
      category: 'unknown',
      title: 'Title',
      body: 'Body',
      status: 'draft',
      TODO_REVIEW: false,
      safety_critical: false,
      source: 'Source',
      locales: ['en'],
    });
    expect(missingTodo.success).toBe(false);

    const hasReviewer = ContentItemSchema.safeParse({
      id: 'item-bad-04',
      type: 'rights_card',
      category: 'unknown',
      title: 'Title',
      body: 'Body',
      status: 'draft',
      TODO_REVIEW: true,
      safety_critical: false,
      source: 'Source',
      locales: ['en'],
      reviewed_by: 'Should Not Be Here',
    });
    expect(hasReviewer.success).toBe(false);
  });
});
