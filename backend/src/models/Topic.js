import mongoose from 'mongoose';

const TopicSchema = new mongoose.Schema(
  {
    category: { type: String, required: true, index: true },
    title: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

export const Topic = mongoose.model('Topic', TopicSchema);

