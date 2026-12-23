export { createSupabaseAuthAdapter } from './auth/supabaseAuth';
export { formatSupabaseAuthError } from './auth/authErrors';
export { createSupabaseSyncAdapter } from './sync/supabaseSync';
export { mergeGuestTasksToAccount } from './sync/guestMerge';
export { parseIndonesianTaskInput } from './parser/idTaskParser';
export { recommendSelaWork } from './sela/selaEngine';
export { computeScheduledAlarms } from './alarms/adaptiveAlarmRules';
export {
  summarizeTaskMaterial,
  type SummarizedSubtask,
  type SummarizeOptions,
  type TaskSummaryResult
} from './summary/taskSummarizer';
export {
  PAIRING_EMAIL_DOMAIN,
  DEFAULT_WEB_APP_URL,
  isPairingSyncEmail,
  formatSessionDisplayName,
  generatePairingCode,
  formatPairingCode,
  normalizePairingCode,
  buildPairingQrPayload,
  parsePairingQrInput,
  renderPairingQrSvg,
  generateEphemeralKeyPair,
  encryptPairingPayload,
  decryptPairingPayload,
  readStoredPairingIdentity,
  saveStoredPairingIdentity,
  clearStoredPairingIdentity,
  ensurePairingCredentials,
  restorePairingSessionIfNeeded,
  startPairingHost,
  approvePairingFromDevice,
  type StoredPairingIdentity,
  type ParsedPairingInput,
  type EncryptedPairingEnvelope,
  type PairingHostSession,
  type PairingHostCallbacks,
  type ApprovePairingOptions,
  type ApprovePairingResult
} from './pairing/devicePairing';