'use client';

import * as React from 'react';

import type { AsyncAction } from './action-backpressure.js';
import { stableSerialize } from './internal.js';

export interface InFlightSnapshot {
  inFlightCount: number;
  keys: string[];
}

export interface IdempotentActionOptions<TArgs extends unknown[]> {
  key?: (...args: TArgs) => string;
  registry?: InFlightRegistry;
  registryKey?: string;
}

export interface UseIdempotentActionResult<TArgs extends unknown[], TResult>
  extends InFlightSnapshot {
  registry: InFlightRegistry;
  run: (...args: TArgs) => Promise<TResult>;
}

type Listener = () => void;

export class InFlightRegistry {
  private readonly entries = new Map<string, Promise<unknown>>();
  private readonly listeners = new Set<Listener>();
  private snapshot: InFlightSnapshot = {
    inFlightCount: 0,
    keys: []
  };

  run<TResult>(key: string, task: () => Promise<TResult>): Promise<TResult> {
    const existing = this.entries.get(key) as Promise<TResult> | undefined;
    if (existing) {
      return existing;
    }

    const promise = task().finally(() => {
      if (this.entries.get(key) === promise) {
        this.entries.delete(key);
        this.emit();
      }
    });

    this.entries.set(key, promise as Promise<unknown>);
    this.emit();
    return promise;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  clear(): void {
    this.entries.clear();
    this.emit();
  }

  getSnapshot(): InFlightSnapshot {
    return this.snapshot;
  }

  private emit(): void {
    this.snapshot = {
      inFlightCount: this.entries.size,
      keys: Array.from(this.entries.keys())
    };

    for (const listener of this.listeners) {
      listener();
    }
  }
}

const registryMap = new Map<string, InFlightRegistry>();

export function createInFlightRegistry(): InFlightRegistry {
  return new InFlightRegistry();
}

export function getInFlightRegistry(registryKey = 'global'): InFlightRegistry {
  let registry = registryMap.get(registryKey);

  if (!registry) {
    registry = createInFlightRegistry();
    registryMap.set(registryKey, registry);
  }

  return registry;
}

export function dedupeAction<TArgs extends unknown[], TResult>(
  action: AsyncAction<TArgs, TResult>,
  options: IdempotentActionOptions<TArgs> = {}
): (...args: TArgs) => Promise<TResult> {
  const registry = options.registry ?? getInFlightRegistry(options.registryKey);
  const keyResolver = options.key ?? ((...args: TArgs) => stableSerialize(args));

  return (...args: TArgs) => registry.run(keyResolver(...args), () => action(...args));
}

export function useIdempotentAction<TArgs extends unknown[], TResult>(
  action: AsyncAction<TArgs, TResult>,
  options: IdempotentActionOptions<TArgs> = {}
): UseIdempotentActionResult<TArgs, TResult> {
  const actionRef = React.useRef(action);
  actionRef.current = action;

  const registryRef = React.useRef<InFlightRegistry | null>(null);
  const registryKeyRef = React.useRef<string | undefined>(undefined);

  if (
    registryRef.current === null ||
    (options.registry === undefined && registryKeyRef.current !== options.registryKey)
  ) {
    registryRef.current = options.registry ?? getInFlightRegistry(options.registryKey);
    registryKeyRef.current = options.registryKey;
  }

  const registry = registryRef.current;
  const snapshot = React.useSyncExternalStore(
    (listener) => registry.subscribe(listener),
    () => registry.getSnapshot(),
    () => registry.getSnapshot()
  );

  const run = (...args: TArgs): Promise<TResult> => {
    const keyResolver = options.key ?? ((...keyArgs: TArgs) => stableSerialize(keyArgs));
    return registry.run(keyResolver(...args), () => actionRef.current(...args));
  };

  return {
    registry,
    run,
    ...snapshot
  };
}

