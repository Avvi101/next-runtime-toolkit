'use client';

import * as React from 'react';

import { isDevelopmentEnvironment } from './internal.js';

export type StreamBoundaryStatus = 'fallback' | 'resolved';

export interface StreamTraceRecord {
  id: string;
  label: string;
  status: StreamBoundaryStatus;
  lastDurationMs: number | null;
  startedAt: number | null;
  updatedAt: number;
}

export interface StreamTraceProviderProps {
  children: React.ReactNode;
  enabled?: boolean;
  defaultVisible?: boolean;
}

export interface StreamTraceBoundaryProps {
  children: React.ReactNode;
  fallback: React.ReactNode;
  label: string;
  display?: React.CSSProperties['display'];
}

interface StreamTraceContextValue {
  enabled: boolean;
  visible: boolean;
  records: StreamTraceRecord[];
  markFallback: (id: string, label: string) => void;
  markResolved: (id: string, label: string) => void;
}

const StreamTraceContext = React.createContext<StreamTraceContextValue>({
  enabled: false,
  visible: false,
  records: [],
  markFallback: () => {},
  markResolved: () => {}
});

export function StreamTraceProvider({
  children,
  enabled = true,
  defaultVisible = true
}: StreamTraceProviderProps): React.ReactElement {
  const [visible, setVisible] = React.useState(defaultVisible);
  const [recordMap, setRecordMap] = React.useState<Record<string, StreamTraceRecord>>({});
  const isEnabled = enabled && isDevelopmentEnvironment();

  React.useEffect(() => {
    if (!isEnabled) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.shiftKey && event.key.toLowerCase() === 's') {
        setVisible((value) => !value);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isEnabled]);

  const markFallback = React.useCallback((id: string, label: string) => {
    setRecordMap((current) => ({
      ...current,
      [id]: {
        id,
        label,
        status: 'fallback',
        lastDurationMs: null,
        startedAt: Date.now(),
        updatedAt: Date.now()
      }
    }));
  }, []);

  const markResolved = React.useCallback((id: string, label: string) => {
    setRecordMap((current) => {
      const previous = current[id];
      const now = Date.now();

      return {
        ...current,
        [id]: {
          id,
          label,
          status: 'resolved',
          lastDurationMs: previous?.startedAt ? now - previous.startedAt : 0,
          startedAt: previous?.startedAt ?? null,
          updatedAt: now
        }
      };
    });
  }, []);

  const records = React.useMemo(
    () => Object.values(recordMap).sort((left, right) => right.updatedAt - left.updatedAt),
    [recordMap]
  );

  return (
    <StreamTraceContext.Provider
      value={{
        enabled: isEnabled,
        visible,
        records,
        markFallback,
        markResolved
      }}
    >
      {children}
      {isEnabled ? (
        <aside
          style={{
            position: 'fixed',
            right: 16,
            bottom: 16,
            zIndex: 1000,
            width: 260,
            borderRadius: 18,
            border: '1px solid rgba(56, 189, 248, 0.35)',
            background: 'rgba(15, 23, 42, 0.92)',
            color: '#f8fafc',
            padding: '0.9rem',
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.32)'
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700 }}>Stream Trace</div>
          <div style={{ marginTop: '0.35rem', fontSize: 12, opacity: 0.8 }}>
            Shift + S toggles suspense boundary overlays.
          </div>
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label="Toggle stream trace overlays"
            style={{
              marginTop: '0.75rem',
              width: '100%',
              border: 0,
              borderRadius: 10,
              padding: '0.65rem 0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: visible ? '#bae6fd' : '#334155',
              color: visible ? '#082f49' : '#f8fafc'
            }}
          >
            {visible ? 'Hide overlays' : 'Show overlays'}
          </button>
          {records.length === 0 ? (
            <div style={{ marginTop: '0.75rem', fontSize: 12 }}>No suspense boundaries reported.</div>
          ) : (
            records.slice(0, 4).map((record) => (
              <div
                key={record.id}
                style={{
                  marginTop: '0.65rem',
                  borderRadius: 12,
                  background:
                    record.status === 'resolved'
                      ? 'rgba(34, 197, 94, 0.14)'
                      : 'rgba(56, 189, 248, 0.14)',
                  padding: '0.6rem'
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  {record.label} · {record.status}
                </div>
                <div style={{ marginTop: '0.25rem', fontSize: 11, opacity: 0.85 }}>
                  {record.lastDurationMs === null ? 'Waiting on fallback...' : `${record.lastDurationMs}ms`}
                </div>
              </div>
            ))
          )}
        </aside>
      ) : null}
    </StreamTraceContext.Provider>
  );
}

export function StreamTraceBoundary({
  children,
  fallback,
  label,
  display = 'block'
}: StreamTraceBoundaryProps): React.ReactElement {
  const id = React.useId();
  const { enabled, visible, records, markFallback, markResolved } = React.useContext(
    StreamTraceContext
  );
  const record = records.find((item) => item.id === id);

  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <div
      style={{
        position: 'relative',
        display,
        outline: record && visible ? `2px solid ${record.status === 'resolved' ? '#22c55e' : '#38bdf8'}` : 'none',
        outlineOffset: record && visible ? 2 : 0,
        borderRadius: record && visible ? 12 : 0
      }}
    >
      <React.Suspense fallback={<FallbackMarker id={id} label={label} onFallback={markFallback}>{fallback}</FallbackMarker>}>
        <ResolvedMarker id={id} label={label} onResolved={markResolved}>
          {children}
        </ResolvedMarker>
      </React.Suspense>
      {record && visible ? (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            zIndex: 30,
            borderRadius: 12,
            background: record.status === 'resolved' ? 'rgba(34, 197, 94, 0.95)' : 'rgba(56, 189, 248, 0.95)',
            color: record.status === 'resolved' ? '#052e16' : '#082f49',
            padding: '0.35rem 0.55rem',
            fontSize: 11,
            fontWeight: 700
          }}
        >
          {label} · {record.status}
          <span style={{ display: 'block', marginTop: 4, fontWeight: 500 }}>
            {record.lastDurationMs === null ? 'fallback active' : `${record.lastDurationMs}ms`}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function FallbackMarker({
  id,
  label,
  onFallback,
  children
}: {
  id: string;
  label: string;
  onFallback: (id: string, label: string) => void;
  children: React.ReactNode;
}): React.ReactElement {
  React.useEffect(() => {
    onFallback(id, label);
  }, [id, label, onFallback]);

  return <>{children}</>;
}

function ResolvedMarker({
  id,
  label,
  onResolved,
  children
}: {
  id: string;
  label: string;
  onResolved: (id: string, label: string) => void;
  children: React.ReactNode;
}): React.ReactElement {
  React.useEffect(() => {
    onResolved(id, label);
  }, [id, label, onResolved]);

  return <>{children}</>;
}

