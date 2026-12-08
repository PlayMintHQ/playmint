import process from 'node:process';
import { createHmac, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { Buffer } from 'node:buffer';
import { budgetRpc } from './aiBudget.js';
import { generationFailureMessage } from '../src/game/assetPipeline/generationErrors.js';

const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const KINDS = new Set(['game-quota', 'game-admission-unavailable', 'game-admission-expired', 'game-admission-attempts']);
export const ADMISSION_HEADER = 'x-playmint-game-run';
export const isGameAdmissionEnabled = () => process.env.PLAYMINT_GAME_ADMISSION_NAMESPACE !== undefined;

export class GameAdmissionError extends Error {
  constructor(kind) {
    const safe = KINDS.has(kind) ? kind : 'game-admission-unavailable';
    super(generationFailureMessage(safe));
    this.kind = safe;
    this.status = safe === 'game-admission-unavailable' ? 503 : 429;
  }
}

export function guestNetwork(address) {
  const ip = address?.split('%')[0];
  if (isIP(ip ?? '') === 4) return ip;
  if (isIP(ip ?? '') !== 6) return null;
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const [head, tail] = canonical.split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const parts = tail === undefined ? start : [...start, ...Array(8 - start.length - end.length).fill('0'), ...end];
  if (parts.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
    const bytes = parts.slice(6).flatMap((word) => [parseInt(word, 16) >> 8, parseInt(word, 16) & 255]);
    return bytes.join('.');
  }
  return `${parts.slice(0, 4).join(':')}::/64`;
}

export function creationActor(req, identity) {
  const run = req.headers[ADMISSION_HEADER];
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const id = identity.isAuth ? identity.userId : guestNetwork(identity.admissionIp);
  if (!key || !id || identity.unverifiedToken || typeof run !== 'string' || !UUID.test(run)) {
    throw new GameAdmissionError('game-admission-unavailable');
  }
  const subject = createHmac('sha256', key).update(identity.isAuth ? 'account:' : 'guest:').update(id).digest('hex');
  return { p_subject: subject, p_run_id: run };
}

async function admissionRpc(name, fields) {
  try {
    const namespace = process.env.PLAYMINT_GAME_ADMISSION_NAMESPACE?.trim() || '';
    return await budgetRpc(name, fields, namespace);
  } catch {
    throw new GameAdmissionError('game-admission-unavailable');
  }
}

export function respondGameAdmissionError(res, error) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(error.status).json({
    kind: error.kind, error: error.message, ...(error.priorProviderAttempt && { priorProviderAttempt: true }),
  });
}

export function closeGameAdmission(req, identity) {
  return admissionRpc('game_admission_close', creationActor(req, identity));
}

export async function runGameAdmission({ req, res, identity, operation, invoke, hasArt }) {
  if (!isGameAdmissionEnabled()) return invoke();
  const owner = creationActor(req, identity);
  const ids = { ...owner, p_call_id: randomUUID() };
  const decision = await admissionRpc(identity.isAuth ? 'game_admission_claim_account' : 'game_admission_claim', { ...ids, p_registered: identity.isAuth, p_operation: operation, ...(identity.isAuth ? {p_account_id:identity.userId} : {}) });
  if (decision !== 'claimed') throw new GameAdmissionError(decision);
  res.setHeader('X-PlayMint-Admission', 'tracked');
  let result;
  try {
    result = await invoke(owner.p_run_id);
  } catch (error) {
    try { await admissionRpc('game_admission_finish_call', { ...ids, p_usable_art: false }); }
    catch { /* hold the unresolved call until its lease ends */ }
    throw error;
  }
  try {
    const outcome = await admissionRpc('game_admission_finish_call', { ...ids, p_usable_art: Boolean(hasArt?.(result)) });
    if (outcome !== 'finished') throw new GameAdmissionError(outcome);
  } catch (error) {
    if (error instanceof GameAdmissionError && result !== null) error.priorProviderAttempt = true;
    throw error;
  }
  return result;
}

export function containsGeneratedImage(result) {
  const parts = result?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return false;
  const data = parts.find((part) => part?.inlineData?.data)?.inlineData?.data;
  if (typeof data !== 'string' || data.length < 48) return false;
  const bytes = Buffer.from(data.slice(0, 40), 'base64');
  return (bytes.length >= 24 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0) ||
    bytes.subarray(0, 3).toString('hex') === 'ffd8ff' ||
    (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP');
}
