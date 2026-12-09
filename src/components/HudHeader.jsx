import { items } from '../game/loot/rules';
import React, { useState } from 'react';
import { hasQuestSkins, usingGemini, selectGemini } from '../game/questPreview/skins.js';
import { IconFullscreen, IconFullscreenExit, IconMenu, IconSave, IconRemix, IconEdit } from './Icons';
import AccountButton from '../auth/AccountButton';
import AudioSettings from './AudioSettings';
import './HudProgress.css';

const HudHeader = ({
  liveParams,
  score,
  runProgress,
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
  audioSettingsOpen,
  onAudioSettingsChange,
}) => {
  const [gemini, setGemini] = useState(usingGemini);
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

          {liveParams.visualFixture === 'medieval-quest-v1' && hasQuestSkins() && (
            <button type="button" className={`pm-btn ${gemini ? 'pm-btn-primary' : 'pm-btn-outline'} hud-header__icon-btn`}
              aria-label="Sprites Gemini" aria-pressed={gemini} title="Basculer entre les sprites d’origine et Gemini"
              onClick={() => { selectGemini(!gemini); setGemini(!gemini); }}>
              Gemini
            </button>
          )}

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

          <AudioSettings open={audioSettingsOpen} onOpenChange={onAudioSettingsChange} />
          <button className="pm-btn pm-btn-primary hud-header__icon-btn" onClick={onMenuOpen} aria-label="Game settings">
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

      {runProgress && (runProgress.maxHearts > 0 || runProgress.levels > 0) && (
        <div className="hud-progress">
          {runProgress.maxHearts > 0 && (
            <div className="hud-progress__hearts" role="status" aria-label={`Health ${runProgress.hearts} of ${runProgress.maxHearts}`}>
              {Array.from({ length: runProgress.maxHearts }, (_, index) => (
                <span key={index} className={index < runProgress.hearts ? 'hud-progress__heart--full' : ''} aria-hidden="true">♥</span>
              ))}
            </div>
          )}
          {runProgress.levels > 0 && (
            <span role="status">
              {liveParams.gameType === 'shooter' ? 'Stage' : 'Level'} {runProgress.stage}{runProgress.completed ? ' complete' : ` / ${runProgress.levels}`}
            </span>
          )}
          {Number.isInteger(runProgress.enemiesRemaining) && !runProgress.boss && !runProgress.completed && (
            <span className="hud-progress__stage" aria-live="polite">
              {runProgress.enemiesRemaining > 0 ? `${runProgress.enemiesRemaining} enemies left` : 'Exit open'}
            </span>
          )}
        </div>
      )}
      {liveParams.gameType === 'rpg' && runProgress?.rpg && (
        <div className="hud-rpg" role="status" aria-live="polite">
          <div className="hud-rpg__stats"><strong>{runProgress.rpg.hero} · Lv {runProgress.rpg.level}</strong><span>XP {runProgress.rpg.xp}/{runProgress.rpg.xpMax}</span><span>MP {runProgress.rpg.energy}</span><span>✚ {runProgress.rpg.potions}</span><span>◈ {runProgress.rpg.gold}</span></div>
          {runProgress.rpg.chapter && <div className="hud-rpg__chapter">{runProgress.rpg.chapter}</div>}
          <div className="hud-rpg__objective">{runProgress.rpg.objective}</div>
          {runProgress.rpg.equipment && <div className="hud-rpg__gear"><span style={{color:runProgress.rpg.equipment.tier==='legendary'?'#ffcc6d':runProgress.rpg.equipment.tier==='rare'?'#a7d8ff':undefined}}>{runProgress.rpg.equipment.weapon || (runProgress.rpg.equipment.language==='fr'?'Arme de départ':'Starter weapon')}</span><button className="hud-rpg__inventory" type="button" onClick={()=>window.dispatchEvent(new CustomEvent('game-input',{detail:{action:'rpg-inventory',state:'down'}}))}>{runProgress.rpg.equipment.language==='fr'?'Sac':'Bag'}{runProgress.rpg.equipment.points>0?' · +'+runProgress.rpg.equipment.points:''}</button>{runProgress.rpg.equipment.power && <span> · {runProgress.rpg.equipment.power}</span>}{runProgress.rpg.room===2 && <div>{runProgress.rpg.equipment.quest} · {runProgress.rpg.equipment.seals}/2{runProgress.rpg.equipment.complete?' ✓':''}</div>}</div>}
          {runProgress.rpg.notice && <div className="hud-rpg__notice">{runProgress.rpg.notice}</div>}
        </div>
      )}
      {liveParams.gameType === 'rpg' && runProgress?.rpg?.dialogue && (
        <div className="rpg-dialogue" role="dialog" aria-modal="false" aria-label={runProgress.rpg.dialogue.title} onPointerDown={e=>e.stopPropagation()}>
          <div className="rpg-dialogue__kicker">{runProgress.rpg.storyTitle}</div>
          <strong>{runProgress.rpg.dialogue.title}</strong>
          <p>{runProgress.rpg.dialogue.text}</p>
          {['power-choice','menu'].includes(runProgress.rpg.dialogue.kind) ? (runProgress.rpg.dialogue.choices||[]).map(choice=><button type="button" key={choice.id} className="rpg-power-choice" disabled={choice.disabled} onClick={()=>window.dispatchEvent(new CustomEvent('game-input',{detail:{action:runProgress.rpg.dialogue.kind==='menu'?'rpg-menu-choice':'rpg-power-choice',state:'down',choice:choice.id}}))}>{choice.label}<small>{choice.description}</small></button>) : <button type="button" onClick={()=>window.dispatchEvent(new CustomEvent('game-input',{detail:{action:'rpg-interact',state:'down'}}))}>{runProgress.rpg.dialogue.action}</button>}
        </div>
      )}
      {runProgress?.loot?.length > 0 && (
        <div className="hud-loot" aria-label="Active power-ups">
          {runProgress.loot.map(({ type, seconds }) => (
            <span key={type} title={items[type].label}
              aria-label={seconds == null ? items[type].label : `${items[type].label} ${seconds} seconds`}>
              <b aria-hidden="true">{items[type].glyph}</b>
              {seconds == null ? <span>Shield</span> : <span>{seconds}s</span>}
            </span>
          ))}
        </div>
      )}
      {runProgress?.boss && (
        <div className="hud-progress hud-progress__boss">
          <label htmlFor="pm-boss-health">{runProgress.boss.name}</label>
          <progress id="pm-boss-health" value={runProgress.boss.hearts} max={runProgress.boss.max} />
          {runProgress.boss.notice && <small>{runProgress.boss.notice}</small>}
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
