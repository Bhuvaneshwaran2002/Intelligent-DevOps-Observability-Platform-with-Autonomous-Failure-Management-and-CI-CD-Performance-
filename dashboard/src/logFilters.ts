export type LogEntry = {level?: string; message?: string; raw?: string; service?: string; trace?: string; span?: string; correlation?: string; time?: string | number}
const routine = /actuator\/(?:health|prometheus)|faults\.refresh/i

export function filterLogEntries(rows: LogEntry[], level: string, hideRoutine: boolean, search: string): LogEntry[] {
  const needle=search.trim().toLocaleLowerCase()
  return rows.filter(row=>{
    const severity=String(row.level||'OTHER').toUpperCase()
    if(level!=='All'&&severity!==level.toUpperCase())return false
    // Keep actionable warnings and errors even if their message mentions an endpoint used by probes.
    if(hideRoutine&&routine.test(String(row.message||''))&&!['ERROR','FATAL','WARN'].includes(severity))return false
    return !needle||[row.raw,row.service,row.level,row.message,row.trace,row.span,row.correlation].some(v=>String(v||'').toLocaleLowerCase().includes(needle))
  })
}
