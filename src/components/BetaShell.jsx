import { createElement, useEffect, useLayoutEffect, useRef } from 'react';
import { useAuth } from '../auth/authContext';
import { getAccountLabel } from '../auth/accountName';
import { navigate } from '../router';
import { IconCompass, IconFlask, IconGamepad, IconHome, IconMenu, IconPlus, IconProfile } from './Icons';

const destinations = [
  { route: 'home', href: '/', label: 'Home', Icon: IconHome },
  { route: 'explore', href: '/explore', label: 'Explore', Icon: IconCompass },
  { route: 'create', href: '/create', label: 'Create', Icon: IconPlus },
  { route: 'my-games', href: '/my-games', label: 'My Games', Icon: IconGamepad },
  { route: 'profile', href: '/profile', label: 'Profile', Icon: IconProfile },
];

const accountDestinations = [
  { href: '/profile', label: 'My Profile' },
  { href: '/my-games', label: 'My Games' },
];

function closeDisclosure(menu, restoreFocus = false) {
  if (!menu?.open) return;
  menu.open = false;
  if (restoreFocus) menu.querySelector('summary')?.focus();
}

function dismissOnEscape(event) {
  if (event.key === 'Escape' && event.currentTarget.open) {
    event.preventDefault();
    closeDisclosure(event.currentTarget, true);
  }
}

function closeFromItem(event) {
  closeDisclosure(event.currentTarget.closest('details'), true);
}

export function BetaLink({ to, onClick, ...props }) {
  return <a href={to} {...props} onClick={(event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }} />;
}

export function PlayMintLogo(props) {
  return <img src="/assets/Logo_PlayMint_(transparent).png" alt="PlayMint" width="774" height="260" {...props} />;
}

export function BetaHero({ title, subtitle, symbols = false }) {
  return (
    <header className="pm-beta-hero">
      <h1>{title}</h1>
      {symbols && <img className="pm-beta-symbols" src="/assets/beta/symbols.png" alt="" width="774" height="83" />}
      {subtitle && <p>{subtitle}</p>}
    </header>
  );
}

export default function BetaShell({ route, children, transitioning = false }) {
  const { status, user, profile, openSignIn, signOut } = useAuth();
  const scrollRef = useRef(null);
  const menuRef = useRef(null);
  const accountRef = useRef(null);
  const signedIn = status === 'authed';
  const accountLabel = signedIn ? getAccountLabel(user, profile) : 'Sign In';
  const signInTitle = status === 'disabled' ? 'Accounts are unavailable on this deployment' : undefined;

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
    closeDisclosure(menuRef.current);
    closeDisclosure(accountRef.current);
  }, [route.name, route.params.id]);

  useEffect(() => {
    const onPointerDown = (event) => {
      const hamburger = menuRef.current;
      const account = accountRef.current;
      if (!hamburger?.contains(event.target)) closeDisclosure(hamburger);
      if (!account?.contains(event.target)) closeDisclosure(account);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  const accountLinks = accountDestinations.map(({ href, label }) => (
    <BetaLink key={href} to={href} onClick={closeFromItem}>{label}</BetaLink>
  ));

  const signOutItem = (
    <button type="button" className="pm-beta-menu-signout" onClick={(event) => { closeFromItem(event); signOut(); }}>
      Sign Out
    </button>
  );

  const navLinks = (icons = false) => destinations.map(({ route: name, href, label, Icon }) => (
    <BetaLink key={name} to={href} aria-current={route.name === name ? 'page' : undefined}
      className={name === 'create' ? 'pm-beta-nav-create' : undefined}>
      {icons && <span className="pm-beta-nav-icon" aria-hidden="true">{createElement(Icon)}</span>}
      <span>{label}</span>
    </BetaLink>
  ));

  return (
    <div className={`pm-beta-shell pm-baseline-shell${transitioning ? " pm-baseline-transitioning" : ""}`}>
      <div className="pm-beta-scroll" ref={scrollRef}>
        <header className="pm-beta-header">
          <div className="pm-beta-header-inner">
            <BetaLink to="/" className="pm-beta-brand"><PlayMintLogo /></BetaLink>
            <nav className="pm-beta-desktop-nav" aria-label="Main navigation">{navLinks()}</nav>
            <div className="pm-beta-header-actions">
              <span className="pm-beta-badge"><IconFlask /> Public Beta</span>
              {signedIn ? (
                <details ref={accountRef} className="pm-beta-menu pm-beta-account-menu" onKeyDown={dismissOnEscape}
                  onToggle={(event) => { if (event.currentTarget.open) closeDisclosure(menuRef.current); }}>
                  <summary className="pm-btn pm-btn-muted pm-beta-header-account" title={accountLabel}>
                    <span>{accountLabel}</span>
                  </summary>
                  <div className="pm-beta-menu-links">
                    {accountLinks}
                    {signOutItem}
                  </div>
                </details>
              ) : (
                <button type="button" className="pm-btn pm-btn-muted pm-beta-header-account"
                  aria-haspopup="dialog" title={signInTitle} disabled={status !== 'guest'}
                  onClick={() => { closeDisclosure(menuRef.current); openSignIn(); }}>
                  Sign In
                </button>
              )}
              <details className="pm-beta-menu" ref={menuRef} onKeyDown={dismissOnEscape}
                onToggle={(event) => { if (event.currentTarget.open) closeDisclosure(accountRef.current); }}>
                <summary aria-label="Menu"><IconMenu /></summary>
                <div className="pm-beta-menu-links">
                  {signedIn ? accountLinks : (
                    <button type="button" aria-haspopup="dialog" title={signInTitle} disabled={status !== 'guest'}
                      onClick={(event) => { closeFromItem(event); openSignIn(); }}>
                      Sign In
                    </button>
                  )}
                  <BetaLink to="/about" onClick={closeFromItem}>About PlayMint</BetaLink>
                  <BetaLink to="/pricing" onClick={closeFromItem}>Pricing</BetaLink>
                  {signedIn && signOutItem}
                </div>
              </details>
            </div>
          </div>
        </header>
        <div className="pm-baseline-page">{children}</div>
      </div>
      <nav className="pm-beta-mobile-nav" aria-label="Main navigation">{navLinks(true)}</nav>
    </div>
  );
}
