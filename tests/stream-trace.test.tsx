import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  StreamTraceBoundary,
  StreamTraceProvider
} from '../src/stream-trace.js';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('stream-trace', () => {
  it('renders only children outside development mode', () => {
    vi.stubEnv('NODE_ENV', 'production');

    render(
      <StreamTraceProvider>
        <StreamTraceBoundary label="Feed" fallback={<div>Loading</div>}>
          <div>Feed</div>
        </StreamTraceBoundary>
      </StreamTraceProvider>
    );

    expect(screen.getByText('Feed')).toBeTruthy();
    expect(screen.queryByText('Stream Trace')).toBeNull();
  });

  it('tracks a boundary in development mode', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    render(
      <StreamTraceProvider>
        <StreamTraceBoundary label="Feed" fallback={<div>Loading</div>}>
          <div>Feed</div>
        </StreamTraceBoundary>
      </StreamTraceProvider>
    );

    expect(screen.getByText('Stream Trace')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getAllByText(/Feed · resolved/).length).toBeGreaterThan(0);
    });
  });
});

