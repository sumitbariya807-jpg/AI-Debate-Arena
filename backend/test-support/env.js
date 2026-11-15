// Import this FIRST in every test file: it must run before app modules load.
// Values are fixed so tests never depend on (or leak) a developer's .env.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.GEMINI_API_KEY = ''; // AI calls fall back unless a test injects a fake
process.env.GEMINI_TIMEOUT_MS = '100';
