const mongoose = require('mongoose');

// Atomic, collision-free sequential IDs (e.g. PAT-000123) via a counters collection.
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

async function nextId(prefix, session) {
  const doc = await Counter.findByIdAndUpdate(
    prefix,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return `${prefix}-${String(doc.seq).padStart(6, '0')}`;
}

module.exports = { nextId, Counter };
