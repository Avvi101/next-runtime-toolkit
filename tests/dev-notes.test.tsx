import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  RuntimeNote,
  RuntimeNotesProvider,
  createVSCodeHref
} from '../src/dev-notes.js';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('dev-notes', () => {
  it('creates a vscode link', () => {
    expect(createVSCodeHref('/tmp/file.tsx', 2, 3)).toBe('vscode://file/tmp/file.tsx:2:3');
  });

  it('renders notes only in development mode', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const user = userEvent.setup();

    render(
      <RuntimeNotesProvider workspaceRoot="/workspace/app">
        <RuntimeNote
          title="Toolbar"
          note="Uses draft actions."
          file="app/toolbar.tsx"
          endpoint="/api/drafts"
        >
          <div>Toolbar</div>
        </RuntimeNote>
      </RuntimeNotesProvider>
    );

    await user.click(screen.getByRole('button', { name: /open runtime note for toolbar/i }));

    const link = screen.getByRole('link', { name: /open app\/app\/toolbar\.tsx/i });
    expect(link.getAttribute('href')).toBe('vscode://file/workspace/app/app/toolbar.tsx:1:1');
  });
});
