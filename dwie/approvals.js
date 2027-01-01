// Execution switches for approval-dependent operations (Phase 4 brief, section 25). Every switch is OFF. Turning one
// on needs an explicit owner approval recorded in docs/dwie/phase4/APPROVALS.md and a reviewed commit; code that
// performs the operation must call requireApproval() first, so a disabled switch stops it before any request.
export const APPROVALS = Object.freeze({
  gridded_pilot:          { enabled: false, status: 'awaiting approval', note: '900 weighted/day for 30 days, manual dispatch only' },
  igra2_fetch:            { enabled: true, status: 'approved by the owner 1 Jan 2027 (acceptance review, item 3): ONE bounded acquisition', note: 'IGRA2 y2d files for Brisbane ASM00094578 and Charleville ASM00094510 only, plus the directory listing; disable again after the run' },
  final_archive_batch:    { enabled: false, status: 'awaiting approval', note: 'docs/dwie/archive/FINAL-BATCH.md' },
  pr33_merge:             { enabled: false, status: 'awaiting approval' },
  nci_radar_download:     { enabled: false, status: 'licence and resource approval required' },
  satellite_pilot:        { enabled: false, status: 'access, licence and resource approval required' },
  metar_live:             { enabled: false, status: 'source permission and resource approval to be confirmed' },
  climate_driver_live:    { enabled: false, status: 'source access to be confirmed (NOAA CPC / BOM pages)' },
  production_rpc_patch:   { enabled: false, status: 'not authorised' },
  cloudflare_provisioning:{ enabled: false, status: 'not authorised' },
  dwie_worker_deploy:     { enabled: false, status: 'not authorised' },
  automatic_schedules:    { enabled: false, status: 'not authorised' },
  paid_services:          { enabled: false, status: 'not authorised' },
  holdout_opening:        { enabled: false, status: 'prohibited until Phase 7C: needs separate explicit owner authorisation and a frozen protocol supplement' },
  production_promotion:   { enabled: false, status: 'not authorised' },
});

export class ApprovalError extends Error {}
export function requireApproval(key, approvals = APPROVALS) {
  const a = approvals[key];
  if (!a) throw new ApprovalError(`unknown operation ${key}`);
  if (!a.enabled) throw new ApprovalError(`${key} is disabled: ${a.status}`);
  return true;
}
