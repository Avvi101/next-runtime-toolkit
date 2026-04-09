import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  InFlightRegistry,
  dedupeAction,
  useIdempotentAction
} from '../src/action-idempotency.js';

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;

  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });

  return { promise, resolve };
}

describe('action-idempotency', () => {
  it('reuses the same promise for the same key while in flight', async () => {
    const gate = createDeferred<string>();
    const action = vi.fn(async (value: string) => gate.promise.then(() => value.toUpperCase()));
    const deduped = dedupeAction(action, { key: (value) => value });

    const first = deduped('same');
    const second = deduped('same');

    expect(first).toBe(second);
    expect(action).toHaveBeenCalledTimes(1);

    gate.resolve('done');
    await expect(first).resolves.toBe('SAME');
    await expect(second).resolves.toBe('SAME');
  });

  it('tracks in-flight operations through the hook', async () => {
    const registry = new InFlightRegistry();
    const gate = createDeferred<void>();

    const { result } = renderHook(() =>
      useIdempotentAction(
        async (id: string) => {
          await gate.promise;
          return id;
        },
        {
          registry,
          key: (id) => id
        }
      )
    );

    let firstPromise!: Promise<string>;
    let secondPromise!: Promise<string>;

    act(() => {
      firstPromise = result.current.run('post-1');
      secondPromise = result.current.run('post-1');
    });

    expect(firstPromise).toBe(secondPromise);

    await waitFor(() => {
      expect(result.current.inFlightCount).toBe(1);
      expect(result.current.keys).toEqual(['post-1']);
    });

    gate.resolve();

    await expect(firstPromise).resolves.toBe('post-1');

    await waitFor(() => {
      expect(result.current.inFlightCount).toBe(0);
    });
  });
});

