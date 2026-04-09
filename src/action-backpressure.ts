'use client';

import * as React from 'react';

export type ActionTask<TResult> = () => Promise<TResult>;
export type AsyncAction<TArgs extends unknown[] = unknown[], TResult = unknown> = (
  ...args: TArgs
) => Promise<TResult>;
export type QueueStrategy = 'enqueue' | 'replace-pending' | 'drop-while-busy';

export interface QueueSnapshot {
  isRunning: boolean;
  pendingCount: number;
  activeCount: number;
}

export interface EnqueueOptions {
  strategy?: QueueStrategy;
}

export interface QueueActionOptions extends EnqueueOptions {
  queue?: ActionQueue;
  queueKey?: string;
}

export interface UseQueuedActionOptions extends QueueActionOptions {
  onError?: (error: unknown) => void;
}

export interface UseQueuedActionResult<TArgs extends unknown[], TResult> extends QueueSnapshot {
  queue: ActionQueue;
  run: (...args: TArgs) => Promise<TResult>;
}

type QueueListener = () => void;

interface QueueJob {
  task: ActionTask<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}

export class QueueBusyError extends Error {
  constructor(message = 'Action was dropped because the queue is busy.') {
    super(message);
    this.name = 'QueueBusyError';
  }
}

export class QueueReplacedError extends Error {
  constructor(message = 'Action was replaced by a newer queued action.') {
    super(message);
    this.name = 'QueueReplacedError';
  }
}

export class ActionQueue {
  private running = false;
  private readonly pending: QueueJob[] = [];
  private readonly listeners = new Set<QueueListener>();
  private snapshot: QueueSnapshot = {
    isRunning: false,
    pendingCount: 0,
    activeCount: 0
  };

  enqueue<TResult>(task: ActionTask<TResult>, options: EnqueueOptions = {}): Promise<TResult> {
    const strategy = options.strategy ?? 'enqueue';

    if (strategy === 'drop-while-busy' && (this.running || this.pending.length > 0)) {
      return Promise.reject(new QueueBusyError());
    }

    if (strategy === 'replace-pending' && this.pending.length > 0) {
      while (this.pending.length > 0) {
        this.pending.shift()?.reject(new QueueReplacedError());
      }
    }

    return new Promise<TResult>((resolve, reject) => {
      this.pending.push({
        task: task as ActionTask<unknown>,
        resolve: resolve as (value: unknown) => void,
        reject
      });
      this.emit();
      void this.flush();
    });
  }

  subscribe(listener: QueueListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): QueueSnapshot {
    return this.snapshot;
  }

  clear(reason: unknown = new QueueReplacedError('Queued actions were cleared.')): void {
    while (this.pending.length > 0) {
      this.pending.shift()?.reject(reason);
    }
    this.emit();
  }

  private async flush(): Promise<void> {
    if (this.running) {
      return;
    }

    const job = this.pending.shift();
    if (!job) {
      return;
    }

    this.running = true;
    this.emit();

    try {
      const result = await job.task();
      job.resolve(result);
    } catch (error) {
      job.reject(error);
    } finally {
      this.running = false;
      this.emit();
      void this.flush();
    }
  }

  private emit(): void {
    this.snapshot = {
      isRunning: this.running,
      pendingCount: this.pending.length,
      activeCount: Number(this.running) + this.pending.length
    };

    for (const listener of this.listeners) {
      listener();
    }
  }
}

const queueRegistry = new Map<string, ActionQueue>();

export function createActionQueue(): ActionQueue {
  return new ActionQueue();
}

export function getActionQueue(queueKey = 'global'): ActionQueue {
  let queue = queueRegistry.get(queueKey);

  if (!queue) {
    queue = createActionQueue();
    queueRegistry.set(queueKey, queue);
  }

  return queue;
}

export function queueAction<TArgs extends unknown[], TResult>(
  action: AsyncAction<TArgs, TResult>,
  options: QueueActionOptions = {}
): (...args: TArgs) => Promise<TResult> {
  const queue = options.queue ?? getActionQueue(options.queueKey);
  return (...args: TArgs) => queue.enqueue(() => action(...args), options);
}

export const serializeAction = queueAction;

export function useQueuedAction<TArgs extends unknown[], TResult>(
  action: AsyncAction<TArgs, TResult>,
  options: UseQueuedActionOptions = {}
): UseQueuedActionResult<TArgs, TResult> {
  const actionRef = React.useRef(action);
  actionRef.current = action;

  const queueRef = React.useRef<ActionQueue | null>(null);
  const queueKeyRef = React.useRef<string | undefined>(undefined);

  if (
    queueRef.current === null ||
    (options.queue === undefined && queueKeyRef.current !== options.queueKey)
  ) {
    queueRef.current = options.queue ?? getActionQueue(options.queueKey);
    queueKeyRef.current = options.queueKey;
  }

  const queue = queueRef.current;
  const snapshot = React.useSyncExternalStore(
    (listener) => queue.subscribe(listener),
    () => queue.getSnapshot(),
    () => queue.getSnapshot()
  );

  const run = async (...args: TArgs): Promise<TResult> => {
    try {
      return await queue.enqueue(() => actionRef.current(...args), options);
    } catch (error) {
      options.onError?.(error);
      throw error;
    }
  };

  return {
    queue,
    run,
    ...snapshot
  };
}

