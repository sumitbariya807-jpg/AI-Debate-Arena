function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function wordCount(s = '') {
  return String(s).trim().split(/\s+/).filter(Boolean).length;
}

function sentenceCount(s = '') {
  const m = String(s).match(/[^.!?]+[.!?]+/g);
  return m ? m.length : 0;
}

function hasQuestion(s = '') {
  return /\?/.test(s);
}

function hasNumbers(s = '') {
  return /\b\d+(?:[.,]\d+)?\b/.test(s);
}

function hasCausalConnectors(s = '') {
  return /(therefore|because|so that|leads to|results in|as a result|consequently)/i.test(s);
}

function hasCounter(s = '') {
  return /(however|but|on the other hand|counter|although)/i.test(s);
}

function scoreFromText(text) {
  const wc = wordCount(text);
  const sc = sentenceCount(text);
  const q = hasQuestion(text) ? 1 : 0;
  const nums = hasNumbers(text) ? 1 : 0;
  const causal = hasCausalConnectors(text) ? 1 : 0;
  const counter = hasCounter(text) ? 1 : 0;

  // Calibrate: typical user arg ~ 40-140 words
  const lengthScore = clamp((wc - 25) / 120, 0, 1) * 10;
  const structureScore = clamp(sc / 4, 0, 1) * 10;
  const evidenceScore = (nums * 2 + causal * 2 + counter * 1) * 2.0; // 0..10-ish
  const persuasivenessScore = clamp(lengthScore * 0.35 + structureScore * 0.25 + evidenceScore * 0.4 + q * 1.5, 0, 10);

  const communication = clamp(structureScore * 0.55 + (q ? 7 : 5), 0, 10);
  const logic = clamp(lengthScore * 0.45 + evidenceScore * 0.55, 0, 10);
  const factAccuracy = clamp(evidenceScore * 0.8 + (nums ? 6 : 4), 0, 10);

  return {
    logic,
    factAccuracy,
    persuasiveness: persuasivenessScore,
    communication,
  };
}

export function judgeDebate({ rounds = [] }) {
  const combinedUser = rounds.map((r) => r.userArgument).join('\n');
  const combinedAi = rounds.map((r) => r.aiResponse).join('\n');

  const u = scoreFromText(combinedUser);
  const a = scoreFromText(combinedAi);

  const totalUserOverall = (u.logic * 0.25 + u.factAccuracy * 0.25 + u.persuasiveness * 0.25 + u.communication * 0.25);
  const totalAiOverall = (a.logic * 0.25 + a.factAccuracy * 0.25 + a.persuasiveness * 0.25 + a.communication * 0.25);

  const overall = clamp((totalUserOverall + (totalAiOverall * 0.35)) / 1.35, 0, 10);

  // Winner based on relative overall tendency
  const diff = totalUserOverall - totalAiOverall;
  let winner = 'draw';
  if (diff > 1.2) winner = 'user';
  if (diff < -1.2) winner = 'ai';

  return {
    score: {
      logic: clamp(u.logic, 0, 10),
      factAccuracy: clamp(u.factAccuracy, 0, 10),
      persuasiveness: clamp(u.persuasiveness, 0, 10),
      communication: clamp(u.communication, 0, 10),
      overall: overall,
    },
    winner,
  };
}

