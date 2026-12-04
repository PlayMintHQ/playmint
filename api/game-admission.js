import { rejectUnsafeServices } from '../server/environmentIsolation.js';
import { closeGameAdmission, GameAdmissionError, isGameAdmissionEnabled, respondGameAdmissionError } from '../server/gameAdmission.js';
import { resolveAiIdentity } from '../server/aiIdentity.js';

export default async function handler(req, res) {
  if (rejectUnsafeServices(res)) return;
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  res.setHeader('Cache-Control', 'no-store');
  if (!isGameAdmissionEnabled()) return res.status(200).json({ status: 'disabled' });
  try {
    const status = await closeGameAdmission(req, await resolveAiIdentity(req));
    if (status !== 'closed' && status !== 'pending') throw new GameAdmissionError(status);
    return res.status(200).json({ status });
  } catch (error) {
    return respondGameAdmissionError(res, error instanceof GameAdmissionError ? error : new GameAdmissionError());
  }
}
