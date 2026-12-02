import process from 'node:process';

class BillingPreflightError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BillingPreflightError';
  }
}

async function googleMetadata(url, token, operation) {
  try {
    const response = await fetch(url, {
      method: 'GET', redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return await response.json();
  } catch {
    // The lookup URL can include the API key. Never log the URL, payload or
    // SDK error. The operator gets only the name of the failed phase.
  }
  throw new BillingPreflightError(`Google could not verify ${operation} with the isolated read-only identity.`);
}

export async function verifyVisualTrialBilling(apiKey, env = process.env) {
  const token = env.PLAYMINT_VISUAL_TRIAL_GOOGLE_ACCESS_TOKEN?.trim();
  const projectNumber = env.PLAYMINT_VISUAL_TRIAL_GOOGLE_PROJECT_NUMBER?.trim();
  const account = env.PLAYMINT_VISUAL_TRIAL_GOOGLE_BILLING_ACCOUNT?.trim();
  if (!apiKey || !token || !/^\d{6,20}$/.test(projectNumber || '') ||
      !/^billingAccounts\/[A-Z0-9]{6}(?:-[A-Z0-9]{6}){2}$/i.test(account || '')) {
    throw new BillingPreflightError('Isolated Gemini key, read-only Google identity, expected project number or confirmed funded billing account is missing.');
  }

  const lookup = new URL('https://apikeys.googleapis.com/v2/keys:lookupKey');
  lookup.searchParams.set('keyString', apiKey);
  const key = await googleMetadata(lookup, token, 'the Gemini key ownership');
  const expectedParent = `projects/${projectNumber}/locations/global`;
  if (key?.parent !== expectedParent || !key?.name?.startsWith(expectedParent + '/keys/')) {
    throw new BillingPreflightError('The Gemini key does not belong to the designated isolated Google project.');
  }

  const project = await googleMetadata(
    `https://cloudresourcemanager.googleapis.com/v3/projects/${projectNumber}`, token, 'the isolated project');
  if (project?.name !== `projects/${projectNumber}` || project.state !== 'ACTIVE' ||
      !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project.projectId || '')) {
    throw new BillingPreflightError('The designated Google project is unavailable or inactive.');
  }

  const billing = await googleMetadata(
    `https://cloudbilling.googleapis.com/v1/projects/${project.projectId}/billingInfo`, token, 'the billing association');
  if (billing?.projectId !== project.projectId || billing.billingEnabled !== true ||
      billing.billingAccountName?.toUpperCase() !== account.toUpperCase()) {
    throw new BillingPreflightError('The isolated project is not actively linked to the confirmed funded billing account.');
  }
}
