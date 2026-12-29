import { useState, useEffect } from 'react'
import { filterTraces } from './traceFilters'
import { filterLogEntries } from './logFilters'
type Row = Record<string, any>
import { Badge, Facts, date } from './common'
import { useMemo } from 'react'
export function Logs({
  streams,
  service,
  search,
  busy = false,
  error = '',
  minutes = 60,
}: {
  streams: any
  service: string
  search: string
  busy?: boolean
  error?: string
  minutes?: number
}) {
  const [level, set] = useState('All'),
    [hide, toggle] = useState(true)
  const parsed: Row[] = useMemo(
    () =>
      (Array.isArray(streams) ? streams : []).flatMap((stream: any) =>
        (Array.isArray(stream?.values) ? stream.values.filter((v: unknown) => Array.isArray(v) && typeof v[1] === "string") : []).map(([ts, msg]: any) => {
          let l: Row = {}
          try {
            const event = JSON.parse(msg)
            if(event && typeof event === 'object') l = event
          } catch {}
          return {
            time: l['@timestamp'] || Math.floor(Number(ts) / 1e6),
            service,
            level: l.level || 'OTHER',
            message: l.message || msg,
            trace: l.traceId || l.trace_id,
            span: l.spanId || l.span_id,
            correlation: l.correlation || l.correlationId || l.correlation_id,
            raw: msg,
          }
        }),
      ),
    [streams, service],
  )
  const rows = filterLogEntries(parsed, level, hide, search)
  return (
    <section>
      <div className="tools">
        <select aria-label="Severity" value={level} onChange={(e) => set(e.target.value)}>
          {['All', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL', 'OTHER'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label>
          <input type="checkbox" checked={hide} onChange={(e) => toggle(e.target.checked)} /> Hide probes
          and scrapes
        </label>
        {rows.length} matching lines
      </div>
      {parsed.length >= 100 && <p>Filters apply to the latest 100 lines in this window. Older matches may be outside this sample.</p>}
      {error ? (
        <p role="alert">Logs unavailable: {error}. Check the platform connection to Loki.</p>
      ) : !rows.length ? (
        <p>
          {busy
            ? 'Loading logs…'
            : Array.isArray(streams)
              ? `No matching log lines for ${service} in the last ${minutes} minutes. Try another service, range, severity or search.`
              : 'Waiting for log data.'}
        </p>
      ) : null}
      {!!rows.length && (
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                <th>Local time</th>
                <th>Severity</th>
                <th>Message · {service}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td data-label="Time">{date(r.time)}</td>
                  <td data-label="Severity">
                    <Badge value={r.level} />
                  </td>
                  <td data-label="Message">
                    <code>{String(r.message)}</code>
                    <details>
                      <summary>Raw event</summary>
                      <Facts data={{ trace: r.trace, span: r.span, correlation: r.correlation }} />
                      <pre>{r.raw}</pre>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
export function Traces({
  traces,
  search,
  busy = false,
  error = '',
}: {
  traces: any
  search: string
  busy?: boolean
  error?: string
}) {
  const [all, toggle] = useState(false)
  const rows = useMemo(() => filterTraces(traces, search, all, 100), [traces, search, all])
  return (
    <section>
      <label>
        <input type="checkbox" checked={all} onChange={(e) => toggle(e.target.checked)} /> Include
        routine traces
      </label>{' '}
      · {rows.length} traces
      {traces?.length >= 100 && <p>Showing up to 100 matches from {traces.length} candidate traces. Use the three-minute controls to browse older traffic.</p>}
      {error ? (
        <p role="alert">Traces unavailable: {error}. Check the platform connection to Jaeger.</p>
      ) : !rows.length ? (
        <p>
          {busy
            ? 'Loading traces…'
            : Array.isArray(traces)
              ? 'No traces match this service, time range and filters.'
              : 'Waiting for trace data.'}
        </p>
      ) : null}
      {rows.map((t: Row) => {
        const spans: Row[] = [...t.spans].sort((a, b) => a.startTime - b.startTime)
        if (!spans.length) return null
        const svc = (s: Row) => t.processes?.[s.processID]?.serviceName || 'Unknown'
        const start = spans[0].startTime,
          duration = Math.max(1, ...spans.map((s) => s.startTime + s.duration - start))
        const byId = new Map(spans.map((s) => [s.spanID, s]))
        const parent = (s: Row) =>
          s.references?.find((r: Row) => r.refType === 'CHILD_OF')?.spanID ?? s.references?.[0]?.spanID
        function depth(s: Row) {
          let n = 0
          while (n < 6 && byId.has(parent(s))) {
            n++
            s = byId.get(parent(s))!
          }
          return n
        }
        const failed = (s: Row) =>
          s.tags?.some(
            (k: Row) =>
              (k.key === 'error' && String(k.value) === 'true') ||
              (k.key === 'otel.status_code' && k.value === 'ERROR') ||
              (k.key?.endsWith('status_code') && +k.value >= 500),
          )
        return (
          <details className="record" key={t.traceID}>
            <summary>
              <Badge value={spans.some(failed) ? 'Error' : 'OK'} /> {date(start / 1000)} ·{' '}
              {[...new Set(spans.map(svc))].join(' → ')} · {spans[0].operationName} · {spans.length}{' '}
              spans · {(duration / 1000).toFixed(2)} ms
            </summary>
            <a
              target="_blank"
              rel="noreferrer"
              href={'http://localhost:16686/trace/' + encodeURIComponent(t.traceID)}
            >
              Jaeger ↗ {t.traceID}
            </a>
            {spans.map((s) => (
              <div className="spanrow" key={s.spanID}>
                <span style={{ paddingLeft: depth(s) * 12 }}>
                  {depth(s) > 0 && '↳ '}
                  {svc(s)} · {s.operationName}
                  <small>
                    {s.spanID} ← {parent(s) || 'root'}
                  </small>
                </span>
                <div className="track">
                  <i
                    style={{
                      left: ((s.startTime - start) * 100) / duration + '%',
                      width: (s.duration * 100) / duration + '%',
                      background: failed(s) ? '#f87171' : '#22d3ee',
                    }}
                  />
                </div>
                {(s.duration / 1000).toFixed(2)} ms
              </div>
            ))}
          </details>
        )
      })}
    </section>
  )
}
export function Causes({ rows }: { rows: Row[] }) {
  return (
    <>
      {rows.map((r) => (
        <section key={r.id}>
          <h2>
            #{r.incident} · {r.service} · {date(r.created)}
          </h2>
          {r.detail.ranked.map((v: Row, n: number) => (
            <div className="rank" key={n}>
              <b>
                {n + 1}. {v.cause}
              </b>
              <span>
                <progress
                  aria-label={v.cause}
                  max={Math.max(1, ...r.detail.ranked.map((x: Row) => x.score))}
                  value={v.score}
                />{' '}
                {v.score} evidence points
              </span>
              <span>
                Recommended • <Badge value={v.recommendation} />
              </span>
            </div>
          ))}
          <p>
            Bars compare weighted evidence with the highest score for this incident. Scores are not
            probabilities.
          </p>
          {r.detail.ranked[0]?.score === 0 && (
            <p>WAIT · No recorded signal met a cause rule. Missing measurements: {['cpu','memory','requests','errors','latency','restarts','up']
              .filter(k => r.detail.metrics?.[k] == null).join(', ') || 'none'}.
              {r.detail.metrics?.requests === 0 && ' No business traffic was observed.'}
              {' '}An anomaly alone cannot identify a failing component.
            </p>
          )}
          {r.detail.ranked[0]?.score > 0 && r.detail.supported === false &&
            <p>WAIT. The available signals do not support an intervention. {r.detail.evidence?.waitReason}</p>}
          <h3>Supporting evidence</h3>
          <Facts data={r.detail.metrics} />
          <Facts
            data={{
              dependencies: r.detail.dependencies || 'None',
              events: r.detail.events || 'None recorded',
              recentDeployment: r.detail.recentDeployment,
              ...r.detail.evidence,
            }}
          />
          <details>
            <summary>Full evidence</summary>
            <pre>{JSON.stringify(r.detail, null, 2)}</pre>
          </details>
        </section>
      ))}
    </>
  )
}
export function Trials({ rows, reset }: { rows: Row[]; reset?: (s: string) => void }) {
  const [clock, set] = useState(Date.now())
  const running = rows.some((r) => r.status === 'RUNNING' && Number.isFinite(Date.parse(r.expires)))
  useEffect(() => {
    if (!running) return
    set(Date.now())
    const timer = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running])
  return (
    <>
      {rows
        .filter((r) => r.status === 'RUNNING')
        .map((r) => {
          const left = Math.max(0, Date.parse(r.expires) - clock)
          return (
            <section key={r.id}>
              <h2>
                #{r.id} · {r.service} · {r.kind}
              </h2>
              {Number.isFinite(left) ? (
                <>
                  <progress
                    aria-label="Time remaining"
                    max={Date.parse(r.expires) - Date.parse(r.created)}
                    value={left}
                  />{' '}
                  {Math.ceil(left / 1000)}s remaining
                </>
              ) : (
                'Running · expiry unavailable'
              )}{' '}
              {reset && <button onClick={() => reset(r.service)}>Stop and reset {r.service}</button>}
            </section>
          )
        })}
    </>
  )
}
