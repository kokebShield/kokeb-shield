import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function loadContentArray(loader: () => unknown): unknown[] {
  try {
    const parsed = loader();
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Loads only content IDs explicitly marked `status === 'reviewed'` from packages/content.
 * Returns an empty set if none are reviewed yet or when running standalone without workspace JSONs.
 */
export function loadReviewedContentIds(): ReadonlySet<string> {
  const arrays = [
    loadContentArray(() => require('../../../../packages/content/helplines.json')),
    loadContentArray(() => require('../../../../packages/content/scenarios.json')),
    loadContentArray(() => require('../../../../packages/content/plan-steps.json')),
    loadContentArray(() => require('../../../../packages/content/care-sv.json')),
    loadContentArray(() => require('../../../../packages/content/rights-cards.json')),
    loadContentArray(() => require('../../../../packages/content/friction-cards.json')),
    loadContentArray(() => require('../../../../packages/content/tech-abuse.json')),
  ];

  const ids = new Set<string>();
  for (const items of arrays) {
    for (const item of items) {
      if (
        item &&
        typeof item === 'object' &&
        (item as { status?: unknown }).status === 'reviewed' &&
        typeof (item as { id?: unknown }).id === 'string'
      ) {
        ids.add((item as { id: string }).id);
      }
    }
  }

  return ids;
}
