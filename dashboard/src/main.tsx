import { outcome } from './outcome'
import React, { useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  LayoutDashboard,
  Boxes,
  Server,
  ChartSpline,
  ScrollText,
  Waypoints,
  BrainCircuit,
  Siren,
  ScanSearch,
  ShieldCheck,
  GitBranch,
  FlaskConical,
  FileDown,
  Settings,
  Menu,
  RefreshCw,
  LogOut,
  Search,
} from 'lucide-react'
import { Badge, Detail, format, Facts } from './common'
import { lazy, Suspense, useRef } from 'react'
const charts = () => import('./views')
const telemetry = () => import('./telemetry')
const Summary = lazy(() => charts().then((m) => ({ default: m.Summary })))
const Metric = lazy(() => charts().then((m) => ({ default: m.Metric })))
const Report = lazy(() => charts().then((m) => ({ default: m.Report })))
const Trend = lazy(() => charts().then((m) => ({ default: m.Trend })))
const EvaluationPanel = lazy(() => charts().then((m) => ({ default: m.EvaluationPanel })))
const ModelSignalSummary = lazy(() => charts().then((m) => ({ default: m.ModelSignalSummary })))
const Logs = lazy(() => telemetry().then((m) => ({ default: m.Logs })))
const Traces = lazy(() => telemetry().then((m) => ({ default: m.Traces })))
const Causes = lazy(() => telemetry().then((m) => ({ default: m.Causes })))
const Trials = lazy(() => telemetry().then((m) => ({ default: m.Trials })))
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import './style.css'

const pages = [
  'Overview',
  'Service Health',
  'Infrastructure',
  'Metrics Explorer',
  'Log Explorer',
  'Distributed Tracing',
  'AI Predictions',
  'Incidents',
  'Root Cause Analysis',
  'Recovery',
  'CI/CD Analytics',
  'Failure Simulation',
  'Reports',
  'Settings',
]
const icons = [
  LayoutDashboard,
  Boxes,
  Server,
  ChartSpline,
  ScrollText,
  Waypoints,
  BrainCircuit,
  Siren,
  ScanSearch,
  ShieldCheck,
  GitBranch,
  FlaskConical,
  FileDown,
  Settings,
]
const services = ['product-service', 'order-service', 'payment-service', 'user-service', 'api-gateway']
const metrics = [
  'cpu',
  'memory',
  'latency',
  'errors',
  'requests',
  'jvm',
  'heap',
  'availability',
  'p50',
  'p95',
  'p99',
  'uptime',
  'connections',
  'restarts',
]
const tables = [
  'incidents alerts notifications github anomaly_detections',
  'overview',
  'infra',
  '',
  '',
  '',
  'model failure_predictions anomaly_detections',
  'incidents alerts audit_logs',
  'root_cause_analyses',
  'recovery_policies incidents recovery_actions verification_results',
  'github pipeline_runs deployments',
  'experiment_results',
  'incidents recovery_actions experiment_results verification_results model',
  'recovery_policies users github',
]
type Row = Record<string, any>
const label = (s: string) =>
  (
    ({
      cpu: 'CPU',
      requests: 'Requests/s',
      memory: 'Memory',
      heap: 'Heap',
      p50: 'P50',
      p95: 'P95',
      p99: 'P99',
      heuristic_risk_score: 'Heuristic risk',
      jvm: 'JVM used',
      connections: 'DB active',
      errors: 'Error rate',
      latency: 'Mean latency',
    }) as Row
  )[s] || s.replaceAll('_', ' ')
const show = (v: any): string =>
  v == null
    ? 'Unavailable'
    : typeof v === 'number'
      ? String(v)
      : typeof v === 'object'
        ? JSON.stringify(v, null, 2)
        : String(v)
function download(rows: Row[], name: string) {
  const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))))
  const quote = (x: any) =>
    '"' +
    show(x)
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"'
  const data = [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((r) => r.map(quote).join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' }))
  a.download = name + '.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}
class DashboardView extends React.Component<{ children: React.ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <section role="alert">
          <p>This view could not be displayed. Choose another view or reload and sign in again.</p>
          <button type="button" onClick={() => window.location.reload()}>Reload dashboard</button>
        </section>
      )
    }
    return <Suspense fallback={<p role="status">Loading view…</p>}>{this.props.children}</Suspense>
  }
}

function App() {
  const [session, setSession] = useState<Row>({}),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [collapsed, toggle] = useState(innerWidth <= 830),
    [service, target] = useState(services[0]),
    [metric, measure] = useState('cpu')
  const [from, setFrom] = useState(''),
    [to, setTo] = useState('')
  const [days, keep] = useState(30)
  const [windowEnd, setWindowEnd] = useState(0)
  const [minutes, range] = useState('60'),
    [auto, refresh] = useState(true),
    [tick, reload] = useState(0),
    [search, filter] = useState('')
  const [snapshot, update] = useState<Row>({}),
    [toast, notify] = useState(''),
    [page, offset] = useState(0)
  useEffect(() => {
    const small = matchMedia('(max-width:830px)')
    const sync = () => toggle(small.matches)
    sync()
    small.addEventListener('change', sync)
    return () => small.removeEventListener('change', sync)
  }, [])
  const path = useLocation().pathname
  const i = Math.max(
    0,
    pages.findIndex((p) => '/' + p.toLowerCase().replaceAll(' ', '-') === path),
  )
  const [route, setRoute] = useState(-1)
  const [fault, chooseFault] = useState('CPU')
  const [approving, setApproving] = useState(false)
  const [actionError, fail] = useState('')
  const closeMenu = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (session.token && innerWidth <= 830 && !collapsed) closeMenu.current?.focus()
  }, [collapsed, session])
  const timerId = useRef<number>()
  const cache = useRef(new Map<string, { time: number; value: unknown }>())
  const activeRead = useRef<AbortController>()
  const loginRequest = useRef<AbortController>()
  const sessionRequests = useRef<AbortController>()
  const viewVersion = useRef(0)
  const data: Row = snapshot.view === i ? snapshot : {}
  const admin = session.role === 'Administrator',
    operator = admin || session.role === 'DevOps Engineer'
  function endSession() {
    activeRead.current?.abort()
    loginRequest.current?.abort()
    sessionRequests.current?.abort()
    sessionRequests.current = undefined
    cache.current.clear()
    clearTimeout(timerId.current)
    update({})
    setBusy(false)
    setError('')
    fail('')
    notify('')
    setSession({})
  }
  async function api(path: string, body: any, signal: AbortSignal) {
    const res = await fetch(path, {
      signal,
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(session.token ? { Authorization: 'Bearer ' + session.token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    signal.throwIfAborted()
    if (res.status === 401 && session.token) {
      endSession()
      setError('Session expired. Sign in again.')
    }
    if (!res.ok)
      throw Error(
        res.status === 403
          ? 'This role cannot perform the requested action'
          : res.status === 409
            ? 'Conflict: check the active trial, policy or account protection'
            : res.status === 400
              ? 'Check target, duration and permitted values'
              : res.status === 401
                ? 'Sign in again or check your credentials'
                : path.split('?')[0] + ' • HTTP ' + res.status,
      )
    const raw = await res.text()
    signal.throwIfAborted()
    return raw ? JSON.parse(raw) : null
  }
  async function action(url: string, body: Row = {}) {
    if (
      !window.confirm(
        url === 'policy'
          ? 'Save ' +
              body.service +
              ' / ' +
              body.mode +
              ' / ' +
              body.action +
              ' / ' +
              (body.stopped ? 'stopped' : 'enabled') +
              '?'
          : 'Confirm ' + url + ' for the demo environment?',
      )
    )
      return
    sessionRequests.current ??= new AbortController()
    const { signal } = sessionRequests.current
    const version = viewVersion.current
    try {
      fail('')
      await api('/ops/' + url, body, signal)
      if (signal.aborted) return
      refreshNow()
      if (version !== viewVersion.current) return
      notify(url === 'policy' ? 'Policy saved for ' + body.service : 'Request accepted')
      clearTimeout(timerId.current)
      timerId.current = window.setTimeout(() => notify(''), 3500)
    } catch (e) {
      if (!signal.aborted && version === viewVersion.current) fail(String(e))
    }
  }
  function refreshNow() {
    activeRead.current?.abort()
    cache.current.clear()
    reload((t) => t + 1)
  }
  useEffect(() => () => {
    clearTimeout(timerId.current)
    loginRequest.current?.abort()
    sessionRequests.current?.abort()
    sessionRequests.current = undefined
  }, [])
  // Reset view controls before paint, after React commits the new location.
  useLayoutEffect(() => {
    setWindowEnd(0)
    viewVersion.current++
    notify('')
    setRoute(i)
    chooseFault('CPU')
    target((current) => [6, 12].includes(i) ? 'all' : current === 'all' ? services[0] : current)
    update({})
    filter('')
    offset(0)
    setFrom('')
    setTo('')
    fail('')
    setError('')
  }, [i])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && innerWidth <= 830 && !collapsed) {
        toggle(true)
        menu.current?.focus()
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [collapsed])
  useEffect(() => {
    // Some browsers return a Promise here. React reserves effect returns for cleanup.
    void window.scrollTo(0, 0)
  }, [i])
  useEffect(() => {
    if (!session.token || !auto) return
    const poll = () => {
      if (!document.hidden && !busy) refreshNow()
    }
    const timer = setInterval(poll, 20000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [session, auto, busy])
  useLayoutEffect(() => {
    // Wait for the new route's service and pagination defaults before fetching.
    if (!session.token || route !== i) return
    const controller = new AbortController()
    activeRead.current = controller
    async function get(path: string) {
      // Eligibility and policy reads must be fresh and cannot prime other views.
      if (i === 9) return api(path, undefined, controller.signal)
      const hit = cache.current.get(path)
      if (hit && Date.now() - hit.time < 20000) return hit.value
      const value = await api(path, undefined, controller.signal)
      controller.signal.throwIfAborted()
      cache.current.set(path, { time: Date.now(), value })
      if (cache.current.size > 32) cache.current.delete(cache.current.keys().next().value!)
      return value
    }
    async function load() {
      setBusy(true)
      const names = new Set([
        ...([0, 1, 2, 9].includes(i) ? ['overview'] : []),
        ...tables[i].split(' ').filter((n) => n && (n !== 'users' || admin)),
      ])
      if ([0, 3, 4, 5].includes(i)) names.add('explore')
      const result: Row = { view: i },
        errors: string[] = []
      await Promise.all(
        [...names].map(async (name) => {
          const route =
            name === 'explore'
              ? 'explore?service=' +
                service +
                '&metric=' +
                (i === 4 ? 'logs' : i === 5 ? 'traces' : metric) +
                '&minutes=' +
                minutes +
                (windowEnd && (i === 4 || i === 5) ? '&startMs=' + (windowEnd - Math.min(+minutes, 3) * 60000) + '&endMs=' + windowEnd : '')
              : ['overview', 'model', 'github', 'infra', 'users'].includes(name)
                ? name
                : 'history/' +
                  name +
                  '?page=' +
                  (name === 'recovery_policies' ? 0 : page) +
                  ([6, 12].includes(i) && service !== 'all'
                    ? '&service=' + encodeURIComponent(service)
                    : '') +
                  (name === 'failure_predictions' ? '&days=' + days : '')
          try {
            result[name] = await get('/ops/' + route)
          } catch (e) {
            if (name === 'explore' && i === 4) result.logError = String(e)
            else if (name === 'explore' && i === 5) result.traceError = String(e)
            else if (name === 'infra' && String(e).includes('HTTP 500'))
              result.infra = {
                mode: 'Infrastructure',
                status: 'Inventory unavailable',
                message:
                  'The running backend returned HTTP 500 for /ops/infra. Showing service telemetry from /ops/overview. Update the platform image to enable runtime detection.',
              }
            else errors.push(String(e))
          }
        }),
      )
      if (!controller.signal.aborted) {
        update(result)
        setBusy(false)
        setError(errors.join(' · '))
      }
    }
    load()
    return () => {
      controller.abort()
      activeRead.current = undefined
    }
  }, [session, i, route, service, metric, minutes, tick, page, days, windowEnd])
  if (!session.token)
    return (
      <main className="login">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            loginRequest.current?.abort()
            const request = new AbortController()
            loginRequest.current = request
            try {
              const credentials = Object.fromEntries(new FormData(e.currentTarget))
              const next = await api('/users/login', credentials, request.signal)
              if (request.signal.aborted) return
              setSession(next)
              setError('')
            } catch (e) {
              if (!request.signal.aborted) setError(String(e))
            }
          }}
        >
          <Activity size={38} />
          <h1>Signal</h1>
          <p>DevOps observability</p>
          <label>
            Username
            <input required name="name" autoComplete="username" />
          </label>
          <label>
            Password
            <input
              required
              type="password"
              name="password"
              minLength={10}
              autoComplete="current-password"
            />
          </label>
          <button className="primary">Sign in</button>
          <div role="alert">{error}</div>
        </form>
      </main>
    )
  const samples = { ...data.infra?.samples, ...data.overview?.samples },
    all = Object.values(samples)
  const matches = (r: any) =>
    (!search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())) &&
    (!from || Date.parse(r.created) >= Date.parse(from)) &&
    (!to || Date.parse(r.created) < Date.parse(to) + 86400000)
  const policy = data.recovery_policies?.find((r: Row) => r.service === service)
  const history = (name: string): Row[] =>
    (data[name] || []).filter(
      (r: Row) => matches(r) && (![6, 12].includes(i) || service === 'all' || r.service === service),
    )
  function serviceHealth() {
    if (data.view !== i) return <p role="status">Loading service health...</p>
    if (error && !data.overview) return null
    const inventory = data.overview?.services
    if (!Array.isArray(inventory)) return <p role="alert">Service inventory unavailable.</p>
    const registered = inventory.filter((row) => typeof row?.name === 'string' && row.name.trim())
    if (!inventory.length) return <p>No services registered.</p>

    function readings(name: string, keys: string[]) {
      return Object.fromEntries(keys.map((key) => {
        const value = samples[name]?.[key]
        return [key, Number.isFinite(value) ? value : null]
      }))
    }
    return (
      <>
        <p>— means no measurement. Request and latency metrics use the last minute of non-actuator traffic.</p>
        {registered.some(({name}) => samples[name]?.requests === 0) && (
          <p>Idle (0 req/s) · {registered.filter(({name}) => samples[name]?.requests === 0).map(r => r.name).join(', ')}</p>
        )}
        {registered.length !== inventory.length && (
          <p role="alert">Some service records are missing a name.</p>
        )}
        {grid(
          'Service health',
          registered.map(({ name }) => {
            const up = samples[name]?.up
            return {
              name,
              status: up === 1 ? 'Up' : up === 0 ? 'Down' : 'Unknown',
              ...readings(name, ['requests', 'errors', 'latency', 'p50', 'p95', 'p99']),
            }
          }),
        )}
        {grid(
          'Runtime resources',
          registered.map(({ name }) => ({
            name,
            ...readings(name, ['cpu', 'memory', 'heap', 'jvm', 'uptime', 'connections', 'restarts']),
          })),
        )}
        {grid('Dependencies', registered)}
      </>
    )
  }

  function approvalReason(row: Row) {
    const policy = data.recovery_policies?.find((p: Row) => p.service === row.service)
    if (!operator) return 'Operator role required'
    if (approving) return 'Approval in progress'
    if (busy || !policy) return 'Awaiting current policy'
    if (policy.stopped !== false) return 'Service stop active'
    if (policy.mode !== 'MANUAL') return 'Manual approval disabled by policy'
    const safeguards = data.overview?.safeguards
    if (!safeguards || error || data.view !== i) return 'Current safeguards unavailable'
    if (safeguards.emergencyStop !== false) return 'Emergency stop active'
    if (safeguards.enabled !== true || safeguards.cluster !== true) return 'Requires enabled Kubernetes recovery'
    if (!(Date.now() - Date.parse(row.created) <= 600000)) return 'Fresh assessment required'
    return row.approval_blocked === '' ? '' : row.approval_blocked || 'Eligibility unavailable'
  }

  function grid(name: string, input: any) {
    if (name === 'experiment_results' && Array.isArray(input))
      input = input.map((row) => outcome(row, data.verification_results, data.recovery_actions))
    if (name === 'incidents' && Array.isArray(input))
      input = input.map((r) => {
        const seconds =
          ((r.resolved ? Date.parse(r.resolved) : Date.now()) - Date.parse(r.created)) / 1000
        return {
          service: r.service,
          created: r.created,
          severity: r.severity,
          state: r.state,
          id: r.id,
          duration: Number.isFinite(seconds)
            ? [seconds >= 86400 && Math.floor(seconds / 86400) + 'd',
               seconds >= 3600 && Math.floor(seconds / 3600) % 24 + 'h',
               Math.floor(seconds / 60) % 60 + 'm', Math.floor(seconds % 60) + 's'].filter(Boolean).join(' ')
            : null,
          resolved: r.resolved,
          ...(r.state === 'RECOVERY_PENDING' ? {approval_blocked: r.approval_blocked ?? 'Eligibility unavailable'} : {}),
        }
      })
    if (['pipeline_runs', 'deployments'].includes(name) && Array.isArray(input))
      input = input.map((r) => ({
        ...r,
        name: r.detail?.name || r.detail?.environment,
        result: r.detail?.result,
        started: r.detail?.created_at,
      }))

    const rows: Row[] = (Array.isArray(input) ? input : input ? [input] : []).filter(matches)
    const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))))
    const priority = [
      'service',
      'name',
      'created',
      'severity',
      'state',
      'status',
      'risk_level',
      'heuristic_risk_score',
      'anomaly_score',
      'mode',
      'action',
      'stopped',
      'result',
    ]
    const sorted = [
      ...priority.filter((k) => keys.includes(k)),
      ...keys.filter((k) => !priority.includes(k)),
    ]
    const visible = sorted
      .filter((k) => k !== 'detail')
      .slice(0, ['Service health', 'Runtime resources'].includes(name) ? 8 : 7)
    const more = keys.filter((k) => !visible.includes(k))
    const approval = operator && i === 9 && rows.some((r) => r.state === 'RECOVERY_PENDING')
    return (
      <section key={name}>
        <div className="flex justify-between items-center">
          <h2>{label(name)}</h2>
          {rows.length > 0 && <button onClick={() => download(rows, name)}>CSV ↓</button>}
        </div>
        {!rows.length ? (
          <p>{busy ? 'Loading…' : 'No matching records'}</p>
        ) : (
          <div className="overflow-auto tablebox">
            <table>
              <thead>
                <tr>
                  {visible.map((k) => (
                    <th scope="col" key={k}>
                      {label(k)}
                    </th>
                  ))}
                  {!!more.length && <th>Details</th>}
                  {approval && <th>Approval</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, n) => (
                  <tr key={r.id ?? n}>
                    {visible.map((k) => (
                      <td data-label={label(k)} key={k}>
                        {typeof r[k] === 'object' && r[k] ? (
                          <details>
                            <summary>View</summary>
                            <Detail value={r[k]} />
                          </details>
                        ) : ['status', 'state', 'severity', 'result', 'risk_level', 'mode'].includes(
                            k,
                          ) ? (
                          <Badge value={r[k]} />
                        ) : k === 'heuristic_risk_score' && Number.isFinite(r[k]) ? (
                          <>
                            <progress max="1" aria-label="Heuristic risk" value={r[k]} />{' '}
                            {format(k, r[k])}
                          </>
                        ) : k === 'resolved' && !r[k] ? (
                          'Open'
                        ) : (
                          format(k, r[k])
                        )}
                      </td>
                    ))}
                    {!!more.length && (
                      <td data-label="Details">
                        <details>
                          <summary>Inspect</summary>
                          <Detail value={Object.fromEntries(more.map((k) => [k, r[k]]))} />
                        </details>
                      </td>
                    )}
                    {approval && (
                      <td data-label="Approval">
                        {r.state === 'RECOVERY_PENDING' && (
                          <>
                            <button disabled={!!approvalReason(r)} onClick={async () => {
                              setApproving(true)
                              try { await action('approve?id=' + r.id) } finally { setApproving(false) }
                            }}>Approve</button>
                            <small>{approvalReason(r)}</small>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    )
  }
  return (
    <div className={collapsed ? 'compact' : ''}>
      {!collapsed && (
        <button
          tabIndex={-1}
          aria-label="Dismiss navigation"
          className="scrim"
          onClick={() => toggle(true)}
        />
      )}
      <aside id="sidebar" aria-label="Signal navigation">
        <strong>
          <Activity /> {!collapsed && 'Signal'}
        </strong>
        {!collapsed && (
          <button className="mobileClose" ref={closeMenu} onClick={() => toggle(true)}>
            Close menu
          </button>
        )}
        {pages.map((p, n) => {
          const Icon = icons[n]
          return (
            <NavLink
              aria-label={p}
              title={p}
              className={i === n ? 'chosen' : ''}
              key={p}
              to={'/' + p.toLowerCase().replaceAll(' ', '-')}
              onClick={() => {
                if (innerWidth <= 830) toggle(true)
              }}
            >
              <Icon size={18} />
              {!collapsed && p}
            </NavLink>
          )
        })}
      </aside>
      <main>
        <header>
          <button
            ref={menu}
            aria-expanded={!collapsed}
            aria-controls="sidebar"
            aria-label="Toggle navigation"
            onClick={() => toggle(!collapsed)}
          >
            <Menu />
          </button>
          <span className="grow">{session.role}</span>
          {[0, 1, 2, 9].includes(i) && (
            <span className={all.length ? 'ok' : ''}>
              ● {all.length ? all.length + ' reporting' : 'No samples'}
            </span>
          )}
          <button
            aria-label="Sign out"
            onClick={endSession}
          >
            <LogOut size={18} />
          </button>
        </header>
        <article aria-busy={busy || data.view !== i}>
          <div className="tools">
            <h1 className="grow">{pages[i]}</h1>
            <button onClick={() => refresh(!auto)}>{auto ? 'Auto · 20s' : 'Paused'}</button>
            <button aria-label="Refresh" onClick={refreshNow}>
              <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
            </button>
          </div>
          <div className="tools">
            {i !== 3 && (
              <>
                <Search size={16} />
                <input
                  aria-label="Filter records"
                  placeholder="Filter records, IDs, severity…"
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
              </>
            )}
            {[0, 3, 4, 5, 6, 11, 12, 13].includes(i) && (
              <select
                aria-label="Service"
                value={service}
                onChange={(e) => {
                  setWindowEnd(0)
                  target(e.target.value)
                  offset(0)
                  chooseFault('CPU')
                  update({})
                }}
              >
                {[6, 12].includes(i) && <option value="all">All services</option>}
                {services.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
            {[0, 3, 4, 5].includes(i) && (
              <select
                aria-label="Range"
                value={minutes}
                onChange={(e) => {
                  setWindowEnd(0)
                  range(e.target.value)
                  update((d) => ({ ...d, explore: undefined }))
                }}
              >
                {[15, 60, 360, 1440].map((n) => (
                  <option key={n} value={n}>
                    Last {n} min
                  </option>
                ))}
              </select>
            )}
            {[0, 3].includes(i) && (
              <select
                aria-label="Metric"
                value={metric}
                onChange={(e) => {
                  measure(e.target.value)
                  update((d) => ({ ...d, explore: undefined }))
                }}
              >
                {metrics.map((m) => (
                  <option key={m} value={m}>
                    {label(m)}
                  </option>
                ))}
              </select>
            )}
          </div>
          {error && <div role="alert">{error}</div>}
          {toast && <output>{toast}</output>}
          {actionError && <div role="alert">{actionError}</div>}
          <DashboardView key={i}>
            {i === 0 && (
              <Summary data={data}>
                <Metric
                  service={service}
                  metric={metric}
                  values={data.view === i ? data.explore : undefined}
                  busy={busy}
                />
              </Summary>
            )}
            {i === 3 && (
              <Metric
                service={service}
                metric={metric}
                values={data.view === i ? data.explore : undefined}
                busy={busy}
              />
            )}
            {i === 2 && data.infra && (
              <>
                <section>
                  <h2>
                    {data.infra.mode} · {data.infra.status}
                  </h2>
                  <p>
                    Kubernetes ·{' '}
                    <Badge
                      value={
                        data.infra.mode === 'Docker Compose'
                          ? 'Not connected (Compose)'
                          : data.infra.status
                      }
                    />
                  </p>
                  <p>{data.infra.message}</p>
                  {data.infra.namespace && <p>Namespace · {data.infra.namespace}</p>}
                </section>
                {grid(
                  'Resource utilization',
                  Object.entries(samples).map(([service, m]: any) => ({
                    service,
                    cpu: m.cpu,
                    memory: m.memory,
                    jvm: m.jvm,
                    uptime: m.uptime,
                    connections: m.connections,
                  })),
                )}
                {['nodes', 'pods', 'deployments'].map((k) =>
                  data.infra[k] ? grid(k, data.infra[k]) : null,
                )}
              </>
            )}
            {i === 1 && serviceHealth()}
            {(i === 4 || i === 5) && (
              <div className="tools">
                <button disabled={busy || (windowEnd > 0 && windowEnd - 360000 < Date.now() - 86400000)}
                  onClick={() => {setWindowEnd((windowEnd || Date.now()) - (windowEnd ? 180000 : 0)); update({})}}>
                  {windowEnd ? 'Older 3 minutes' : 'Browse 3-minute windows'}
                </button>
                {!!windowEnd && <>
                  <button disabled={busy} onClick={() => {setWindowEnd(windowEnd + 180000 > Date.now() ? 0 : windowEnd + 180000); update({})}}>Newer</button>
                  <button onClick={() => {setWindowEnd(0); update({})}}>Latest</button>
                  <small>3 minutes ending {new Date(windowEnd).toLocaleString()}</small>
                </>}
              </div>
            )}
            {i === 4 && (
              <Logs
                streams={data.view === i ? data.explore : undefined}
                search={search}
                service={service}
                minutes={windowEnd ? 3 : +minutes}
                busy={busy}
                error={data.view === i ? data.logError || '' : ''}
              />
            )}
            {i === 5 && (
              <Traces
                traces={data.view === i ? data.explore : undefined}
                search={search}
                busy={busy}
                error={data.view === i ? data.traceError || '' : ''}
              />
            )}
            {i === 6 && (
              <label>
                Prediction history{' '}
                <select
                  value={days}
                  onChange={(e) => {
                    keep(+e.target.value)
                    offset(0)
                  }}
                >
                  {[1, 7, 30, 90, 365].map((n) => (
                    <option value={n} key={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </label>
            )}
            {i === 6 && data.model && (
              <>
                <ModelSignalSummary models={data.model.models} />
                {grid('Trained Isolation Forest models', data.model.models)}
                <EvaluationPanel evaluations={data.model.evaluations} serviceFilter={service} />
                <EvaluationPanel historical evaluations={data.model.historical_evaluations} serviceFilter={service} />
                <p>High risk can reflect an Isolation Forest anomaly alone. In heuristic-v1 that signal contributes 0.70. Check the score, threshold and missing inputs before attributing a failure.</p>
                {grid(
                  'Risk observations',
                  history('failure_predictions').map((r) => ({
                    created: r.created,
                    service: r.service,
                    risk_level: r.detail.risk_level,
                    heuristic_risk_score: r.detail.risk_score,
                    strongest_signal: r.detail.failure_type,
                    interpretation: r.detail.interpretation,
                    input_quality: r.detail.input_quality,
                    risk_components: r.detail.risk_components,
                    risk_method: r.detail.method || 'Unavailable',
                    risk_score_semantics:
                      r.detail.risk_score_semantics ||
                      'Legacy observation; not a calibrated probability',
                    anomaly_status:
                      r.detail.anomaly_status || (r.detail.trained ? 'scored' : 'model-unavailable'),
                    anomaly_method:
                      r.detail.anomaly_method || (r.detail.trained ? 'Isolation Forest' : 'Unavailable'),
                    anomaly_score: r.detail.trained ? r.detail.anomaly_score : null,
                    threshold: r.detail.trained ? r.detail.threshold : null,
                    model_version: r.detail.model_version || 'Unavailable',
                    observed_features: r.detail.observed_features || 'Not recorded',
                    missing_features: r.detail.missing_features || 'Not recorded',
                    evidence: r.detail.evidence,
                  })),
                )}
              </>
            )}
            {i === 7 &&
              grid(
                'Incident timeline',
                history('audit_logs')
                  .filter((r) => r.incident)
                  .map((r) => ({
                    incident: r.incident,
                    created: r.created,
                    service: r.service,
                    state: r.detail.state || 'Operator action',
                  })),
              )}
            {i === 8 &&
              (history('root_cause_analyses').length ? (
                <Causes rows={history('root_cause_analyses')} />
              ) : (
                <section>No matching analyses</section>
              ))}
            {i === 11 && (
              <Trials
                rows={data.experiment_results || []}
                reset={operator ? (s) => action('reset?service=' + s) : undefined}
              />
            )}
            {i === 12 && (
              <>
                <div className="tools">
                  <label>
                    From UTC <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label>
                    Through UTC <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                  </label>
                </div>
                <Report rows={history('experiment_results').map(r => outcome(r, data.verification_results, data.recovery_actions))} />
                <EvaluationPanel evaluations={data.model?.evaluations} serviceFilter={service} />
                <EvaluationPanel historical evaluations={data.model?.historical_evaluations} serviceFilter={service} />
              </>
            )}
            {[10, 13].includes(i) && data.github && (
              <section>
                <h2>GitHub Actions · {data.github.status}</h2>
                <p>
                  {data.github.repository ||
                    'Set GITHUB_REPO on the platform host. Keep tokens in local secrets.'}
                </p>
                {data.github.repository &&
                  data.github.last30Days?.map((r: Row, n: number) => (
                    <div key={n}>
                      <h3>Last 30 days</h3>
                      <p>Completed workflow runs and production deployment statuses are counted separately.
                        Change failure uses failed deployment statuses. Recovery measures time to the next
                        successful production status. Both are proxies for operational outcomes.</p>
                      <Facts data={Object.fromEntries(Object.entries(r).map(([key, value]) =>
                        [key, value ?? 'Unavailable']))} />
                    </div>
                  ))}
              </section>
            )}
            {i === 10 && <Trend rows={history('deployments')} title="Deployments" />}
            {i === 9 && (
              <section>
                <h2>Recovery safeguards</h2>
                {data.overview?.safeguards
                  ? <p>Emergency stop {data.overview.safeguards.emergencyStop ? 'active' : 'inactive'}.
                    Recovery feature {data.overview.safeguards.enabled ? 'enabled' : 'disabled'}.
                    {!data.overview.safeguards.cluster && ' Outside Kubernetes.'}</p>
                  : <p>Global safeguards unavailable. Approval disabled.</p>}
                <p>Pending incidents still need healthy observations. A stopped policy prevents intervention. Natural restoration is recorded separately.</p>
                {!data.recovery_policies?.length && <p>Policy status unavailable</p>}
                {data.recovery_policies?.map((p: Row) => (
                  <div key={p.service} className="rank">
                    <b>{p.service}</b>
                    <Badge value={p.mode} />
                    <span>
                      {p.stopped
                        ? 'Service stop active · actions disabled'
                        : p.mode === 'DRY_RUN'
                          ? 'Dry run · no actions executed'
                          : p.mode === 'MANUAL'
                            ? 'Operator approval required'
                            : 'Automatic mode'}
                    </span>
                  </div>
                ))}
                {!operator && <p>Only operators and administrators can approve or stop recovery.</p>}
              </section>
            )}
            {i === 9 && operator && (
              <button className="danger" onClick={() => action('stop')}>
                Emergency stop all
              </button>
            )}
            {i === 11 && operator && (
              <section>
                <form
                  className="tools"
                  onSubmit={(e) => {
                    e.preventDefault()
                    action(
                      'simulate?service=' +
                        service +
                        '&' +
                        new URLSearchParams(new FormData(e.currentTarget) as any),
                    )
                  }}
                >
                  <select
                    key={service}
                    name="kind"
                    value={fault}
                    onChange={(e) => chooseFault(e.target.value)}
                    aria-label="Fault"
                  >
                    {[
                      'CPU',
                      'MEMORY',
                      'CRASH',
                      'LATENCY',
                      'ERROR',
                      'DATABASE',
                      'DOWNSTREAM',
                      'DEPLOYMENT',
                    ]
                      .filter((k) => k !== 'DOWNSTREAM' || service === 'order-service')
                      .map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                  </select>
                  <label>
                    Seconds{' '}
                    <input
                      type="number"
                      required
                      name="duration"
                      defaultValue={60}
                      min={['CRASH', 'DEPLOYMENT'].includes(fault) ? 60 : 5}
                      step={1}
                      max={120}
                    />
                  </label>
                  <button
                    className="primary"
                    disabled={
                      !data.experiment_results ||
                      page !== 0 ||
                      !services.slice(0, 3).includes(service) ||
                      data.experiment_results?.some((r: Row) => r.status === 'RUNNING')
                    }
                  >
                    Start simulation
                  </button>
                  <button type="button" onClick={() => action('reset?service=' + service)}>
                    Reset
                  </button>
                </form>
                <p>
                  {page !== 0
                    ? 'Return to page 1 to check status.'
                    : !services.slice(0, 3).includes(service)
                      ? 'Unsupported service.'
                      : !data.experiment_results
                        ? 'Trial status unavailable'
                        : data.experiment_results.some((r: Row) => r.status === 'RUNNING')
                          ? 'Running · stop and reset before starting another trial.'
                          : 'No running trial on this page.'}
                </p>
                <p>
                  Crash and deployment require cluster fault mode and 60-120 seconds. Downstream requires
                  order-service. Send traffic throughout.
                </p>
              </section>
            )}
            {i === 13 && admin && !policy && !busy && <p>Saved policy unavailable. Changes disabled.</p>}
            {i === 13 && admin && policy && (
              <section>
                <h2>
                  Saved policy · {service} · {policy.mode} / {policy.action}
                </h2>
                <Facts data={policy} />
                <p>Error ratio must be between 0.01 and 1 in steps of 0.01.</p>
                <form
                  className="tools policy"
                  key={JSON.stringify(policy)}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const f = new FormData(e.currentTarget)
                    action('policy', {
                      service,
                      mode: f.get('mode'),
                      action: f.get('action'),
                      threshold: Number(f.get('threshold')),
                      stopped: !f.has('enable'),
                      notifications: f.has('notify'),
                    })
                  }}
                >
                  <label>
                    Mode
                    <select defaultValue={policy.mode} name="mode" aria-label="Mode">
                      <option>DRY_RUN</option>
                      <option>MANUAL</option>
                      <option>AUTO</option>
                    </select>
                  </label>
                  <label>
                    Action
                    <select defaultValue={policy.action} name="action" aria-label="Action">
                      <option>WAIT</option>
                      <option>RESTART</option>
                      <option>SCALE</option>
                      <option>ROLLBACK</option>
                    </select>
                  </label>
                  <label>
                    Error ratio{' '}
                    <input
                      name="threshold"
                      type="number"
                      step=".01"
                      min=".01"
                      max="1"
                      defaultValue={policy.threshold}
                      required
                    />
                  </label>
                  <label>
                    <input type="checkbox" name="enable" defaultChecked={!policy.stopped} /> Enable
                  </label>
                  <label>
                    <input type="checkbox" name="notify" defaultChecked={policy.notifications} /> Notify
                  </label>
                  <button>Save policy</button>
                </form>
                <h2>User roles</h2>
                <form
                  className="tools"
                  onSubmit={(e) => {
                    e.preventDefault()
                    action('role?' + new URLSearchParams(new FormData(e.currentTarget) as any))
                  }}
                >
                  <input
                    aria-label="User ID"
                    min="1"
                    required
                    name="id"
                    type="number"
                    placeholder="User ID"
                  />
                  <select aria-label="Role" name="role">
                    <option>Viewer</option>
                    <option>DevOps Engineer</option>
                    <option>Administrator</option>
                  </select>
                  <button>Set role</button>
                </form>
              </section>
            )}
            {tables[i]
              .split(' ')
              .filter(
                (t) =>
                  t &&
                  !['overview', 'infra', 'model', 'failure_predictions', 'root_cause_analyses'].includes(
                    t,
                  ) &&
                  (t !== 'users' || admin) &&
                  !(t === 'github' && i !== 0),
              )
              .map((t) =>
                grid(
                  t,
                  i === 0 && Array.isArray(data[t])
                    ? data[t].slice(0, 5)
                    : [6, 12].includes(i)
                      ? history(t)
                      : data[t],
                ),
              )}
            {![0, 1, 2, 3, 4, 5, 13].includes(i) && (
              <div className="tools">
                <button disabled={!page} onClick={() => offset(page - 1)}>
                  Previous
                </button>
                History page {page + 1}
                <button
                  disabled={!Object.values(data).some((v) => Array.isArray(v) && v.length === 100)}
                  onClick={() => offset(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </DashboardView>
        </article>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
