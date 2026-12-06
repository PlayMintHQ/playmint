import { useAuth } from '../auth/authContext';
import { PLANS, quotaOffer } from '../game/commercialPreview.js';
import { formatQuotaReset } from '../game/localAttachment.js';

export function QuotaOffer({ authStatus, message, quota, founderAvailable, preview = false }) {
  const offer = quotaOffer({ authStatus, message, quota, founderAvailable });
  const reset = formatQuotaReset(quota?.resetAt);
  if (!offer) return null;
  return (
    <div className="pm-commercial-offer" data-testid="quota-offer">
      <p>{offer.text}</p>
      {reset && <small>Next monthly reset: {reset}</small>}
      {offer.label && <a className="pm-btn pm-btn-primary"
        href={offer.target ? '/pricing#plan-' + offer.target : '/pricing'}
        target={preview ? undefined : '_blank'} rel="noopener noreferrer">{offer.label}</a>}
      {offer.target && <small>Subscriptions are planned, not yet available for purchase.</small>}
    </div>
  );
}

export function CommercialPlans() {
  const { status, openSignIn } = useAuth();
  return (
    <section className="pm-beta-section pm-beta-width" aria-labelledby="pm-plans-preview">
      <h2 id="pm-plans-preview">Planned PlayMint memberships</h2>
      <p>Preview of the proposed monthly creation allowances. Subscriptions, billing and monthly enforcement are not active yet. Existing public beta rules remain in effect.</p>
      <div className="pm-beta-pricing-grid">
        {PLANS.map(plan => (
          <article key={plan.id} id={'plan-' + plan.id} className="pm-beta-price">
            <h3>{plan.name}</h3>
            <p><strong>€{plan.monthly}/month</strong>{plan.id === 'founder' ? ' · lifetime price, limited seats' : ''}</p>
            {plan.annual != null && <p>€{plan.annual}/year</p>}
            <p>{plan.quota} creations/month (planned)</p>
            {status === 'guest' && <button className="pm-btn pm-btn-primary" type="button" onClick={() => openSignIn(plan.id, 'sign-up')}>Create an account</button>}
            {status === 'disabled' && <small>Accounts are disabled in this isolated review.</small>}
            <small>{plan.id === 'founder' ? 'Account registration does not reserve a Founder seat.' : 'Paid checkout is not enabled.'}</small>
          </article>
        ))}
      </div>
      {import.meta.env.PLAYMINT_FIXTURE_PREVIEW && (
        <details className="pm-beta-mode-guide">
          <summary>Review quota messages (simulated profiles)</summary>
          <p>Test cases only. These are not real accounts or balances.</p>
          <article><h3>Guest</h3><QuotaOffer preview authStatus="guest" message="Guest generation limit reached." /></article>
          {PLANS.map(plan => <article key={plan.id}><h3>{plan.name}</h3>
            <QuotaOffer preview authStatus="authed" quota={{kind:'personal-monthly-quota', exhausted:true, plan:plan.id, resetAt:'2027-01-01T00:00:00Z'}} />
          </article>)}
          <article><h3>Founder seats unavailable</h3><QuotaOffer preview authStatus="guest" message="Guest generation limit reached." founderAvailable={false} /></article>
          <article><h3>Provider limit (no upgrade)</h3><QuotaOffer preview authStatus="guest" message="AI provider quota exceeded" /></article>
        </details>
      )}
    </section>
  );
}
