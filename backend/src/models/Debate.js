import mongoose from 'mongoose';

const ScoreSchema = new mongoose.Schema(
  {
    logic: { type: Number, min: 0, max: 10 },
    factAccuracy: { type: Number, min: 0, max: 10 },
    persuasiveness: { type: Number, min: 0, max: 10 },
    communication: { type: Number, min: 0, max: 10 },
    overall: { type: Number, min: 0, max: 10 },
  },
  { _id: false }
);

const RoundSchema = new mongoose.Schema(
  {
    roundNumber: { type: Number, required: true },
    userArgument: { type: String, required: true },
    aiResponse: { type: String, required: true }
  },
  { _id: false }
);

const DebateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true, index: true },

    rounds: { type: [RoundSchema], default: [] },

    // Stored judge result
    score: { type: ScoreSchema, default: null },
    winner: { type: String, enum: ['user', 'ai', 'draw'], default: null },

    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Debate = mongoose.model('Debate', DebateSchema);

