import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  HydrationGuard,
  HydrationGuardProvider
} from '../src/hydration-guard.js';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('hydration-guard', () => {
  it('does nothing outside development mode', () => {
    vi.stubEnv('NODE_ENV', 'production');

    render(
      <HydrationGuardProvider>
        <HydrationGuard label="Clock" serverValue="a" clientValue="b">
          <div>Clock</div>
        </HydrationGuard>
      </HydrationGuardProvider>
    );

    expect(screen.getByText('Clock')).toBeTruthy();
    expect(screen.queryByText('Hydration Guard')).toBeNull();
  });

  it('reports mismatches in development mode', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    render(
      <HydrationGuardProvider>
        <HydrationGuard label="Clock" serverValue="server-time" clientValue="client-time">
          <div>Clock</div>
        </HydrationGuard>
      </HydrationGuardProvider>
    );

    expect(screen.getByText('Hydration Guard')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getAllByText(/Clock/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/server-time/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/client-time/).length).toBeGreaterThan(0);
    });
  });
});
