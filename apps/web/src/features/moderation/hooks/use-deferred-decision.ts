'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Decision } from '../consts/moderation.consts';

/** Seconds a decision can be undone before it is sent (a removal deletes the template for good). */
export const UNDO_MS = 5000;

export interface DeferredDecision {
  /** The decision waiting to be sent, if any. */
  last: { storeId: string; decision: Decision } | null;
  decide(storeId: string, decision: Decision): void;
  undo(): void;
}

/**
 * Holds each decision for `UNDO_MS` before `send` (the API has no "undo"). A new decision sends the waiting one at once,
 * and leaving the page sends it too, so nothing is lost.
 */
export function useDeferredDecision(send: (storeId: string, decision: Decision) => void, delayMs = UNDO_MS): DeferredDecision {
  const [last, setLast] = useState<DeferredDecision['last']>(null);
  const waiting = useRef<{ storeId: string; decision: Decision; timer: ReturnType<typeof setTimeout> } | null>(null);
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const flush = useCallback(() => {
    const w = waiting.current;
    if (!w) return;
    clearTimeout(w.timer);
    waiting.current = null;
    setLast(null);
    sendRef.current(w.storeId, w.decision);
  }, []);

  const decide = useCallback(
    (storeId: string, decision: Decision) => {
      flush();
      setLast({ storeId, decision });
      waiting.current = { storeId, decision, timer: setTimeout(flush, delayMs) };
    },
    [flush, delayMs],
  );

  const undo = useCallback(() => {
    const w = waiting.current;
    if (!w) return;
    clearTimeout(w.timer);
    waiting.current = null;
    setLast(null);
  }, []);

  useEffect(() => flush, [flush]);
  return { last, decide, undo };
}
