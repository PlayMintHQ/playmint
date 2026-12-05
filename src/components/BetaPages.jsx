import { createElement } from 'react';
import { CommercialPlans } from './CommercialPreview';
import { useAuth } from '../auth/authContext';
import { BetaHero, BetaLink, PlayMintLogo } from './BetaShell';
import { IconCompass, IconGamepad, IconGlobe, IconLock, IconProfile, IconRemix } from './Icons';
import { CommunityCatalogue } from './MyGamesPage';

const features = [
  { title: 'Create & play', description: 'Describe a world, choose a game mode, and play what you create.', to: '/create', art: 'game-forest-echoes', Icon: IconGamepad },
  { title: 'Improve & remix', description: 'Fine-tune your own games or add your twist to community games with Remix enabled.', to: '/explore', art: 'game-neon-tokyo', Icon: IconRemix },
  { title: 'Publish & share', description: 'Sign in to publish your games and share a link to your world.', to: '/my-games', art: 'hero-world', Icon: IconGlobe },
];

export function HomeSections({ onPlay }) {
  return (
    <>
      <section className="pm-beta-section pm-beta-feature-section pm-beta-width">
        <h2>A new way to <span>make games</span></h2>
        <div className="pm-beta-features">
          {features.map(({ title, description, to, art, Icon }) => (
            <BetaLink key={title} to={to} className="pm-beta-feature">
              <img src={`/assets/beta/${art}.webp`} alt="" loading="lazy" />
              <div>{createElement(Icon)}<h3>{title}</h3><p>{description}</p></div>
            </BetaLink>
          ))}
        </div>
      </section>
      <section className="pm-beta-section pm-beta-width">
        <div className="pm-beta-section-heading">
          <h2>One prompt. <span>Multiple worlds.</span></h2>
          <BetaLink to="/explore" className="pm-btn pm-btn-muted"><IconCompass /> Explore worlds</BetaLink>
        </div>
        <CommunityCatalogue compact onPlay={onPlay} />
      </section>
      <BetaPricing />
      <section className="pm-beta-last-cta">
        <IconRemix />
        <h2>Your first world is<br /> one prompt away.</h2>
        <BetaLink to="/create" className="pm-btn pm-btn-primary">Start creating</BetaLink>
      </section>
      <footer className="pm-beta-footer">
        <div className="pm-beta-width">
          <BetaLink to="/"><PlayMintLogo /></BetaLink>
          <span>PlayMint by DjonLabs</span>
          <nav aria-label="Footer">
            <BetaLink to="/about">About</BetaLink>
            <BetaLink to="/pricing">Pricing</BetaLink>
          </nav>
        </div>
      </footer>
    </>
  );
}

export function ProfilePage() {
  const { status, user, displayName, openSignIn, signOut } = useAuth();
  return (
    <main className="pm-beta-account-page">
      <section className="pm-beta-account-card pm-beta-profile">
        <IconProfile />
        <h1>Your creator space</h1>
        {status === 'authed' ? (
          <>
            <h2>{displayName}</h2>
            {user?.email && <p>{user.email}</p>}
            <BetaLink to="/my-games" className="pm-btn pm-btn-primary">Open my library</BetaLink>
            <button type="button" className="pm-btn pm-btn-muted" onClick={signOut}>Sign out</button>
          </>
        ) : (
          <>
            <p>{status === 'loading' ? 'Loading your account…' : status === 'disabled'
              ? 'Accounts are unavailable on this deployment.'
              : 'Sign in to see your account and manage the worlds you’ve saved.'}</p>
            {status === 'guest' && <button type="button" className="pm-btn pm-btn-primary" onClick={() => openSignIn()}>Sign in to PlayMint</button>}
            <BetaLink to="/explore" className="pm-btn pm-btn-muted">Explore community games</BetaLink>
          </>
        )}
      </section>
    </main>
  );
}

function BetaPricing() {
  return (
    <section className="pm-beta-section pm-beta-pricing pm-beta-width" aria-labelledby="pm-beta-pricing">
      <h2 id="pm-beta-pricing">Start free. Go further.</h2>
      <div className="pm-beta-pricing-grid">
        <article className="pm-beta-price pm-beta-price-active">
          <IconRemix />
          <h3>Public Beta</h3>
          <p>Generate and play as a guest. Sign in to save and publish your games.</p>
          <BetaLink to="/create" className="pm-btn pm-btn-primary">Start creating</BetaLink>
        </article>
        <article className="pm-beta-price">
          <IconLock />
          <h3>Future plans</h3>
          <p>Pricing and subscription details are coming soon.</p>
        </article>
      </div>
    </section>
  );
}

export function PricingPage() {
  return <main><BetaHero title="Pricing" /><BetaPricing /><CommercialPlans /></main>;
}

export function AboutPage() {
  return (
    <main>
      <BetaHero title="From Words to Worlds" />
      <section className="pm-beta-section pm-beta-width">
        <h2>About PlayMint</h2>
        <p>PlayMint by DjonLabs turns written game ideas into playable pixel worlds. Create a Runner, Action Quest, or Shooter Arena, or find your next game in Explore.</p>
        <BetaLink to="/create" className="pm-btn pm-btn-primary">Start creating</BetaLink>
      </section>
    </main>
  );
}
