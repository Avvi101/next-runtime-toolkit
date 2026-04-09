'use client';

import * as React from 'react';

import { displayValue, isDevelopmentEnvironment, stableSerialize } from './internal.js';

export interface HydrationMismatchRecord {
  id: string;
  label: string;
  server: string;
  client: string;
  detectedAt: number;
}

export interface HydrationGuardProviderProps {
  children: React.ReactNode;
  enabled?: boolean;
  defaultVisible?: boolean;
  maxRecords?: number;
}

export interface HydrationGuardProps<T> {
  children: React.ReactNode;
  label: string;
  serverValue: T;
  clientValue: T;
  compare?: (serverValue: T, clientValue: T) => boolean;
  display?: React.CSSProperties['display'];
}

interface HydrationGuardContextValue {
  enabled: boolean;
  visible: boolean;
  records: HydrationMismatchRecord[];
  report: (record: HydrationMismatchRecord) => void;
}

const HydrationGuardContext = React.createContext<HydrationGuardContextValue>({
  enabled: false,
  visible: false,
  records: [],
  report: () => {}
});

export function HydrationGuardProvider({
  children,
  enabled = true,
  defaultVisible = true,
  maxRecords = 10
}: HydrationGuardProviderProps): React.ReactElement {
  const [visible, setVisible] = React.useState(defaultVisible);
  const [records, setRecords] = React.useState<HydrationMismatchRecord[]>([]);
  const isEnabled = enabled && isDevelopmentEnvironment();

  const report = React.useCallback(
    (record: HydrationMismatchRecord) => {
      setRecords((current) => {
        const next = [record, ...current.filter((item) => item.id !== record.id)];
        return next.slice(0, maxRecords);
      });
    },
    [maxRecords]
  );

  return (
    <HydrationGuardContext.Provider
      value={{
        enabled: isEnabled,
        visible,
        records,
        report
      }}
    >
      {children}
      {isEnabled ? (
        <aside
          style={{
            position: 'fixed',
            top: 16,
            right: 16,
            zIndex: 1000,
            width: 280,
            borderRadius: 18,
            border: '1px solid rgba(244, 63, 94, 0.35)',
            background: 'rgba(15, 23, 42, 0.92)',
            color: '#f8fafc',
            padding: '0.9rem',
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.32)'
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700 }}>Hydration Guard</div>
          <div style={{ marginTop: '0.35rem', fontSize: 12, opacity: 0.8 }}>
            Surface likely mismatch sources during development.
          </div>
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label="Toggle hydration mismatch overlays"
            style={{
              marginTop: '0.75rem',
              width: '100%',
              border: 0,
              borderRadius: 10,
              padding: '0.65rem 0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: visible ? '#fecdd3' : '#334155',
              color: visible ? '#4c0519' : '#f8fafc'
            }}
          >
            {visible ? 'Hide mismatch overlays' : 'Show mismatch overlays'}
          </button>
          <div style={{ marginTop: '0.75rem', fontSize: 12 }}>
            {records.length === 0 ? 'No mismatches reported yet.' : `${records.length} mismatch source(s)`}
          </div>
          {records.slice(0, 3).map((record) => (
            <div
              key={record.id}
              style={{
                marginTop: '0.6rem',
                borderRadius: 12,
                background: 'rgba(244, 63, 94, 0.14)',
                padding: '0.6rem'
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700 }}>{record.label}</div>
              <div style={{ marginTop: '0.25rem', fontSize: 11, opacity: 0.9 }}>
                server: <code>{record.server}</code>
              </div>
              <div style={{ marginTop: '0.2rem', fontSize: 11, opacity: 0.9 }}>
                client: <code>{record.client}</code>
              </div>
            </div>
          ))}
        </aside>
      ) : null}
    </HydrationGuardContext.Provider>
  );
}

export function HydrationGuard<T>({
  children,
  label,
  serverValue,
  clientValue,
  compare,
  display = 'block'
}: HydrationGuardProps<T>): React.ReactElement {
  const id = React.useId();
  const { enabled, visible, report } = React.useContext(HydrationGuardContext);
  const [record, setRecord] = React.useState<HydrationMismatchRecord | null>(null);

  React.useEffect(() => {
    if (!enabled) {
      setRecord(null);
      return;
    }

    const matches = compare
      ? compare(serverValue, clientValue)
      : stableSerialize(serverValue) === stableSerialize(clientValue);

    if (matches) {
      setRecord(null);
      return;
    }

    const nextRecord = {
      id,
      label,
      server: displayValue(serverValue),
      client: displayValue(clientValue),
      detectedAt: Date.now()
    };

    setRecord(nextRecord);
    report(nextRecord);
  }, [clientValue, compare, enabled, id, label, report, serverValue]);

  return (
    <div
      style={{
        position: 'relative',
        display,
        outline: record && visible ? '2px solid #f43f5e' : 'none',
        outlineOffset: record && visible ? 2 : 0,
        borderRadius: record && visible ? 12 : 0
      }}
    >
      {children}
      {record && visible ? (
        <div
          style={{
            position: 'absolute',
            top: 8,
            left: 8,
            zIndex: 30,
            maxWidth: 280,
            borderRadius: 12,
            background: 'rgba(244, 63, 94, 0.95)',
            color: '#4c0519',
            padding: '0.45rem 0.6rem',
            fontSize: 11,
            fontWeight: 700,
            boxShadow: '0 10px 24px rgba(15, 23, 42, 0.22)'
          }}
        >
          {label}
          <span style={{ display: 'block', marginTop: 4, fontWeight: 500 }}>
            {record.server} {'->'} {record.client}
          </span>
        </div>
      ) : null}
    </div>
  );
}
