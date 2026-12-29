type Row = Record<string, any>

export function outcome(row: Row, checks: Row[] = [], actions: Row[] = []) {
  const elapsed = (end: string) => {
    const ms = Date.parse(end) - Date.parse(row.created)
    return Number.isFinite(ms) && ms >= 0 ? ms / 1000 : null
  }
  const verified = row.incident && row.recovered && row.recovery_source === 'PLATFORM_ROLLBACK'
    && checks.find(v => v.incident === row.incident && v.detail?.healthy === true &&
      v.detail.attributed === true && v.detail.source === 'PLATFORM_ROLLBACK')
  const action = verified && actions.filter(a => a.incident === row.incident &&
    a.detail?.action === 'ROLLBACK' && Date.parse(a.created) <= Date.parse(verified.created) &&
    Date.parse(a.created) >= Date.parse(row.created))
    .sort((a,b) => Date.parse(b.created) - Date.parse(a.created))[0]
  const mode = action?.detail?.mode
  return {
    ...row, detection_seconds: elapsed(row.detected), resolution_seconds: elapsed(row.recovered),
    verified_autonomous_seconds: mode === 'AUTO' ? elapsed(verified.created) : null,
    verified_manual_seconds: mode === 'MANUAL' ? elapsed(verified.created) : null,
    resolution_source: !row.recovered ? 'Unresolved' : mode === 'AUTO' ? 'Verified automatic rollback'
      : mode === 'MANUAL' ? 'Verified operator-approved rollback'
      : row.recovery_source === 'PLATFORM_ROLLBACK' ? 'Rollback attribution incomplete'
      : row.recovery_source || 'UNATTRIBUTED',
  }
}
