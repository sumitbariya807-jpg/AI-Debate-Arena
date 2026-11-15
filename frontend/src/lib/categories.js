// Suggested categories, shown first and always available in pickers.
// Topics may also use custom categories; those are listed after these.
export const CATEGORIES = ['Technology', 'Education', 'Business', 'Social Issues', 'Environment'];

// Limits mirror backend/src/models/Topic.js (TOPIC_LIMITS)
export const TOPIC_LIMITS = {
  category: { min: 2, max: 40 },
  title: { min: 5, max: 200 },
  description: { max: 600 },
};

const norm = (s) => String(s || '').trim().toLowerCase();

/**
 * Groups topics by category: the suggested categories first (matched
 * case-insensitively), then any custom categories alphabetically.
 * Returns [[category, topics[]], ...]; suggested categories are always present.
 */
export function groupTopicsByCategory(topics) {
  const canonical = new Map(CATEGORIES.map((c) => [norm(c), c]));
  const groups = new Map(CATEGORIES.map((c) => [c, []]));
  for (const t of topics || []) {
    const raw = String(t?.category || '').trim();
    const key = canonical.get(norm(raw)) || raw || 'Uncategorized';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const custom = [...groups.keys()].filter((k) => !CATEGORIES.includes(k)).sort((a, b) => a.localeCompare(b));
  return [...CATEGORIES, ...custom].map((k) => [k, groups.get(k).sort((a, b) => String(a.title).localeCompare(String(b.title)))]);
}
