type Row = Record<string, any>
export const pct = (v: any) =>
  typeof v === 'number' && isFinite(v) ? (100 * v).toFixed(2) + '%' : 'Unavailable'
const bytes = (n: number) =>
  n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GiB' : (n / 1048576).toFixed(1) + ' MiB'
const timestamp = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})
export const date = (v: any) =>
  v != null && Number.isFinite(new Date(v).getTime()) ? timestamp.format(new Date(v)) : '—'
export const units: Row = {
  cpu: '%',
  memory: '%',
  availability: '%',
  errors: '%',
  requests: 'req/s',
  jvm: 'MiB',
  heap: 'MiB',
  uptime: 'hours',
  latency: 'ms',
  p50: 'ms',
  p95: 'ms',
  p99: 'ms',
  connections: 'connections',
  restarts: 'restarts',
}
export function format(k: string, v: any): string {
  if (v == null || v === '') return '—'
  if (k.endsWith('version') && typeof v === 'string') return v
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return date(v)
  if (typeof v === 'number') {
    if (
      units[k] === '%' ||
      ['build_success', 'build_failure', 'change_failure', 'deployment_success'].includes(k)
    )
      return pct(v)
    if (units[k] === 'ms') return (v * 1000).toFixed(1) + ' ms'
    if (units[k] === 'MiB') return bytes(v)
    if (k === 'uptime')
      return (
        Math.floor(v / 86400) +
        'd ' +
        Math.floor((v / 3600) % 24) +
        'h ' +
        Math.floor((v / 60) % 60) +
        'm'
      )
    if (k === 'requests') return v.toFixed(2) + ' req/s'
    if (k.endsWith('_seconds')) return v.toFixed(2) + ' s'
    return v !== 0 && Math.abs(v) < 0.0001 ? v.toExponential(2) : String(+v.toFixed(4))
  }
  return typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)
}
export function Facts({ data }: { data: Row }) {
  return (
    <div className="facts">
      {Object.entries(data)
        .filter(([, v]) => typeof v !== 'object' || !v)
        .map(([k, v]) => (
          <span key={k}>
            <small>{k.replaceAll('_', ' ')}</small>
            {format(k, v)}
          </span>
        ))}
    </div>
  )
}
export function Badge({ value }: { value: any }) {
  const s = String(value ?? 'Unknown')
  return (
    <span
      className={
        'badge ' +
        (/^(ok|up|resolved|success|valid|info|paid|low|healthy)$/i.test(s)
          ? 'good'
          : /error|fatal|invalid|critical|failed|down|high/i.test(s)
            ? 'bad'
            : 'neutral')
      }
    >
      {s.replaceAll('_', ' ')}
    </span>
  )
}
export function Detail({ value }: { value: any }) {
  return (
    <>
      <Facts data={value} />
      <details>
        <summary>Technical details</summary>
        <pre>{JSON.stringify(value, null, 2)}</pre>
      </details>
    </>
  )
}
