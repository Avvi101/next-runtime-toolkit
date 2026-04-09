'use client';

import * as React from 'react';

import { isDevelopmentEnvironment } from './internal.js';

export type CacheSignalKind = 'hit' | 'miss' | 'revalidate' | 'refresh';

export interface CacheSignalEvent {
  id: string;
  label: string;
  kind: CacheSignalKind;
  detail?: string;
  timestamp: number;
}

export interface CacheSignalsProviderProps {
  children: React.ReactNode;
  enabled?: boolean;
  defaultVisible?: boolean;
  maxEvents?: number;
}

export interface CacheSignalMarkerProps {
  children: React.ReactNode;
  label: string;
  kind: CacheSignalKind;
  detail?: string;
  display?: React.CSSProperties['display'];
}

interface CacheSignalsContextValue {
  enabled: boolean;
  visible: boolean;
  events: CacheSignalEvent[];
  emit: (label: string, kind: CacheSignalKind, detail?: string) => void;
}

const CacheSignalsContext = React.createContext<CacheSignalsContextValue>({
  enabled: false,
  visible: false,
  events: [],
  emit: () => {}
});

export function CacheSignalsProvider({
  children,
  enabled = true,
  defaultVisible = true,
  maxEvents = 20
}: CacheSignalsProviderProps): React.ReactElement {
  const [visible, setVisible] = React.useState(defaultVisible);
  const [events, setEvents] = React.useState<CacheSignalEvent[]>([]);
  const isEnabled = enabled && isDevelopmentEnvironment();

  const emit = React.useCallback(
    (label: string, kind: CacheSignalKind, detail?: string) => {
      const event = {
        id: `${label}-${kind}-${Date.now()}`,
        label,
        kind,
        detail,
        timestamp: Date.now()
      };

      setEvents((current) => [event, ...current].slice(0, maxEvents));
    },
    [maxEvents]
  );

  return (
    <CacheSignalsContext.Provider
      value={{
        enabled: isEnabled,
        visible,
        events,
        emit
      }}
    >
      {children}
      {isEnabled ? (
        <aside
          style={{
            position: 'fixed',
            left: 16,
            bottom: 16,
            zIndex: 1000,
            width: 280,
            borderRadius: 18,
            border: '1px solid rgba(250, 204, 21, 0.35)',
            background: 'rgba(15, 23, 42, 0.92)',
            color: '#f8fafc',
            padding: '0.9rem',
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.32)'
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700 }}>Cache Signals</div>
          <div style={{ marginTop: '0.35rem', fontSize: 12, opacity: 0.8 }}>
            Manual instrumentation for cache hits, misses, and revalidation events.
          </div>
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label="Toggle cache signal overlays"
            style={{
              marginTop: '0.75rem',
              width: '100%',
              border: 0,
              borderRadius: 10,
              padding: '0.65rem 0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: visible ? '#fde68a' : '#334155',
              color: visible ? '#422006' : '#f8fafc'
            }}
          >
            {visible ? 'Hide cache overlays' : 'Show cache overlays'}
          </button>
          {events.length === 0 ? (
            <div style={{ marginTop: '0.75rem', fontSize: 12 }}>No cache events emitted yet.</div>
          ) : (
            events.slice(0, 5).map((event) => (
              <div
                key={event.id}
                style={{
                  marginTop: '0.65rem',
                  borderRadius: 12,
                  background: 'rgba(250, 204, 21, 0.14)',
                  padding: '0.6rem'
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  {event.label} · {event.kind}
                </div>
                {event.detail ? (
                  <div style={{ marginTop: '0.25rem', fontSize: 11, opacity: 0.85 }}>
                    {event.detail}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </aside>
      ) : null}
    </CacheSignalsContext.Provider>
  );
}

export function CacheSignalMarker({
  children,
  label,
  kind,
  detail,
  display = 'block'
}: CacheSignalMarkerProps): React.ReactElement {
  const { enabled, visible, emit } = React.useContext(CacheSignalsContext);

  React.useEffect(() => {
    if (enabled) {
      emit(label, kind, detail);
    }
  }, [detail, emit, enabled, kind, label]);

  const tone = getTone(kind);

  return (
    <div
      style={{
        position: 'relative',
        display
      }}
    >
      {children}
      {enabled && visible ? (
        <div
          style={{
            position: 'absolute',
            bottom: 8,
            right: 8,
            zIndex: 30,
            borderRadius: 999,
            background: tone.background,
            color: tone.text,
            padding: '0.3rem 0.5rem',
            fontSize: 11,
            fontWeight: 700
          }}
        >
          {label} · {kind}
        </div>
      ) : null}
    </div>
  );
}

export function useCacheSignal(label: string): {
  hit: (detail?: string) => void;
  miss: (detail?: string) => void;
  revalidate: (detail?: string) => void;
  refresh: (detail?: string) => void;
} {
  const { enabled, emit } = React.useContext(CacheSignalsContext);

  return {
    hit: (detail?: string) => {
      if (enabled) {
        emit(label, 'hit', detail);
      }
    },
    miss: (detail?: string) => {
      if (enabled) {
        emit(label, 'miss', detail);
      }
    },
    revalidate: (detail?: string) => {
      if (enabled) {
        emit(label, 'revalidate', detail);
      }
    },
    refresh: (detail?: string) => {
      if (enabled) {
        emit(label, 'refresh', detail);
      }
    }
  };
}

function getTone(kind: CacheSignalKind): {
  background: string;
  text: string;
} {
  switch (kind) {
    case 'hit':
      return {
        background: 'rgba(34, 197, 94, 0.95)',
        text: '#052e16'
      };
    case 'miss':
      return {
        background: 'rgba(248, 113, 113, 0.95)',
        text: '#450a0a'
      };
    case 'revalidate':
      return {
        background: 'rgba(250, 204, 21, 0.95)',
        text: '#422006'
      };
    case 'refresh':
    default:
      return {
        background: 'rgba(59, 130, 246, 0.95)',
        text: '#172554'
      };
  }
}

