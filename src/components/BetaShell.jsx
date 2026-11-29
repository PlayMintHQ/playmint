import { createElement, useLayoutEffect, useRef } from 'react';
import { useAuth } from '../auth/authContext';
import { navigate } from '../router';
import { IconCompass, IconFlask, IconGamepad, IconHome, IconMenu, IconPlus, IconProfile } from './Icons';

const destinations = [
  { route: 'home', href: '/', label: 'Home', Icon: IconHome },
  { route: 'explore', href: '/explore', label: 'Explore', Icon: IconCompass },
  { route: 'create', href: '/create', label: 'Create', Icon: IconPlus },
  { route: 'my-games', href: '/my-games', label: 'My Games', Icon: IconGamepad },
  { route: 'profile', href: '/profile', label: 'Profile', Icon: IconProfile },
];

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

export default function BetaShell({ route, children }) {
  const { status, openSignIn, signOut } = useAuth();
  const scrollRef = useRef(null);
  const menuRef = useRef(null);
  const signedIn = status === 'authed';
  const signInTitle = status === 'disabled' ? 'Accounts are unavailable on this deployment' : undefined;

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
    if (menuRef.current) menuRef.current.open = false;
  }, [route.name, route.params.id]);

  const closeMenu = (restoreFocus = false) => {
    const menu = menuRef.current;
    if (!menu?.open) return;
    menu.open = false;
    if (restoreFocus) menu.querySelector('summary')?.focus();
  };

  const navLinks = (icons = false) => destinations.map(({ route: name, href, label, Icon }) => (
    <BetaLink key={name} to={href} aria-current={route.name === name ? 'page' : undefined}
      className={name === 'create' ? 'pm-beta-nav-create' : undefined}>
      {icons && <span className="pm-beta-nav-icon" aria-hidden="true">{createElement(Icon)}</span>}
      <span>{label}</span>
    </BetaLink>
  ));

  return (
    <div className="pm-beta-shell">
      <div className="pm-beta-scroll" ref={scrollRef}>
        <header className="pm-beta-header">
          <div className="pm-beta-header-inner">
            <BetaLink to="/" className="pm-beta-brand"><PlayMintLogo /></BetaLink>
            <nav className="pm-beta-desktop-nav" aria-label="Main navigation">{navLinks()}</nav>
            <div className="pm-beta-header-actions">
              <span className="pm-beta-badge"><IconFlask /> Public Beta</span>
              {signedIn ? (
                <BetaLink to="/profile" className="pm-btn pm-btn-muted pm-beta-header-account" onClick={() => closeMenu()}>
                  Account
                </BetaLink>
              ) : (
                <button type="button" className="pm-btn pm-btn-muted pm-beta-header-account"
                  aria-haspopup="dialog" title={signInTitle} disabled={status !== 'guest'}
                  onClick={() => { closeMenu(); openSignIn(); }}>
                  Sign In
                </button>
              )}
              <details className="pm-beta-menu" ref={menuRef} onKeyDown={(event) => {
                if (event.key === 'Escape') closeMenu(true);
              }}>
                <summary aria-label="Menu"><IconMenu /></summary>
                <div className="pm-beta-menu-links">
                  {signedIn ? (
                    <BetaLink to="/profile" onClick={() => closeMenu(true)}>Profile</BetaLink>
                  ) : (
                    <button type="button" aria-haspopup="dialog" title={signInTitle} disabled={status !== 'guest'}
                      onClick={() => { closeMenu(true); openSignIn(); }}>
                      Sign In
                    </button>
                  )}
                  <BetaLink to="/about" onClick={() => closeMenu()}>About PlayMint</BetaLink>
                  <BetaLink to="/pricing" onClick={() => closeMenu()}>Pricing</BetaLink>
                  {signedIn && (
                    <button type="button" onClick={() => { closeMenu(true); signOut(); }}>Sign out</button>
                  )}
                </div>
              </details>
            </div>
          </div>
        </header>
        {children}
      </div>
      <nav className="pm-beta-mobile-nav" aria-label="Main navigation">{navLinks(true)}</nav>
    </div>
  );
}
