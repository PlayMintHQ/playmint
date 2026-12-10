import React from 'react';
import { IconFullscreen, IconFullscreenExit, IconMenu, IconSave, IconRemix, IconEdit } from './Icons';
import { PICKUPS } from '../game/pickups';
import { QUEST_LOOKS } from '../game/questLooks';
import AudioSettings from './AudioSettings';
import AccountButton from '../auth/AccountButton';

const HudHeader = ({
  liveParams,
  audioSettingsOpen,
  setAudioSettingsOpen,
  score,
  pickups,
  isFullscreen,
  isFullscreenSupported,
  onFullscreen,
  onExitFullscreen,
  onMenuOpen,
  onLogoClick,
  onMyGames,
  onSave,
  saveState,
  canSave,
  playerAnimState,
  onRemix,
  onEditPrompt,
  onQuestLook,
}) => {
  return (
    <div className="hud-header" onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
      {/* Top row: Logo + Controls (always single line) */}
      <div className="hud-header__row">
        {/* LEFT: Logo (clickable) */}
        <button className="hud-header__logo" onClick={onLogoClick} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <img src="/assets/Logo_PlayMint_(transparent).png" alt="PlayMint" />
        </button>

        {/* CENTER: Title (hidden on mobile, shown inline on desktop) */}
        {liveParams.gameName && (
          <div className="hud-header__title hud-header__title--inline">
            <h1 style={{ margin: 0, fontSize: 'inherit', display: 'inline' }}>{liveParams.gameName}</h1>
            {liveParams.creatorName && (
              <span style={{ fontSize: '0.8rem', opacity: 0.75, marginLeft: '8px', fontWeight: 'normal', color: 'var(--pm-text-muted, #94a3b8)' }}>
                by {liveParams.creatorName}
              </span>
            )}
          </div>
        )}

        {/* RIGHT: Controls */}
        <div className="hud-header__controls">
          <div className="hud-header__score pm-btn-outline">
            <span className="hud-header__score-label">SCORE: </span>
            <span style={{ color: 'var(--pm-accent-teal)' }}>{score}</span>
          </div>

          {/* Always rendered. The old code hid this on narrow screens and when
              the browser reported no Fullscreen API, which on iOS Safari left a
              portrait phone with a letterboxed game and NO way to fix it. When
              native fullscreen is genuinely unavailable the button explains the
              manual route (landscape / add to Home Screen) rather than doing
              nothing. */}
          {!isFullscreen && (
            <button
              className="pm-btn pm-btn-outline hud-header__icon-btn hud-header__fullscreen-btn"
              onClick={onFullscreen}
              title={isFullscreenSupported ? 'Fullscreen' : 'Fullscreen — rotate to landscape, or add this page to your Home Screen for fullscreen'}
              aria-label="Fullscreen"
            >
              <IconFullscreen />
            </button>
          )}
          {isFullscreen && (
            <button className="pm-btn pm-btn-danger hud-header__icon-btn hud-header__fullscreen-btn" onClick={onExitFullscreen} title="Exit Fullscreen">
              <IconFullscreenExit />
            </button>
          )}

          {/* Renders nothing when accounts are not configured. */}
          <AudioSettings open={audioSettingsOpen} onOpenChange={setAudioSettingsOpen} config={liveParams} />
          <AccountButton compact onMyGames={onMyGames} />

          {/* Save to My Games. Hidden entirely when the deployment has no
              accounts, so a keyless build shows no dead control. */}
          {canSave && (
            <button
              className="pm-btn pm-btn-outline hud-header__icon-btn"
              onClick={onSave}
              disabled={saveState === 'saving'}
              title={saveState === 'error' ? 'Could not save — press to try again' : 'Save to My Games'}
              aria-label="Save to My Games"
            >
              {saveState === 'saving' && '…'}
              {saveState === 'saved' && <span aria-hidden="true">✓</span>}
              {saveState === 'error' && <span aria-hidden="true">!</span>}
              {saveState === 'idle' && <IconSave />}
            </button>
          )}

          {/* Quick edit: a prompt box over the running game, without the full
              Creator Panel. */}
          {onEditPrompt && (
            <button
              className="pm-btn pm-btn-outline hud-header__icon-btn"
              onClick={onEditPrompt}
              title="Quick edit this game with a prompt"
              aria-label="Quick edit game"
            >
              <IconEdit />
            </button>
          )}

          {/* Remix button (available on public / shared games) */}
          {onRemix && (
            <button
              className="pm-btn pm-btn-outline hud-header__icon-btn"
              onClick={onRemix}
              title="Remix this game with your own custom prompts or settings"
              aria-label="Remix game"
              style={{ color: 'var(--pm-accent-amber, #f59e0b)', borderColor: 'rgba(245, 158, 11, 0.4)' }}
            >
              <IconRemix />
            </button>
          )}

          <button className="pm-btn pm-btn-primary hud-header__icon-btn" onClick={onMenuOpen}>
            <IconMenu />
          </button>
        </div>
      </div>

      {/* Mobile title row: shown below the icon bar on small screens */}
      {liveParams.gameName && (
        <div className="hud-header__title hud-header__title--mobile">
          <span>{liveParams.gameName}</span>
          {liveParams.creatorName && (
            <span style={{ fontSize: '0.75rem', opacity: 0.75, marginLeft: '6px', fontWeight: 'normal', color: 'var(--pm-text-muted, #94a3b8)' }}>
              by {liveParams.creatorName}
            </span>
          )}
        </div>
      )}

      {pickups && (pickups.hearts != null || pickups.shield || pickups.power) && (
        <div className="pickup-hud">
          {pickups.hearts != null && (
            <span className="pickup-chip" aria-label={`Énergie : ${pickups.hearts} sur 3`}>
              <span className="pickup-hearts" aria-hidden="true">{'♥'.repeat(pickups.hearts)}<i>{'♡'.repeat(3 - pickups.hearts)}</i></span>
            </span>
          )}
          {[pickups.shield && 'shield', pickups.power].filter(Boolean).map(type => (
            <span key={type} className="pickup-chip">
              <i className="pickup-icon" aria-hidden="true"
                style={{ backgroundPositionX: `${100 * PICKUPS[type].frame / (Object.keys(PICKUPS).length - 1)}%` }} />
              {PICKUPS[type].label}
              {PICKUPS[type].key && <kbd>{PICKUPS[type].key}</kbd>}
              {type !== 'shield' && <b>{pickups.seconds} s</b>}
            </span>
          ))}
        </div>
      )}
      {onQuestLook && (
        <div className="quest-looks" role="group" aria-label="Rendu de la scène">
          {Object.entries(QUEST_LOOKS).map(([key, look]) => (
            <button type="button" key={key} aria-pressed={liveParams.questLook === key}
              onClick={e => { onQuestLook(key); if (e.detail) e.currentTarget.blur(); }}>
              {look.label}
            </button>
          ))}
        </div>
      )}

      {/* Player-animation repair. This game's sprite sheet failed its quality
          gates, so the player boots static; App is redrawing it in the
          background. Honest, non-blocking, and it says so rather than leaving
          the player to look frozen with no explanation. */}
      {playerAnimState === 'running' && (
        <p className="hud-note" role="status">Animating your character…</p>
      )}
      {playerAnimState === 'failed' && (
        <p className="hud-note hud-note--warn" role="status">
          This character came out static — generating a new one could not be completed.
        </p>
      )}
    </div>
  );
};

export default HudHeader;
