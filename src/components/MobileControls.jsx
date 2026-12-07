import React from 'react';
import { setControlZones } from '../game/uiZones';

const THEME_ACCENTS = {
  lava: { primary: '#FF6B3D', semi: 'rgba(255, 107, 61, 0.25)' },
  ice: { primary: '#66AAFF', semi: 'rgba(102, 170, 255, 0.25)' },
  forest: { primary: '#66CC66', semi: 'rgba(102, 204, 102, 0.25)' },
  city: { primary: '#4488CC', semi: 'rgba(68, 136, 204, 0.25)' },
  space: { primary: '#AA66FF', semi: 'rgba(170, 102, 255, 0.25)' },
  default: { primary: '#00E599', semi: 'rgba(0, 229, 153, 0.25)' }
};

// Analog joystick for the shooter's control scheme (2026-09-23): the left stick
// is movement, the right stick (optional manual-aim mode) is aim direction.
// Dispatches the existing `game-input` CustomEvent contract with the analog
// actions:
//   { action: 'move', state: 'down'|'move'|'up', x, y }  — normalized -1..1
//   { action: 'aim',  state: 'down'|'move'|'up', x, y }  — normalized -1..1
// Firing is NOT a stick gesture: it was release-to-fire until 2026-09-28, which
// duplicated the fire button and made adjusting an aim spend a shot. The
// `shoot` action now comes only from the fire button below.
// Each stick tracks its own pointerId so left thumb + right thumb work
// simultaneously (multi-touch).
const Joystick = ({ action, accent, ariaLabel }) => {
  const baseRef = React.useRef(null);
  const knobRef = React.useRef(null);
  const pointerIdRef = React.useRef(null);

  const emit = (state, x, y) => {
    window.dispatchEvent(new CustomEvent('game-input', { detail: { action, state, x, y } }));
  };

  const updateKnob = (dx, dy) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  };

  const handlePointerDown = (e) => {
    if (pointerIdRef.current !== null) return; // one finger per stick
    e.preventDefault();
    pointerIdRef.current = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not critical */ }
    const rect = baseRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const mag = Math.hypot(dx, dy);
    const nx = mag > 0 ? dx / mag : 0;
    const ny = mag > 0 ? dy / mag : 0;
    updateKnob(nx * radius * 0.5, ny * radius * 0.5);
    emit('down', nx, ny);
  };

  const handlePointerMove = (e) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.preventDefault();
    const rect = baseRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const mag = Math.hypot(dx, dy);
    // Clamp the knob to the base circle; the vector stays normalized.
    const clamped = Math.min(1, mag / radius);
    if (mag > 0) { dx = (dx / mag) * clamped * radius; dy = (dy / mag) * clamped * radius; }
    updateKnob(dx * 0.5, dy * 0.5);
    emit('move', mag > 0 ? dx / mag : 0, mag > 0 ? dy / mag : 0);
  };

  const handlePointerEnd = (e) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.preventDefault();
    pointerIdRef.current = null;
    updateKnob(0, 0);
    emit('up', 0, 0);
  };

  return (
    <div
      className="pm-joystick"
      ref={baseRef}
      role="slider"
      aria-label={ariaLabel}
      style={{ '--joystick-accent': accent.primary, '--joystick-accent-semi': accent.semi }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="pm-joystick-knob" ref={knobRef} />
    </div>
  );
};

const MobileControls = ({ gameType, themeKey, projectilesEnabled, manualAim, weapon, projectilePowersEnabled, activePower }) => {
  const accent = THEME_ACCENTS[themeKey] || THEME_ACCENTS.default;
  const overlayRef = React.useRef(null);
  const dpadRef = React.useRef(null);
  const actionsRef = React.useRef(null);

  // Publish the real footprint of the buttons so the camera can keep the ground
  // line above them (src/game/uiZones.js). Measured rather than hardcoded: the
  // sizes are clamp()-based and change with viewport and orientation.
  // useLayoutEffect so the numbers exist before Phaser's first frame.
  React.useLayoutEffect(() => {
    const publish = () => {
      if (!overlayRef.current) return;
      setControlZones({
        base: overlayRef.current.getBoundingClientRect(),
        left: dpadRef.current?.getBoundingClientRect(),
        right: actionsRef.current?.getBoundingClientRect()
      });
    };
    publish();
    // Fonts/layout can settle a frame late on first paint; one rAF re-measure
    // costs nothing and avoids publishing a half-laid-out rect.
    const raf = requestAnimationFrame(publish);
    window.addEventListener('resize', publish);
    window.addEventListener('orientationchange', publish);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', publish);
      window.removeEventListener('orientationchange', publish);
      // Deliberately NOT cleared: the controls unmount on game over, and
      // dropping the inset there would snap the camera mid-death.
    };
  }, [gameType, projectilesEnabled, weapon?.id, projectilePowersEnabled, !!activePower]);

  const triggerInput = (action, state) => {
    // Dispatch a native browser custom event that the active Phaser game mode listens to
    window.dispatchEvent(new CustomEvent('game-input', { detail: { action, state } }));
    
    // Light mobile haptic vibration if supported
    if (state === 'down' && navigator.vibrate) {
      try {
        navigator.vibrate(8);
      } catch (e) {}
    }
  };

  const handleTouchStart = (action, e) => {
    e.preventDefault();
    triggerInput(action, 'down');
  };

  const handleTouchEnd = (action, e) => {
    e.preventDefault();
    triggerInput(action, 'up');
  };

  React.useEffect(() => {
    const handleGlobalTouchEnd = (e) => {
      if (e.touches.length === 0) {
        triggerInput('left', 'up');
        triggerInput('right', 'up');
        triggerInput('up', 'up');
        triggerInput('down', 'up');
        // Backstop for the shooter's hold-to-repeat: if the last finger leaves
        // without the button's own touchend (a drag off it, a canceled pointer),
        // the held trigger must still drop or the gun fires forever.
        triggerInput('shoot', 'up');
      }
    };
    window.addEventListener('touchend', handleGlobalTouchEnd);
    window.addEventListener('touchcancel', handleGlobalTouchEnd);
    return () => {
      window.removeEventListener('touchend', handleGlobalTouchEnd);
      window.removeEventListener('touchcancel', handleGlobalTouchEnd);
    };
  }, []);

  const cssVariables = {
    '--theme-accent': accent.primary,
    '--theme-accent-semi': accent.semi
  };

  return (
    <div className="pm-mobile-overlay" style={cssVariables} ref={overlayRef}>
      {/* 1. Left D-Pad Cluster (platformer: left/right; shooter: 4-direction cross) */}
      {gameType === 'platformer' ? (
        <div className="pm-mobile-dpad" ref={dpadRef} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <button
            className="pm-touch-btn"
            onTouchStart={(e) => handleTouchStart('left', e)}
            onTouchEnd={(e) => handleTouchEnd('left', e)}
            onTouchCancel={(e) => handleTouchEnd('left', e)}
            onMouseDown={() => triggerInput('left', 'down')}
            onMouseUp={() => triggerInput('left', 'up')}
            onMouseLeave={() => triggerInput('left', 'up')}
            aria-label="Move Left"
          >
            <svg viewBox="0 0 24 24">
              <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/>
            </svg>
          </button>

          <button
            className="pm-touch-btn"
            onTouchStart={(e) => handleTouchStart('right', e)}
            onTouchEnd={(e) => handleTouchEnd('right', e)}
            onTouchCancel={(e) => handleTouchEnd('right', e)}
            onMouseDown={() => triggerInput('right', 'down')}
            onMouseUp={() => triggerInput('right', 'up')}
            onMouseLeave={() => triggerInput('right', 'up')}
            aria-label="Move Right"
          >
            <svg viewBox="0 0 24 24">
              <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/>
            </svg>
          </button>
        </div>
      ) : gameType === 'shooter' ? (
        <div ref={dpadRef} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <Joystick action="move" accent={accent} ariaLabel="Move" />
        </div>
      ) : (
        <div ref={dpadRef} /> /* Empty placeholder so flex-end works properly */
      )}

      {/* 2. Right Actions Cluster (Jump and Combat actions) */}
      <div className="pm-mobile-actions" ref={actionsRef} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        {gameType === 'platformer' ? (
          <div className="pm-mobile-actions-stack">
            {/* Top row for attack actions */}
            <div className="pm-mobile-actions-row">
              {projectilesEnabled && (!weapon || projectilePowersEnabled) && (
                <button
                  className="pm-touch-btn"
                  onTouchStart={(e) => handleTouchStart('shoot', e)}
                  onTouchEnd={(e) => handleTouchEnd('shoot', e)}
                  onMouseDown={() => triggerInput('shoot', 'down')}
                  aria-label={activePower?'Projectile: '+activePower.id+(activePower.seconds?' '+activePower.seconds+' seconds':''):'Shoot'}
                  style={activePower?{position:'relative',borderColor:activePower.color,color:activePower.color}:undefined}
                >
                  {activePower?<><span style={{fontSize:'24px',lineHeight:1}}>{activePower.symbol}</span>{activePower.seconds!==null&&<span style={{position:'absolute',bottom:1,right:3,fontSize:'10px',fontWeight:700,color:'#fff',textShadow:'0 1px 3px #000'}}>{activePower.seconds}s</span>}</>:<svg viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" fill="none"/>
                    <circle cx="12" cy="12" r="3" fill="currentColor"/>
                    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth="2"/>
                  </svg>}
                </button>
              )}

              <button
                className="pm-touch-btn"
                onTouchStart={(e) => handleTouchStart('melee', e)}
                onTouchEnd={(e) => handleTouchEnd('melee', e)}
                onMouseDown={() => triggerInput('melee', 'down')}
                aria-label={weapon?'Attack ('+weapon.id+')':'Melee Attack'}
              >
                {weapon?.kind==='ranged'?<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke="currentColor" fill="none" strokeWidth="2"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6" stroke="currentColor" strokeWidth="2"/></svg>:<svg viewBox="0 0 24 24">
                  <path d="M19.07 4.93a1 1 0 0 0-1.41 0L12 10.59 7.41 6 6 7.41l4.59 4.59-5.66 5.66A2 2 0 0 0 4.5 19.5l3.54-3.54 1.41 1.41-3.54 3.54a2 2 0 0 0 1.84-.42l5.66-5.66L18 19.41 19.41 18l-4.59-4.59 5.66-5.66a1 1 0 0 0 0-1.41l-1.41-1.41z"/>
                </svg>}
              </button>
            </div>

            {/* Bottom row for main jump button */}
            <button
              className="pm-touch-btn pm-touch-btn--jump"
              onTouchStart={(e) => handleTouchStart('jump', e)}
              onTouchEnd={(e) => handleTouchEnd('jump', e)}
              onMouseDown={() => triggerInput('jump', 'down')}
              aria-label="Jump"
            >
              <svg viewBox="0 0 24 24">
                <path d="M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z"/>
              </svg>
            </button>
          </div>
        ) : gameType === 'shooter' ? (
          /* Shooter: move stick on the left, and a VISIBLE fire button — in
             BOTH aim schemes, because the button being absent is what the client
             rejected on 2026-09-28 (the default auto-fired with no control at
             all). Press = one shot, hold = repeat at shooterFireRate; the mode
             supplies the aim (auto-target, or the optional right aim stick). */
          <div className="pm-shooter-actions">
            {manualAim && <Joystick action="aim" accent={accent} ariaLabel="Aim" />}
            <button
              className="pm-touch-btn pm-touch-btn--jump pm-touch-btn--fire"
              onTouchStart={(e) => handleTouchStart('shoot', e)}
              onTouchEnd={(e) => handleTouchEnd('shoot', e)}
              onTouchCancel={(e) => handleTouchEnd('shoot', e)}
              onMouseDown={() => triggerInput('shoot', 'down')}
              onMouseUp={() => triggerInput('shoot', 'up')}
              onMouseLeave={() => triggerInput('shoot', 'up')}
              aria-label={activePower?'Fire '+activePower.id:'Fire'}
              style={activePower?{borderColor:activePower.color,color:activePower.color}:undefined}
            >
              {activePower?<span style={{fontSize:'24px',lineHeight:1}}>{activePower.symbol}</span>:<svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.8" fill="none"/>
                <circle cx="12" cy="12" r="2" fill="currentColor"/>
                <path d="M12 1.5v3.5M12 19v3.5M1.5 12H5M19 12h3.5" stroke="currentColor" strokeWidth="1.8"/>
              </svg>}
              <span className="pm-fire-label">{activePower?.seconds?activePower.seconds+'s':'FIRE'}</span>
            </button>
          </div>
        ) : (
          /* Runner keeps jump as the main control; collected powers are optional. */
          <div className="pm-mobile-actions-stack">
          {projectilePowersEnabled&&activePower&&<button className="pm-touch-btn" aria-label={'Projectile '+activePower.id} style={{color:activePower.color,borderColor:activePower.color}} onTouchStart={e=>handleTouchStart('shoot',e)} onTouchEnd={e=>handleTouchEnd('shoot',e)} onTouchCancel={e=>handleTouchEnd('shoot',e)} onMouseDown={()=>triggerInput('shoot','down')} onMouseUp={()=>triggerInput('shoot','up')}><span style={{fontSize:'23px'}}>{activePower.symbol}</span><span style={{fontSize:'10px'}}>{activePower.seconds}s</span></button>}
          <button
            className="pm-touch-btn pm-touch-btn--jump"
            onTouchStart={(e) => handleTouchStart('jump', e)}
            onTouchEnd={(e) => handleTouchEnd('jump', e)}
            onMouseDown={() => triggerInput('jump', 'down')}
            aria-label="Jump"
          >
            <svg viewBox="0 0 24 24">
              <path d="M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z"/>
            </svg>
          </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MobileControls;
