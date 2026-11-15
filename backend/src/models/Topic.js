import mongoose from 'mongoose';

export const TOPIC_LIMITS = {
  category: { min: 2, max: 40 },
  title: { min: 5, max: 200 },
  description: { max: 600 },
};

const TopicSchema = new mongoose.Schema(
  {
    category: { type: String, required: true, trim: true, maxlength: TOPIC_LIMITS.category.max, index: true },
    title: { type: String, required: true, trim: true, maxlength: TOPIC_LIMITS.title.max, unique: true },
    // Optional context shown to debaters and given to the AI opponent and judge.
    description: { type: String, trim: true, maxlength: TOPIC_LIMITS.description.max, default: '' },
  },
  { timestamps: true }
);

export const Topic = mongoose.model('Topic', TopicSchema);

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Case-insensitive duplicate check (the unique index is case-sensitive).
export async function findTopicByTitle(title, { excludeId } = {}) {
  const query = { title: { $regex: `^${escapeRegex(title.trim())}$`, $options: 'i' } };
  if (excludeId) query._id = { $ne: excludeId };
  return Topic.findOne(query).select('_id title').lean();
}
