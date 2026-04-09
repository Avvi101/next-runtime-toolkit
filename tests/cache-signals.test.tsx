import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  CacheSignalMarker,
  CacheSignalsProvider
} from '../src/cache-signals.js';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('cache-signals', () => {
  it('does not render tooling outside development mode', () => {
    vi.stubEnv('NODE_ENV', 'production');

    render(
      <CacheSignalsProvider>
        <CacheSignalMarker label="posts" kind="hit">
          <div>Posts</div>
        </CacheSignalMarker>
      </CacheSignalsProvider>
    );

    expect(screen.getByText('Posts')).toBeTruthy();
    expect(screen.queryByText('Cache Signals')).toBeNull();
  });

  it('reports cache events in development mode', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    render(
      <CacheSignalsProvider>
        <CacheSignalMarker label="posts" kind="revalidate" detail="after save">
          <div>Posts</div>
        </CacheSignalMarker>
      </CacheSignalsProvider>
    );

    expect(screen.getByText('Cache Signals')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getAllByText(/posts · revalidate/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/after save/i)).toBeTruthy();
    });
  });
});

