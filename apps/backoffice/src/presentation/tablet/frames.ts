import type { AgentEvent, DisplayServerMessage } from '@ayko/contracts';

/**
 * The /chat stream carries agent events; the tablet reducer reads /ws/display frames. Same mapping
 * as `toFrame` in apps/core/src/presentation/ws/displaySocket.ts.
 */
export function toFrame(event: AgentEvent): DisplayServerMessage | null {
  const envelope = { requestId: event.requestId, room: null, ts: new Date().toISOString() };
  switch (event.type) {
    case 'state.changed':
      return { ...envelope, type: event.type, payload: { state: event.state } };
    case 'activity.step': {
      const { type, requestId: _requestId, ...payload } = event;
      return { ...envelope, type, payload };
    }
    case 'answer.delta':
      return {
        ...envelope,
        type: event.type,
        payload: { requestId: event.requestId, text: event.text },
      };
    case 'answer.blocks':
      return {
        ...envelope,
        type: event.type,
        payload: { requestId: event.requestId, blocks: event.blocks },
      };
    case 'answer.done':
      return {
        ...envelope,
        type: event.type,
        payload: { requestId: event.requestId, stats: event.stats },
      };
    case 'confirm.request': {
      const { type, requestId: _requestId, ...payload } = event;
      return { ...envelope, type, payload };
    }
    case 'request.failed':
      return {
        ...envelope,
        type: 'system.notice',
        payload: { level: event.code === 'cancelled' ? 'info' : 'error', message: event.message },
      };
    default:
      return null;
  }
}

/** A stream that broke before its end, in the shape the reducer already handles. */
export const failureFrame = (requestId: string, message: string): DisplayServerMessage => ({
  type: 'system.notice',
  requestId,
  room: null,
  ts: new Date().toISOString(),
  payload: { level: 'error', message },
});
