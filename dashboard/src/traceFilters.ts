export type TraceSpan = { operationName?: string; references?: {refType?: string; spanID?: string}[]; [key: string]: unknown }
export type Trace = { spans?: TraceSpan[]; [key: string]: any }

const routineOperation = /\/actuator(?:\/|$)|(?:^|[ /._:-])(?:health|prometheus)(?:$|[ /._:-])|faults\.refresh/i

export function isRoutineTrace(trace: Trace): boolean {
  const spans = Array.isArray(trace?.spans) ? trace.spans : []
  if (!spans.length) return true
  // Use entry-point operations where Jaeger supplies parent references. A probe trace
  // can contain downstream spans with business-like names; a business root can also
  // contain incidental health/scrape spans. Classify the trace from its roots.
  const roots=spans.filter(span=>!Array.isArray(span.references)||span.references.length===0)
  const candidates=roots.length?roots:spans
  return candidates.every(span => routineOperation.test(String(span?.operationName ?? '')))
}

export function filterTraces(
  traces: unknown,
  search: string,
  includeRoutine: boolean,
  limit = 100,
): Trace[] {
  if (!Array.isArray(traces) || limit <= 0) return []
  const needle = search.trim().toLocaleLowerCase()
  return (traces as Trace[])
    .filter(trace => Array.isArray(trace?.spans) && trace.spans.length > 0 && (includeRoutine || !isRoutineTrace(trace)))
    .filter(trace => !needle || JSON.stringify(trace).toLocaleLowerCase().includes(needle))
    .slice(0, limit)
}
