import { WS_BASE_URL } from './env';

export function createDebateSocket({ token }) {
  const url = new URL('/ws/debate', WS_BASE_URL);

  const ws = new WebSocket(url.toString());
  return ws;
}

export function debateSocketMessage({ topicTitle, debateId, roundNumber, argument }) {
  return {
    action: 'ARGUMENT',
    topicTitle,
    debateId,
    roundNumber,
    argument,
  };
}

