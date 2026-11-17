// In-memory stand-ins for the Mongoose calls the debate flow uses, so most
// tests run without MongoDB. Documents still go through the real schemas
// (validate()), so schema rules are exercised.
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Topic } from '../src/models/Topic.js';
import { Debate } from '../src/models/Debate.js';

export const oid = () => new mongoose.Types.ObjectId().toString();
const jclone = (o) => JSON.parse(JSON.stringify(o));

export function installMemoryDb() {
  process.env.DISABLE_PROGRESS = '1'; // progress writes need a real database
  const users = new Map();
  const topics = new Map();
  const debates = new Map();

  const hydrate = (doc) => {
    const d = new Debate(doc);
    d.isNew = false;
    return d;
  };

  // authMiddleware + WS auth: User.findById(id).select(...).lean()
  User.findById = (id) => ({ select: () => ({ lean: async () => users.get(String(id)) ?? null }) });

  Topic.exists = async (q) => (topics.has(String(q._id)) ? { _id: q._id } : null);
  Topic.findById = (id) => ({ lean: async () => topics.get(String(id)) ?? null });

  Debate.create = async (data) => {
    const d = new Debate(data);
    await d.validate();
    debates.set(d._id.toString(), d.toObject());
    return d;
  };
  Debate.findById = (id) => {
    const p = (async () => (debates.has(String(id)) ? hydrate(jclone(debates.get(String(id)))) : null))();
    p.populate = () => p;
    return p;
  };
  Debate.prototype.populate = async function populate() {
    return this;
  };
  Debate.prototype.save = async function save() {
    await this.validate();
    debates.set(this._id.toString(), this.toObject());
    return this;
  };
  // Supports the conditional updates used by the engine ($push round / $set result)
  Debate.findOneAndUpdate = async (filter, update) => {
    const doc = debates.get(String(filter._id));
    if (!doc) return null;
    const statusOk = !filter.status || filter.status.$in.includes(doc.status ?? null);
    const sizeOk = !filter.rounds || doc.rounds.length === filter.rounds.$size;
    if (String(doc.userId) !== String(filter.userId) || !statusOk || doc.completedAt || !sizeOk) return null;
    const next = jclone(doc);
    if (update.$push) next.rounds.push(update.$push.rounds);
    Object.assign(next, jclone(update.$set || {}));
    const d = hydrate(next);
    await d.validate();
    debates.set(String(filter._id), d.toObject());
    return d;
  };

  return {
    users,
    topics,
    debates,
    addUser(role = 'user') {
      const id = oid();
      users.set(id, { _id: id, role });
      return id;
    },
    addTopic(fields = {}) {
      const id = oid();
      topics.set(id, { _id: id, category: 'Work', title: 'Remote work is better than office work', description: '', ...fields });
      return id;
    },
    addDebate(fields) {
      const d = new Debate({ maxRounds: 3, roundTimeLimitSec: 120, currentRoundStartedAt: new Date(), ...fields });
      debates.set(d._id.toString(), d.toObject());
      return d._id.toString();
    },
    get(id) {
      return debates.get(String(id));
    },
  };
}
