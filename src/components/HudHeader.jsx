import React, {useEffect,useState} from 'react';
import { IconFullscreen, IconFullscreenExit, IconMenu, IconSave, IconRemix, IconEdit } from './Icons';
import AccountButton from '../auth/AccountButton';
import AudioSettings from './AudioSettings';

const HudHeader = ({
  liveParams,
  score,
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
  const [health,setHealth]=useState(()=>window.__PM_COMBAT_HEALTH||null);
  const [campaign,setCampaign]=useState(()=>window.__PM_CAMPAIGN||null);
  useEffect(()=>{const update=e=>setCampaign(e.detail);window.addEventListener('pm-campaign',update);setCampaign(window.__PM_CAMPAIGN||null);return()=>window.removeEventListener('pm-campaign',update);},[]);
  useEffect(()=>{const update=e=>setHealth(e.detail);window.addEventListener('pm-combat-health',update);setHealth(window.__PM_COMBAT_HEALTH||null);return()=>window.removeEventListener('pm-combat-health',update);},[]);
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

      <div style={{display:'flex', alignItems:'center', justifyContent:'flex-end', gap:8, padding:'2px 8px', pointerEvents:'auto'}}>
        {['platformer','shooter'].includes(liveParams.gameType) && health && <span role="status" aria-label={health.hearts+' of '+health.max+' hearts'} style={{color:'#ff688e',fontSize:12,marginRight:'auto'}}>{Array.from({length:Math.min(health.max,10)},(_,i)=>i<health.hearts?'♥':'♡').join('')} {health.hearts}/{health.max}{health.shield?' ◇':''}</span>}
        {liveParams.visualProfile === 'advanced' && <span style={{fontSize:11,color:'#c4b5fd'}}>{liveParams.artPolicy==='gemini-exact-v1' ? (liveParams.assetMeta?.run?.tier==='exact'?'Gemini · Cache':'Gemini') : liveParams.assetMeta?.advancedWorld ? 'Advanced · Library' : liveParams.assetMeta?.visualRevision === 'adv3' ? 'Advanced · HD' : 'Advanced · legacy'}</span>}
        {onEditPrompt && <button type="button" className="pm-btn pm-btn-outline" style={{fontSize:12,padding:'4px 10px',minHeight:32}} onClick={onEditPrompt}><IconEdit /> Quick Edit</button>}
      </div>
      {campaign?.levels>0&&(!campaign.boss||liveParams.gameType!=='shooter')&&<div role="status" className="hud-header__campaign">
        {liveParams.gameType==='shooter'?'Stage':'Level'} {campaign.stage}/{campaign.levels}
        {campaign.completed ? (campaign.stage===campaign.levels&&campaign.bossEnabled?' · Complete · Boss incoming':' · Complete')
          : liveParams.gameType==='platformer' && !campaign.boss && campaign.questEnemies!=null
            ? campaign.questEnemies ? ` · Enemies left: ${campaign.questEnemies}` : ' · Exit →'
          : campaign.wave && ` · Wave ${campaign.wave.number}/${campaign.wave.total}`}
      </div>}
      {campaign?.boss&&<div role="status" className="hud-header__campaign hud-header__boss">
        <span>Final boss · <strong>{campaign.boss.name}</strong></span>
        <span>{Math.max(0,campaign.boss.hearts)}/{campaign.boss.max}</span>
        <progress aria-label={campaign.boss.name} value={Math.max(0,campaign.boss.hearts)} max={campaign.boss.max}/>
        {campaign.boss.notice&&campaign.boss.notice!=='Local boss artwork'&&<small>{campaign.boss.notice}</small>}
      </div>}
      {campaign?.weapon&&<div className="hud-header__campaign" aria-label="Equipped weapon">
        {campaign.weapon.label} · {campaign.weapon.seconds}s
      </div>}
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
