// How a scan check is shown: passed, failed, or not checked.
//
// Some checks read the privacy policy (lawful basis, data rights, retention, the
// contact for requests, DPO, subprocessors). If the site has no privacy policy,
// those can't be confirmed, so they are "not checked" rather than passed or failed.
// The scanner sends null for them; older saved scans sent true/false, so they are
// corrected here when shown.

export const POLICY_CHECKS = ['lawfulBasis', 'dataRights', 'retentionPolicy', 'dsarContact', 'dpo', 'subprocessorsList']

export function normaliseChecks(checks) {
  if (!checks) return checks
  const c = { ...checks }
  if (c.privacyPolicy === false) for (const k of POLICY_CHECKS) c[k] = null
  return c
}

// 'pass' | 'fail' | 'na'
export function checkStatus(value) {
  if (value === true) return 'pass'
  if (value === false) return 'fail'
  return 'na'
}

export const CHECK_ICON = { pass: '✅', fail: '❌', na: '➖' }
export const CHECK_WORD = { pass: 'Pass', fail: 'Fail', na: 'Not checked' }
export const NOT_CHECKED_NOTE = 'Not checked: needs a privacy policy to check against.'
