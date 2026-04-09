import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  ActionQueue,
  QueueBusyError,
  QueueReplacedError,
  useQueuedAction
} from '../src/action-backpressure.js';

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;

  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });

  return { promise, resolve };
}

describe('action-backpressure', () => {
  it('serializes actions in a queue', async () => {
    const queue = new ActionQueue();
    const firstGate = createDeferred<void>();
    const events: string[] = [];

    const firstPromise = queue.enqueue(async () => {
      events.push('first:start');
      await firstGate.promise;
      events.push('first:end');
      return 'first';
    });

    const secondPromise = queue.enqueue(async () => {
      events.push('second:start');
      events.push('second:end');
      return 'second';
    });

    firstGate.resolve();

    await expect(firstPromise).resolves.toBe('first');
    await expect(secondPromise).resolves.toBe('second');
    expect(events).toEqual(['first:start', 'first:end', 'second:start', 'second:end']);
  });

  it('supports replace-pending and drop-while-busy', async () => {
    const queue = new ActionQueue();
    const firstGate = createDeferred<void>();

    const firstPromise = queue.enqueue(async () => {
      await firstGate.promise;
      return 'first';
    });
    const replaced = queue.enqueue(async () => 'second');
    const third = queue.enqueue(async () => 'third', { strategy: 'replace-pending' });
    const dropped = queue.enqueue(async () => 'fourth', { strategy: 'drop-while-busy' });

    await expect(replaced).rejects.toBeInstanceOf(QueueReplacedError);
    await expect(dropped).rejects.toBeInstanceOf(QueueBusyError);

    firstGate.resolve();
    await expect(firstPromise).resolves.toBe('first');
    await expect(third).resolves.toBe('third');
  });

  it('exposes queue state through the hook', async () => {
    const queue = new ActionQueue();
    const gate = createDeferred<void>();

    const { result } = renderHook(() =>
      useQueuedAction(
        async (value: string) => {
          if (value === 'first') {
            await gate.promise;
          }
          return value;
        },
        { queue }
      )
    );

    act(() => {
      void result.current.run('first');
      void result.current.run('second');
    });

    await waitFor(() => {
      expect(result.current.pendingCount).toBe(1);
      expect(result.current.isRunning).toBe(true);
    });

    gate.resolve();

    await waitFor(() => {
      expect(result.current.pendingCount).toBe(0);
      expect(result.current.isRunning).toBe(false);
    });
  });
});

