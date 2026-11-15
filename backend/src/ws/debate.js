import { z } from 'zod';

function hasGeminiKey() {
  return Boolean(process.env.GEMINI_API_KEY);
}

async function generateAiResponseMock({ topicTitle, argument, roundNumber }) {
  const canned = [
    `I acknowledge your claim that "${topicTitle}" demands bold thinking. However, your argument misses trade-offs and operational constraints.`,
    `Your reasoning is persuasive in tone, but the evidence chain is weak—especially around second-order effects.`,
    `Let’s tighten definitions: what exactly counts as success here? Without measurable criteria, the debate becomes rhetorical.`
  ];
  return `${canned[Math.min(roundNumber - 1, canned.length - 1)]}`;
}

async function generateAiResponseGemini({ topicTitle, argument, roundNumber }) {
  // Production: call Gemini API.
  // Throws on bad responses so caller can explicitly fallback to mock.
  // Lazy import to avoid adding hard dependency surface if not used.
  const { GoogleGenerativeAI } = await import('@google/generative-ai');

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({
    model: process.env.GEMINI_MODEL || 'gemini-1.5-pro'
  });

  const prompt = `You are an AI debate opponent. Topic: "${topicTitle}". User round ${roundNumber} argument: ${argument}

Reply with a concise, high-quality rebuttal. Requirements:
- No markdown tables
- 120-200 words
- Include one concrete question back to the user
- Keep tone logical and persuasive`;

  // Non-stream response (we will chunk it for streaming UX)
  const result = await model.generateContent(prompt);
  const text = result?.response?.text?.();

  if (typeof text !== 'string') {
    throw new Error('Gemini returned non-string response');
  }

  const cleaned = text.trim();
  if (!cleaned) {
    throw new Error('Gemini returned empty response');
  }

  return cleaned;
}

export function registerWsHandlers(wss) {
  wss.on('connection', (ws) => {
    console.log('✅ WebSocket Connected');
    ws.on('message', async (raw) => {
      console.log('📩 Raw Message:', raw.toString());
      try {
        const msg = JSON.parse(raw.toString());

        const schema = z.object({
          action: z.literal('ARGUMENT'),
          topicTitle: z.string(),
          debateId: z.string(),
          roundNumber: z.number().int().min(1),
          argument: z.string().min(1)
        });

        const parsed = schema.safeParse(msg);
        if (!parsed.success) {
          ws.send(JSON.stringify({ type: 'ERROR', error: 'Invalid message', details: parsed.error.flatten() }));
          return;
        }

        const { topicTitle, argument, roundNumber } = parsed.data;
        console.log('🧾 Parsed message:', { action: parsed.data.action, debateId: parsed.data.debateId });
        console.log('📌 topicTitle:', topicTitle);
        console.log('🔁 roundNumber:', roundNumber);
        console.log('💬 argument:', argument);

        // Streaming-like behavior: chunked sends
        console.log('🤖 Generating AI response...');
        let full;
        try {
          if (hasGeminiKey()) {
            full = await generateAiResponseGemini({ topicTitle, argument, roundNumber });
          } else {
            full = await generateAiResponseMock({ topicTitle, argument, roundNumber });
          }
        } catch (geminiError) {
          console.error('❌ Gemini generation failed, falling back to mock:', geminiError);
          full = await generateAiResponseMock({ topicTitle, argument, roundNumber });
        }

        if (typeof full !== 'string') {
          console.warn('⚠️ AI response was non-string; coercing to safe fallback string', { type: typeof full });
          full = '';
        }

        full = full.trim();
        if (!full) {
          console.warn('⚠️ AI response empty after trim; using safe fallback response');
          full = await generateAiResponseMock({ topicTitle, argument, roundNumber });
          if (typeof full !== 'string' || !full.trim()) {
            full = 'I need a moment to refine that rebuttal. Please continue your argument.';
          }
        }

        console.log('✅ generated response:', full);

        const chunks = (typeof full === 'string' ? full.match(/.{1,40}/g) : null) || [full];
        for (const c of chunks) {
          console.log('📤 Sending Chunk:', c);
          ws.send(JSON.stringify({ type: 'AI_CHUNK', chunk: c }));
          await new Promise((r) => setTimeout(r, 40));
        }
        ws.send(JSON.stringify({ type: 'AI_END' }));
      } catch (e) {
        console.error('❌ WebSocket handler error:', e);
        ws.send(JSON.stringify({ type: 'ERROR', error: String(e?.message || e) }));
      }
    });
  });
}

