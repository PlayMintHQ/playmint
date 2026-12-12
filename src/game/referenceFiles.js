// References stay in memory. The server alone decides availability and entitlement.
export const REFERENCE_LIMITS = Object.freeze({
  maxFiles: 2, maxImages: 1, maxDocuments: 1,
  maxImageBytes: 1048576, maxDocumentBytes: 1048576,
  maxPdfPages: 5, maxTextChars: 20000,
});

export const REFERENCE_ACCEPT = '.jpg,.jpeg,.png,.webp,.txt,.md,.pdf';
const types = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  txt: 'text/plain', md: 'text/markdown', pdf: 'application/pdf',
};

export function referenceFileInfo(file) {
  const extension = String(file?.name || '').split('.').pop().toLowerCase();
  const mimeType = types[extension];
  if (!mimeType) throw new Error('Choisissez une image JPG, PNG ou WebP, ou un document TXT, MD ou PDF.');
  const kind = mimeType.startsWith('image/') ? 'image' : 'document';
  return { mimeType, kind, extension };
}

export function validateReferenceFile(file, existing = [], limits = REFERENCE_LIMITS) {
  const info = referenceFileInfo(file);
  const cap = { ...REFERENCE_LIMITS, ...limits };
  if (!file.size) throw new Error('Ce fichier est vide.');
  if (existing.length >= cap.maxFiles) throw new Error(`Vous pouvez joindre ${cap.maxFiles} fichiers au maximum.`);
  const sameKind = existing.filter(item => item.kind === info.kind).length;
  if (sameKind >= (info.kind === 'image' ? cap.maxImages : cap.maxDocuments)) {
    throw new Error(info.kind === 'image' ? 'Retirez l’image actuelle avant d’en choisir une autre.' : 'Retirez le document actuel avant d’en choisir un autre.');
  }
  const maxBytes = info.kind === 'image' ? cap.maxImageBytes : cap.maxDocumentBytes;
  if (file.size > maxBytes) throw new Error(`« ${file.name} » dépasse la limite de ${(maxBytes / 1048576).toLocaleString('fr-FR')} Mo.`);
  if (existing.reduce((sum, item) => sum + item.file.size, 0) + file.size > cap.maxImageBytes + cap.maxDocumentBytes) {
    throw new Error('La taille totale des références dépasse la limite autorisée.');
  }
  return info;
}

async function authHeaders() {
  const { getSupabase } = await import('../auth/supabaseClient.js');
  const client = await getSupabase();
  const { data } = client ? await client.auth.getSession() : { data: null };
  const token = data?.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function jsonResponse(response) {
  try { return await response.json(); } catch { return {}; }
}

export async function getReferenceAccess({ signal } = {}) {
  const response = await fetch('/api/references', {
    method: 'GET', headers: await authHeaders(), cache: 'no-store', signal,
  });
  const body = await jsonResponse(response);
  if (!response.ok || !['coming-soon', 'locked', 'ready'].includes(body.state)) {
    return { state: 'coming-soon', eligible: false, limits: REFERENCE_LIMITS,
      message: 'Les références ne sont pas disponibles pour le moment.' };
  }
  // Fail closed even if an incomplete response claims to be ready.
  return { ...body, state: body.state === 'ready' && body.eligible !== true ? 'locked' : body.state,
    limits: { ...REFERENCE_LIMITS, ...body.limits } };
}

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error(`Impossible de lire « ${file.name} ».`));
    reader.readAsDataURL(file);
  });
}

export async function analysePromptReferences(items, { mode, prompt, signal, run = crypto.randomUUID() }) {
  const headers = await authHeaders();
  if (!headers.Authorization) throw new Error('Connectez-vous à un compte éligible pour utiliser vos références.');
  const files = await Promise.all(items.map(async item => ({
    name: item.file.name, mimeType: item.mimeType, role: item.role, data: await readBase64(item.file),
  })));
  const response = await fetch('/api/references', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ run, mode, prompt, files }), signal,
  });
  const body = await jsonResponse(response);
  if (!response.ok) throw new Error(body.message || (typeof body.error === 'string' ? body.error : body.error?.message) || 'Les références n’ont pas pu être analysées. Votre demande est conservée.');
  if (Array.isArray(body.brief?.uncertainties) && body.brief.uncertainties.length) {
    throw new Error(`Précisez votre demande avant de continuer : ${body.brief.uncertainties.filter(item => typeof item === 'string').slice(0, 3).join(' ')} Vos fichiers sont conservés.`);
  }
  if (typeof body.referenceToken !== 'string' || !body.referenceToken || !/^[a-f0-9]{64}$/.test(body.referenceIdentity || '') || typeof body.prompt !== 'string' || !body.prompt.trim()) {
    throw new Error('L’analyse des références est incomplète. Aucun jeu n’a été lancé.');
  }
  return { ...body, analysisRun:run, referenceHasImages: body.hasImages === true, referenceCalls: Array.isArray(body.calls) ? body.calls : [] };
}
