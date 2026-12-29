import {
  AreaChart,
  Area,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  BarChart,
  Bar,
} from 'recharts'
import { memo, useMemo } from 'react'
import { Badge, Facts, date, format, units, pct } from './common'
type Row = Record<string, any>
export function Summary({ data, children }: { data: Row; children: React.ReactNode }) {
  const rows: Row[] = Object.values(data.overview?.samples || {})
  const total = data.overview?.services?.length
  const sum = (k: string) => rows.reduce((n, r) => n + (r[k] || 0), 0)
  const req = sum('requests'),
    active = rows.filter((r) => r.requests > 0)
  const weighted = (k: string) =>
    req && active.every((r) => r[k] != null)
      ? active.reduce((n, r) => n + r.requests * r[k], 0) / req
      : null
  const ci = data.github?.last30Days?.[0]
  const cards: Row = {
    Services: total,
    Healthy: rows.length ? rows.filter((r) => r.up === 1).length : null,
    Unhealthy: rows.length ? rows.filter((r) => r.up === 0).length : null,
    Unknown: total == null ? null : total - rows.length,
    'Active incidents': data.overview?.active,
    Resolved:
      data.overview?.resolved ??
      (data.incidents?.length < 100 ? data.incidents.filter((r: Row) => r.resolved).length : null),
    Anomalies:
      data.overview?.anomalies ??
      (data.anomaly_detections?.length < 100 ? data.anomaly_detections.length : null),
    'Service requests / s': rows.some((r) => r.requests != null) ? req.toFixed(2) : null,
    'Error rate': pct(weighted('errors')),
    'Mean response': format('latency', weighted('latency')),
    'Availability · 1h': pct(
      rows.length === total && rows.every((r) => r.availability != null)
        ? sum('availability') / rows.length
        : null,
    ),
    'Verified rollback success': pct(data.overview?.recovery),
    'Deployments / day':
      ci?.deployments_per_day == null ? null : +Number(ci.deployments_per_day).toFixed(3),
    'Change failure · 30d': pct(ci?.change_failure),
    'Deployment success · 30d': pct(ci?.deployment_success),
  }
  return (
    <>
      <div className="cards">
        {Object.entries(cards).map(([k, v]) => (
          <section key={k}>
            {k}
            <b className={v == null || v === 'Unavailable' || v === '—' ? 'muted' : ''}>
              {v == null || v === '—' ? 'Unavailable' : v}
            </b>
          </section>
        ))}
      </div>
      <div className="split">
        <section>
          <h2>Service health</h2>
          {data.overview?.services?.map((s: Row) => (
            <div className="rank" key={s.name}>
              {s.name}
              <Badge
                value={
                  data.overview.samples?.[s.name]?.up == null
                    ? 'Unknown'
                    : data.overview.samples[s.name].up
                      ? 'Up'
                      : 'Down'
                }
              />
            </div>
          ))}
        </section>
        {children}
      </div>
      <div className="split">
        <Trend rows={data.incidents} title="Incident starts" />
        <section>
          <h2>Recent activity</h2>
          <ol className="timeline">
            {['incidents', 'alerts', 'notifications', 'anomaly_detections']
              .flatMap((k) => (data[k] || []).map((r: Row) => ({ ...r, kind: k })))
              .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
              .slice(0, 6)
              .map((r) => (
                <li key={r.kind + r.id}>
                  <time>{date(r.created)}</time> {r.service} · {r.kind.replaceAll('_', ' ')}{' '}
                  {r.state || r.detail?.message}
                </li>
              ))}
          </ol>
          {!['incidents', 'alerts', 'notifications', 'anomaly_detections'].some(
            (k) => data[k]?.length,
          ) && 'No recent records'}
        </section>
      </div>
      <section>
        <h2>Request dependencies</h2>
        {data.overview?.services?.filter((r: Row) => r.dependencies)
          .map((r: Row) => (
            <div className="flow" key={r.name}>
              <b>{r.name}</b> →{' '}
              {r.dependencies.split(',').map((s: string) => (
                <span key={s}>{s}</span>
              ))}
            </div>
          ))}
        <p>Rates include internal service calls. Availability measures successful Prometheus scrapes.</p>
      </section>
    </>
  )
}
export const Metric = memo(function Metric({
  metric,
  service,
  values,
  busy,
}: {
  metric: string
  service: string
  values: any
  busy: boolean
}) {
  const unit = units[metric]
  const factor =
    unit === '%'
      ? 100
      : unit === 'ms'
        ? 1000
        : unit === 'MiB'
          ? 1 / 1048576
          : unit === 'hours'
            ? 1 / 3600
            : 1
  const series = useMemo(
    () =>
      Array.isArray(values)
        ? values
            .filter((v) => Array.isArray(v) && v[1] != null && v[1] !== '' && isFinite(+v[1]))
            .map(([t, n]) => ({ time: date(t * 1000), value: +(+n * factor).toFixed(6) }))
        : [],
    [values, factor],
  )
  return (
    <section>
      <h2>
        {service} · {metric.toUpperCase()} ({unit})
      </h2>
      {series.length ? (
        <ResponsiveContainer width="100%" height={262}>
          <AreaChart data={series} margin={{ left: 12, right: 16, top: 8 }}>
            <CartesianGrid stroke="#323943" vertical={false} />
            <XAxis dataKey="time" tickFormatter={(s) => s.slice(-8)} minTickGap={24} />
            <YAxis
              width={54}
              tickFormatter={(v) => Intl.NumberFormat(undefined, { notation: 'compact' }).format(v)}
            />
            <Legend />
            <Tooltip contentStyle={{ background: '#151920', borderRadius: 8 }} />
            <Area
              name={metric.toUpperCase() + ' · ' + unit}
              dataKey="value"
              stroke="#22d3ee"
              fill="#22d3ee"
              fillOpacity={0.12}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <p>
          {busy
            ? 'Loading samples…'
            : 'No finite samples in this range. Check the selected service and metric.'}
        </p>
      )}
    </section>
  )
})
export function Report({ rows }: { rows: Row[] }) {
  const points = rows.map((t) => ({
    trial: '#' + t.id,
    kind: t.kind,
    detect: t.detected ? (Date.parse(t.detected) - Date.parse(t.created)) / 1000 : null,
    recover: t.recovered ? (Date.parse(t.recovered) - Date.parse(t.created)) / 1000 : null,
  }))
  const mean = (key: 'detect' | 'recover') => {
    const values = points.map((t) => t[key]).filter((n): n is number => n != null)
    return values.length
      ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) + ' s · n=' + values.length
      : 'Unavailable'
  }
  return (
    <section>
      <div className="tools">
        <h2>Experiment outcomes · filtered page</h2>
        <button onClick={() => window.print()}>Print / save PDF</button>
      </div>
      <Facts
        data={{
          trials: rows.length,
          MTTD: mean('detect'),
          mean_resolution: mean('recover'),
          verified_automatic_rollbacks: rows.filter(r => r.verified_autonomous_seconds != null).length,
          verified_manual_rollbacks: rows.filter(r => r.verified_manual_seconds != null).length,
          unresolved: points.filter((p) => p.recover == null).length,
        }}
      />
      <p>
        Seconds from injection request. Resolution includes natural and unattributed outcomes. Only observed intervals
        contribute to means. Availability and manual comparisons require independent probes and labelled
        trial methods.
      </p>
      {rows.map(r => <p key={r.id}>#{r.id} {r.service} {r.resolution_source} |
        Detection {r.detection_seconds?.toFixed(2) ?? 'unavailable'} s |
        Resolution {r.resolution_seconds?.toFixed(2) ?? 'unavailable'} s |
        Verified autonomous {r.verified_autonomous_seconds?.toFixed(2) ?? 'unavailable'} s |
        Verified manual {r.verified_manual_seconds?.toFixed(2) ?? 'unavailable'} s</p>)}
      {!!points.length && (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={points}>
            <XAxis dataKey="trial" />
            <YAxis />
            <Tooltip contentStyle={{ background: '#10141a' }} />
            <Legend />
            <Bar isAnimationActive={false} name="Detection (s)" dataKey="detect" fill="#22d3ee" />
            <Bar isAnimationActive={false} name="Resolution (s)" dataKey="recover" fill="#a78bfa" />
          </BarChart>
        </ResponsiveContainer>
      )}
    </section>
  )
}
function episodeTimes(r: Row) {
  if (!r.episode) return {}
  return Object.fromEntries(['detected', 'analysis_at', 'resolved'].map(key => {
    const delta = Date.parse(r.episode[key]) - Date.parse(r.episode.started)
    return [key + '_seconds', Number.isFinite(delta) && delta >= 0 ? (delta / 1000).toFixed(2) : 'Unavailable']
  }))
}

export function EvaluationPanel({
  evaluations,
  historical = false,
  serviceFilter = 'all',
}: {
  evaluations: any
  historical?: boolean
  serviceFilter?: string
}) {
  const statuses: Row[] = (Array.isArray(evaluations) ? evaluations : []).filter(
    (s: Row) => serviceFilter === 'all' || s.service === serviceFilter,
  )
  if (historical && !statuses.length) return null
  const valid = statuses.filter((s) => s.status === 'VALID' && s.report)
  const emptyCopy = (status: string) =>
    (
      ({
        MISSING: 'No evaluation has been published for this model.',
        UNAVAILABLE: 'Evaluation evidence is unavailable on this server.',
        MODEL_UNAVAILABLE: 'The evaluated model is not trained or present on this server.',
        MISMATCHED_MODEL_VERSION:
          'Stored evaluation belongs to a different model version and is not displayed.',
        INVALID: 'Evaluation data failed schema, provenance, or metric validation.',
      }) as Row
    )[status] || 'Evaluation status is unknown.'
  const download = (r: Row, activeVersion?: string) => {
    const p = r.dataset?.provenance || {}
    const values = {
      evidence_scope: historical ? 'Historical' : 'Active',
      active_model_version: historical ? activeVersion || 'Unavailable' : r.model_version,
      experiment_id: r.experiment_id,
      service: r.service,
      model_version: r.model_version,
      algorithm: r.model?.algorithm,
      training_source: r.model?.training_source,
      training_samples: r.model?.training_samples,
      fitted_samples: r.model?.fitted_samples,
      calibration_samples: r.model?.calibration_samples,
      threshold: r.threshold,
      sample_count: r.sample_count,
      ...r.metrics,
      ...r.counts,
      episode: p.episode,
      trial_id: r.episode?.trial,
      recovery_source: r.episode?.recovery_source,
      autonomous_actions: r.episode?.actions,
      ...episodeTimes(r),
      baseline_observations: p.baseline_observations,
      probe_requests: p.probe_requests,
      labelled_observation_windows: r.dataset.labelled_observation_windows,
      source: p.source,
      original_path: p.original_path,
      observations_sha256: p.observations_sha256,
      file_hashes: JSON.stringify(p.files || {}),
      limitations: r.limitations,
    }
    const csv = Object.entries(values)
      .map(([k, v]) => `"${k}","${String(v ?? '').replaceAll('"', '""')}"`)
      .join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `${historical ? "historical-" : ""}${r.experiment_id}-${r.service}-evaluation.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  return (
    <>
      {statuses.length ? (
        <section>
          <h2>{historical ? 'Historical evaluations' : 'Active model evaluation'}</h2>
          {statuses.map((s, i) => (
            <p key={i}>
              <Badge value={s.status} />
              {s.service ? ` · ${s.service}` : ''} —{' '}
              {s.status === 'VALID'
                ? historical
                  ? 'Archived model only. Active version: ' + (s.active_version || 'Unavailable')
                  : s.persisted === false
                  ? 'Valid from bundled evidence; persistent copy could not be written.'
                  : 'Validated for the active model version.'
                : `${emptyCopy(s.status)} ${s.reason || ''}`}
            </p>
          ))}
        </section>
      ) : (
        <section>
          <h2>Model evaluation</h2>
          <p>Evaluation status is unavailable because the model API returned no evaluation status.</p>
        </section>
      )}
      {valid.map((item: Row) => {
        const r = item.report,
          p = r.dataset.provenance
        const metrics = Object.entries(r.metrics || {}).map(([name, value]) => ({
          name,
          value: value == null ? null : Number(value) * 100,
        }))
        return (
          <section key={r.experiment_id}>
            <div className="tools">
              <div className="grow">
                <h2>{historical ? 'Validated historical evidence' : 'Preliminary labelled evaluation'} · {r.service}</h2>
                <p>{r.limitations}</p>
              </div>
              <button onClick={() => download(r, item.active_version)}>{historical ? 'Export historical CSV' : 'Export evaluation CSV'}</button>
            </div>
            <div className="cards">
              {metrics.map((m) => (
                <section key={m.name}>
                  <small>{String(m.name).replaceAll('_', ' ')}</small>
                  <b>{m.value == null ? 'Unavailable' : `${Number(m.value).toFixed(2)}%`}</b>
                </section>
              ))}
              <section>
                <small>Labelled windows</small>
                <b>{r.sample_count}</b>
              </section>
            </div>
            <h3>Classification metrics</h3>
            <ResponsiveContainer width="100%" height={245}>
              <BarChart
                data={metrics.filter((m) => m.value != null)}
                margin={{ left: 12, right: 16, top: 10 }}
              >
                <CartesianGrid stroke="#323943" vertical={false} />
                <XAxis
                  dataKey="name"
                  interval={0}
                  tickFormatter={(s) =>
                    (
                      ({
                        accuracy: 'Acc',
                        precision: 'Prec',
                        recall: 'Rec',
                        f1: 'F1',
                        false_positive_rate: 'FPR',
                        false_negative_rate: 'FNR',
                      }) as Row
                    )[s] || s
                  }
                />
                <YAxis domain={[0, 100]} unit="%" />
                <Tooltip
                  formatter={(v: any) => `${Number(v).toFixed(2)}%`}
                  contentStyle={{ background: '#151920' }}
                />
                <Legend />
                <Bar isAnimationActive={false} dataKey="value" name="Score (%)" fill="#22d3ee" />
              </BarChart>
            </ResponsiveContainer>
            <h3>Confusion matrix</h3>
            <div className="matrix">
              <table>
                <caption>Rows show actual outcomes. Columns show predictions.</caption>
                <thead>
                  <tr>
                    <th>Actual ↓</th>
                    <th scope="col">Anomaly</th>
                    <th scope="col">Normal</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>Fault</th>
                    <td>{r.counts.tp} · TP</td>
                    <td>{r.counts.fn} · FN</td>
                  </tr>
                  <tr>
                    <th>Normal</th>
                    <td>{r.counts.fp} · FP</td>
                    <td>{r.counts.tn} · TN</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <h3>Model and dataset provenance</h3>
            <Facts
              data={{
                evaluated_service: r.service,
                model_version: r.model_version,
                algorithm: r.model.algorithm,
                training_source: r.model.training_source,
                training_samples: r.model.training_samples,
                fitted_samples: r.model.fitted_samples,
                calibration_samples: r.model.calibration_samples,
                threshold: r.threshold,
                experiment_id: r.experiment_id,
                episodes: p.episodes,
                potentially_overlapping_windows: p.potentially_overlapping_windows,
                baseline_observations: p.baseline_observations,
                probe_requests: p.probe_requests,
                labelled_observation_windows: r.dataset.labelled_observation_windows,
                source: p.source,
                original_path: p.original_path,
              }}
            />
            <p>
              Exact model version: <code>{r.model_version}</code> · experiment:{' '}
              <code>{r.experiment_id}</code>
            </p>
            {r.episode && (
              <>
                <h3>Recorded experiment episode</h3>
                <Facts
                  data={{
                    trial: r.episode.trial,
                    ...episodeTimes(r),
                    started: r.episode.started,
                    detected: r.episode.detected,
                    resolved: r.episode.resolved,
                    recovery_source: r.episode.recovery_source,
                    autonomous_actions: r.episode.actions,
                    http_500: r.episode.http500,
                    http_200: r.episode.http200,
                  }}
                />
                <details>
                  <summary>Original episode evidence</summary>
                  <pre>{JSON.stringify(r.episode, null, 2)}</pre>
                </details>
              </>
            )}
            {p.source === 'api-labelled-observations' ? <p>Caller-supplied labels · observations SHA-256 <code>{p.observations_sha256}</code></p> : <p>
              Preliminary evidence from one experimental episode. Observation windows may overlap; this
              is not a publication-quality validation. Threshold and model version must match the
              evaluated model.
            </p>}
            {p.files && <details>
              <summary>Dataset SHA-256 provenance</summary>
              <pre>{JSON.stringify(p.files, null, 2)}</pre>
            </details>}
          </section>
        )
      })}
    </>
  )
}
export function ModelSignalSummary({ models }: { models: any }) {
  const trained = Array.isArray(models) ? models : []
  return (
    <section>
      <h2>Detection and risk signals</h2>
      <Badge value={trained.length ? trained.length + ' trained' : 'Model unavailable'} />
      <p>
        Isolation Forest anomaly scores are compared with the matching trained model version's threshold.
        A missing score or model version means anomaly detection was unavailable for that observation.
      </p>
      <p>
        Failure risk uses heuristic-v1 evidence scoring. Its risk_score is not a calibrated probability.
        Missing telemetry is listed separately from measured zero values. A low heuristic score does not
        confirm service health.
      </p>
      {!trained.length && <p>No trained Isolation Forest models are available from this ML service.</p>}
    </section>
  )
}

export function Trend({ rows, title }: { rows?: Row[]; title: string }) {
  const daily = new Map<string, number>()
  for (const row of rows || []) {
    const day = String(row.detail?.created_at || row.created).slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) daily.set(day, (daily.get(day) || 0) + 1)
  }
  const series = Array.from(daily, ([day, count]) => ({ day, count })).sort((a, b) =>
    a.day.localeCompare(b.day),
  )
  return (
    <section>
      <h2>{title} · days with records on this page</h2>
      {series.length ? (
        <ResponsiveContainer height={195} width="100%">
          <BarChart data={series}>
            <XAxis dataKey="day" minTickGap={12} />
            <YAxis width={32} allowDecimals={false} />
            <Tooltip />
            <Bar isAnimationActive={false} maxBarSize={42} dataKey="count" fill="#22d3ee" />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        'No dated records'
      )}
    </section>
  )
}
