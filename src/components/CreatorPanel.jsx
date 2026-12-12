import React, { memo, useCallback, useState } from 'react';
import { GAME_PRESETS, questProjectilesEnabled } from '../gameConfig';
import { IconShare, IconExport, IconImport, IconReset, IconHome } from './Icons';
import { downloadCostReport } from '../game/assetPipeline/costReport';
import { downloadMetricsReport } from '../game/metricsReport';
import { getRecords as getTimingRecords } from '../game/metrics';
import { ensureUploaded } from '../game/assetCache';
import { normalizeRunnerPacing } from '../game/promptUtils';
import { resolveArenaRules } from '../game/modes/arenaHazards';
import { shareLink, copyLink, gameShareUrl } from '../utils/shareUtils';
import ConfirmDialog from './ConfirmDialog';
import { setGameRemix } from '../game/savedGames';
import PromptReferences from './PromptReferences.jsx';
import { usePromptReferences } from '../game/usePromptReferences.js';

// Typing a game name used to write liveParams on every keystroke, re-rendering
// the whole app (and the Phaser shell) for each character. Keep the draft local
// and commit once on blur/Enter; sync only when the value changes from outside
// while the field is not focused.
const GameNameInput = memo(({ value, onCommit }) => {
  const [draft, setDraft] = useState(value || '');
  // External changes arrive through `key` (the parent remounts this component when
  // the committed name changes), so no sync-effect is needed.

  const commit = () => {
    const next = draft.trim();
    if (next !== (value || '')) onCommit(next);
  };

  // A real <form>: the app's capture-phase key guard swallows keydown for inputs
  // before React sees it, so Enter/Go would never reach an onKeyDown handler. The
  // native submit event is not affected.
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        commit();
        e.currentTarget.querySelector('input')?.blur();
      }}
    >
      <input
        type="text"
        name="gameName"
        className="pm-input"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        enterKeyHint="done"
        placeholder="Enter Game Name"
      />
    </form>
  );
});
GameNameInput.displayName = 'GameNameInput';

const RunnerControls = ({ liveParams, onSliderChange }) => (
  <>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Speed</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.runSpeed || 350)}</span>
      </div>
      <input type="range" className="pm-slider" name="runSpeed" min="100" max="1000" step="10" value={liveParams.runSpeed || 350} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Jump Force</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.jumpForce || 750)}</span>
      </div>
      <input type="range" className="pm-slider" name="jumpForce" min="200" max="1500" step="10" value={liveParams.jumpForce || 750} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Gravity</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.gravity || 1800)}</span>
      </div>
      <input type="range" className="pm-slider" name="gravity" min="500" max="3500" step="50" value={liveParams.gravity || 1800} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Spawn Delay (ms)</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.obstacleDelay || 1200)}</span>
      </div>
      <input type="range" className="pm-slider" name="obstacleDelay" min="400" max="2500" step="100" value={liveParams.obstacleDelay || 1200} onChange={onSliderChange} />
    </div>
  </>
);

const HeartsControl=({liveParams,onSliderChange})=><div><label className="pm-label">Player hearts · {liveParams.playerHearts??3}</label><input type="range" className="pm-slider" name="playerHearts" min="1" max="10" step="1" value={liveParams.playerHearts??3} onChange={onSliderChange}/></div>;
const PlatformerControls = ({ liveParams, onSliderChange }) => (
  <>
    <HeartsControl liveParams={liveParams} onSliderChange={onSliderChange}/>
    <div><label className="pm-label">Enemy hearts · {liveParams.enemyHearts??3}</label><input type="range" className="pm-slider" name="enemyHearts" min="1" max="10" step="1" value={liveParams.enemyHearts??3} onChange={onSliderChange}/></div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Jump Height</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.actionJumpHeight || 600)}</span>
      </div>
      <input type="range" className="pm-slider" name="actionJumpHeight" min="200" max="1500" step="10" value={liveParams.actionJumpHeight || 600} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Gravity</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.actionGravity || 1500)}</span>
      </div>
      <input type="range" className="pm-slider" name="actionGravity" min="500" max="3500" step="50" value={liveParams.actionGravity || 1500} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Enemy Count</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.actionEnemyCount ?? 5)}</span>
      </div>
      <input type="range" className="pm-slider" name="actionEnemyCount" min="0" max="20" step="1" value={liveParams.actionEnemyCount ?? 5} onChange={onSliderChange} />
    </div>
    {/* Temporarily disabled
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
      <label className="pm-label" style={{ margin: 0 }}>Enable Projectiles</label>
      <input type="checkbox" checked={questProjectilesEnabled(liveParams)} onChange={(e) => setLiveParams(prev => ({ ...prev, actionProjectileEnabled: e.target.checked }))} style={{ accentColor: 'var(--pm-accent-teal)', width: '20px', height: '20px', cursor: 'pointer' }} />
    </div>
    */}
  </>
);

const ShooterControls = ({ liveParams, onSliderChange }) => (
  <>
    <HeartsControl liveParams={liveParams} onSliderChange={onSliderChange}/>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Move Speed</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.shooterMoveSpeed || 260)}</span>
      </div>
      <input type="range" className="pm-slider" name="shooterMoveSpeed" min="100" max="500" step="10" value={liveParams.shooterMoveSpeed || 260} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Fire Rate (ms)</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.shooterFireRate || 500)}</span>
      </div>
      <input type="range" className="pm-slider" name="shooterFireRate" min="150" max="1500" step="25" value={liveParams.shooterFireRate || 500} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Projectile Speed</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.shooterProjectileSpeed || 500)}</span>
      </div>
      <input type="range" className="pm-slider" name="shooterProjectileSpeed" min="200" max="900" step="10" value={liveParams.shooterProjectileSpeed || 500} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Fire Range</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.shooterFireRange || 400)}</span>
      </div>
      <input type="range" className="pm-slider" name="shooterFireRange" min="150" max="800" step="10" value={liveParams.shooterFireRange || 400} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Enemy Speed</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.shooterEnemySpeed || 100)}</span>
      </div>
      <input type="range" className="pm-slider" name="shooterEnemySpeed" min="40" max="400" step="10" value={liveParams.shooterEnemySpeed || 100} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Wave Count</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.shooterWaveCount || 5)}</span>
      </div>
      <input type="range" className="pm-slider" name="shooterWaveCount" min="1" max="20" step="1" value={liveParams.shooterWaveCount || 5} onChange={onSliderChange} />
    </div>
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <label className="pm-label" style={{ margin: 0 }}>Enemies Per Wave</label>
        <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{Math.round(liveParams.shooterEnemiesPerWave || 4)}</span>
      </div>
      <input type="range" className="pm-slider" name="shooterEnemiesPerWave" min="1" max="20" step="1" value={liveParams.shooterEnemiesPerWave || 4} onChange={onSliderChange} />
    </div>
    <ArenaRuleControls liveParams={liveParams} onSliderChange={onSliderChange} />
  </>
);

// Arena rules (2026-11-07): what the edge does and which hazard pools exist.
// Defaults come from the world (resolveArenaRules), so an untouched rooftop game
// shows "Deadly drop" here.
const ArenaRuleControls = ({ liveParams, onSliderChange }) => {
  const rules = resolveArenaRules(liveParams);
  const selectStyle = { width: '100%', padding: '8px', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', color: 'var(--pm-text-primary)', border: '1px solid var(--pm-border)' };
  return (
    <>
      <div>
        <label className="pm-label" htmlFor="pm-arena-edge">Arena Edge</label>
        <select id="pm-arena-edge" name="shooterEdge" value={rules.edge} onChange={onSliderChange} style={selectStyle}>
          <option value="wall">Solid walls</option>
          <option value="void">Deadly drop (rooftop / cliff)</option>
          <option value="water">Deep water (island)</option>
        </select>
      </div>
      <div>
        <label className="pm-label" htmlFor="pm-arena-hazard">Hazard Pools</label>
        <select id="pm-arena-hazard" name="shooterHazard" value={rules.hazard} onChange={onSliderChange} style={selectStyle}>
          <option value="none">None</option>
          <option value="lava">Lava (burns)</option>
          <option value="fire">Fire (burns)</option>
          <option value="acid">Acid (burns)</option>
          <option value="water">Shallow water (slows)</option>
          <option value="pit">Pits (fall)</option>
        </select>
      </div>
      {rules.hazard !== 'none' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <label className="pm-label" style={{ margin: 0 }}>Hazard Pools Count</label>
            <span style={{ fontSize: '13px', color: 'var(--pm-accent-teal)', fontWeight: '600' }}>{rules.count}</span>
          </div>
          <input type="range" className="pm-slider" name="shooterHazardCount" min="1" max="4" step="1" value={rules.count} onChange={onSliderChange} />
        </div>
      )}
    </>
  );
};

const ConfigActions = ({ liveParams, setLiveParams, setPresetKey, onHomeClick }) => {
  const [exportStatus, setExportStatus] = useState('idle');
  const [isImporting, setIsImporting] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');

  const handleExport = () => {
    try {
      const configString = JSON.stringify(liveParams, null, 2);
      navigator.clipboard.writeText(configString);
      setExportStatus('copied');
      setTimeout(() => setExportStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to copy config to clipboard:', error);
    }
  };

  const handleImportApply = () => {
    try {
      const importedConfig = JSON.parse(importText);
      if (typeof importedConfig === 'object' && importedConfig !== null && Object.keys(importedConfig).length > 0) {
        setLiveParams({ gameName: 'PlayMint Core', ...importedConfig });
        setPresetKey('custom');
        setIsImporting(false);
        setImportError('');
      } else {
        setImportError('Invalid format.');
      }
    } catch (error) {
      console.error('Failed to import configuration:', error);
      setImportError('Invalid JSON.');
    }
  };

  if (isImporting) {
    return (
      <div className="pm-card" style={{ padding: '16px' }}>
        <label className="pm-label">Paste Config JSON</label>
        <textarea
          className="pm-input"
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          style={{ height: '80px', fontFamily: 'monospace', marginBottom: '10px' }}
        />
        {importError && <p style={{ color: '#ef4444', fontSize: '12px', marginBottom: '10px' }}>{importError}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button className="pm-btn pm-btn-primary" onClick={handleImportApply} style={{ padding: '8px' }}>Apply</button>
          <button className="pm-btn pm-btn-outline" onClick={() => { setIsImporting(false); setImportError(''); }} style={{ padding: '8px' }}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
        <button className="pm-btn pm-btn-outline" onClick={onHomeClick} style={{ padding: '8px', fontSize: '16px', lineHeight: 1 }} title="Home">
          <IconHome />
        </button>
        <button className="pm-btn pm-btn-outline" onClick={handleExport} style={{ padding: '8px', fontSize: '16px', lineHeight: 1 }} title="Export Config">
          {exportStatus === 'copied' ? '✓' : <IconExport />}
        </button>
        <button className="pm-btn pm-btn-outline" onClick={() => { setIsImporting(true); setImportText(''); setImportError(''); }} style={{ padding: '8px', fontSize: '16px', lineHeight: 1 }} title="Import Config"><IconImport /></button>
      </div>
      <button
        className="pm-btn pm-btn-muted"
        onClick={() => {
          setLiveParams(() => ({ 
            ...GAME_PRESETS['standard'], 
            themeKey: 'ice',
            gameName: 'PlayMint Runner' 
          }));
          setPresetKey('standard');
        }}
        style={{ marginTop: '4px', fontSize: '14px' }}
        title="Reset to Default"
      >
        <IconReset /> Reset
      </button>
    </div>
  );
};

/* Share / Copy Link (2026-11-05).
 * A rich preview (thumbnail, title, mode, creator) exists only for a SAVED game
 * that others may open: /g/<rowId> of a public game. Every new game is private by
 * default, so sharing it right after generating produced the generic PlayMint
 * card — and WhatsApp kept that card for the link even after the game was made
 * public. So:
 *  - a public saved game is shared at once, at a versioned URL (gameShareUrl);
 *  - a private one first asks to make it public (the confirm click is the
 *    gesture the share sheet needs, and publishing runs alongside it);
 *  - a game that is still being saved waits for its row;
 *  - a guest gets the plain #config= link (no row → no preview card). */
const ShareGameButton = ({ liveParams, prepareShare, publishForShare }) => {
  const [status, setStatus] = useState('idle');
  const [copyStatus, setCopyStatus] = useState('idle');
  const [dialog, setDialog] = useState(null); // { action, phase, target, error }

  const flash = (action, method) => {
    if (action === 'copy') { setCopyStatus('copied'); setTimeout(() => setCopyStatus('idle'), 2000); }
    else { setStatus(method === 'share' ? 'shared' : 'copied'); setTimeout(() => setStatus('idle'), 2000); }
  };
  const deliver = async (action, url) => {
    if (liveParams?.gameId) ensureUploaded(liveParams.gameId);
    const res = action === 'copy'
      ? await copyLink(url)
      : await shareLink({
        title: liveParams?.gameName || 'PlayMint game',
        text: `Play "${liveParams?.gameName || 'this game'}" on PlayMint!`,
        url
      });
    if (res.ok) flash(action, res.method);
    return res;
  };

  const start = async (action) => {
    const rowId = liveParams?.savedGameId || liveParams?.rowId;
    const vis = liveParams?.visibility;
    // Fast path keeps the click's user gesture for the native share sheet.
    if (rowId && (vis === 'public' || vis === 'unlisted')) {
      deliver(action, gameShareUrl(rowId, { visibility: vis, title: liveParams?.gameName, artId: liveParams?.gameId }));
      return;
    }
    setDialog({ action, phase: 'preparing' });
    const target = await prepareShare();
    if (target.kind === 'link') { setDialog({ action, phase: 'guest', target }); return; }
    if (target.visibility === 'private') {
      setDialog({ action, phase: target.owner ? 'private' : 'blocked', target });
      return;
    }
    setDialog({ action, phase: 'ready', target });
  };

  const confirm = async () => {
    const d = dialog;
    if (!d?.target) return;
    if (d.phase === 'private') {
      const url = gameShareUrl(d.target.rowId, { visibility: 'public', title: liveParams?.gameName, artId: liveParams?.gameId });
      // Publish alongside the share sheet: the sheet needs THIS click's gesture,
      // and the update lands long before anyone opens the chat preview.
      const published = publishForShare(d.target.rowId);
      const shared = deliver(d.action, url);
      const res = await published;
      if (!res?.ok) { setDialog({ ...d, error: res?.error || 'Could not make the game public.' }); return; }
      await shared;
      setDialog(null);
      return;
    }
    if (d.phase === 'blocked') { setDialog(null); return; }
    const url = d.target.kind === 'link'
      ? d.target.url
      : gameShareUrl(d.target.rowId, { visibility: d.target.visibility, title: liveParams?.gameName, artId: liveParams?.gameId });
    setDialog(null);
    deliver(d.action, url);
  };

  const label = dialog?.action === 'copy' ? 'Copy link' : 'Share';
  const copy = {
    preparing: { title: 'Preparing your link…', message: 'Saving the game so the link shows its preview card.' },
    private: { title: 'Make this game public?', message: `"${liveParams?.gameName || 'This game'}" is private: anyone you send the link to could not open it, and chat apps would show a generic PlayMint card. Make it public so the link works and shows the game's own preview? It will also appear in Community Games.` },
    blocked: { title: 'This game is private', message: 'Only its creator can open it, so it cannot be shared.' },
    guest: { title: 'Share without a preview card', message: 'Sign in to save this game and share a link with its own preview card. You can still share the plain game link now.' },
    ready: { title: 'Your link is ready', message: 'The link opens this game and shows its preview card.' }
  }[dialog?.phase] || { title: '', message: '' };

  return (
    <div style={{ display: 'grid', gap: '8px' }}>
      <button
        className="pm-btn pm-btn-primary"
        onClick={() => start('share')}
        title="Share Game"
        style={{ justifyContent: 'center', width: '100%', gap: '6px' }}
      >
        {status === 'copied' ? '✓ Copied' : status === 'shared' ? '✓ Shared' : <><IconShare /> Share Game</>}
      </button>
      <button
        className="pm-btn pm-btn-outline"
        onClick={() => start('copy')}
        title="Copy the game link"
        style={{ justifyContent: 'center', width: '100%', gap: '6px' }}
      >
        {copyStatus === 'copied' ? '✓ Copied Link' : 'Copy Link'}
      </button>
      <ConfirmDialog
        open={!!dialog}
        title={copy.title}
        message={copy.message}
        error={dialog?.error || ''}
        danger={false}
        busy={dialog?.phase === 'preparing'}
        confirmLabel={dialog?.phase === 'private' ? `Make public & ${label.toLowerCase()}` : dialog?.phase === 'blocked' ? 'OK' : label}
        cancelLabel="Cancel"
        onCancel={() => setDialog(null)}
        onConfirm={confirm}
      />
    </div>
  );
};

const CreatorPanel = ({
  isOpen,
  onClose,
  onOpenSelector,
  liveParams,
  setLiveParams,
  presetKey,
  setPresetKey,
  onSliderChange,
  onPromptGenerate,
  onHomeClick,
  onSave,
  saveState,
  canSave,
  isOwner = true,
  onRemix = null,
  prepareShare,
  publishForShare,
}) => {
  const isCustom = presetKey === 'custom';
  // Read only while the drawer is open — a localStorage hit per closed-panel
  // render would be pure waste, and the count only needs to be right on open.
  const timingRuns = isOpen ? getTimingRecords().length : 0;
  const [promptText, setPromptText] = useState('');
  const [promptBusy, setPromptBusy] = useState(false);
  const [promptResult, setPromptResult] = useState(null);
  const promptReferences = usePromptReferences({ active: isOpen });
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('GEMINI_API_KEY') || '');
  const commitGameName = useCallback((name) => {
    setLiveParams(prev => (prev.gameName === name ? prev : { ...prev, gameName: name }));
  }, [setLiveParams]);

  const handlePromptSubmit = async () => {
    if (!promptText.trim() || !onPromptGenerate || promptBusy || promptReferences.busy) return;

    // Immediately blur the text input field synchronously before closing/unmounting the panel
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    setPromptBusy(true);
    setPromptResult(null);
    try {
      const prepared = await promptReferences.prepare({ mode: liveParams.gameType, prompt: promptText.trim() });
      const result = await onPromptGenerate(prepared.editPrompt || prepared.prompt, {
        analysisRun:prepared.analysisRun, referenceToken: prepared.referenceToken, referenceIdentity: prepared.referenceIdentity, referenceCalls: prepared.referenceCalls,
        referenceHasImages: prepared.referenceHasImages, referenceOriginalPrompt: promptText.trim(),
      });
      if (result?.applied !== false) { setPromptText(''); promptReferences.clear(); }
      // Live tweaks return a summary of what changed; full regenerations reboot the game
      if (result && result.summary) {
        setPromptResult({ ok: result.applied !== false, text: result.summary });
      }
    } catch (error) {
      if (error.name !== 'AbortError') setPromptResult({ ok: false, text: error.message || 'La modification n’a pas pu être appliquée. Votre demande est conservée.' });
    } finally {
      setPromptBusy(false);
    }
  };

  const handleDifficultyChange = (e) => {
    const diff = parseInt(e.target.value, 10);
    const mode = liveParams.gameType;
    
    setLiveParams(prev => {
      const config = { ...prev, difficulty: diff };
      if (mode === 'runner') {
        config.runSpeed = 200 + (diff * 40);
        // Floored at the shortest interval this jump can clear (see
        // ScreenZero.applyDifficulty) — the dial expresses harder runs through
        // runSpeed rather than through an unwinnable obstacle interval.
        config.obstacleDelay = normalizeRunnerPacing({
          obstacleDelay: 2000 - (diff * 120),
          jumpForce: config.jumpForce,
          gravity: config.gravity
        }).obstacleDelay;
      } else if (mode === 'platformer') {
        config.actionEnemyCount = Math.floor(diff * 1.5);
        config.actionJumpHeight = 400 + (diff * 30);
      } else if (mode === 'shooter') {
        config.shooterEnemiesPerWave = 2 + Math.round(diff * 0.6);
        config.shooterEnemySpeed = 70 + diff * 12;
        config.shooterFireRate = Math.max(200, 700 - diff * 40);
      }
      return config;
    });
  };

  return (
    <div 
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="pm-glass-panel"
      style={{
        position: 'fixed', top: 0, right: 0, height: '100dvh',
        width: '100vw', maxWidth: '380px',
        transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)', zIndex: 1000,
        display: 'flex', flexDirection: 'column',
        borderLeft: '1px solid var(--pm-border)',
        overflow: 'hidden',
        pointerEvents: 'auto'
      }}
    >
      {/* Atmospheric forge/world-creation backdrop */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden' }}>
        {/* Deep cosmic gradient */}
        <div style={{
          position: 'absolute', inset: 0,
          background: `
            radial-gradient(ellipse at 20% 30%, rgba(0,229,153,0.10) 0%, transparent 60%),
            radial-gradient(ellipse at 80% 70%, rgba(138,43,226,0.08) 0%, transparent 50%),
            radial-gradient(ellipse at 50% 0%, rgba(255,140,0,0.05) 0%, transparent 40%),
            linear-gradient(160deg, rgba(7,10,16,0.95) 0%, rgba(15,22,37,0.9) 100%)
          `
        }} />
        {/* Subtle grid overlay */}
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.04 }}>
          <defs>
            <pattern id="forge-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#00E599" strokeWidth="0.3"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#forge-grid)" />
        </svg>
        {/* Floating creation sparks */}
        <div style={{
          position: 'absolute', width: '4px', height: '4px', borderRadius: '50%',
          background: 'var(--pm-accent-teal)', opacity: 0.3,
          top: '15%', right: '20%',
          animation: 'forgeDrift 6s infinite alternate', zIndex: 0
        }} />
        <div style={{
          position: 'absolute', width: '3px', height: '3px', borderRadius: '50%',
          background: 'var(--pm-accent-orange)', opacity: 0.25,
          top: '45%', right: '60%',
          animation: 'forgeDrift 8s infinite alternate-reverse', zIndex: 0
        }} />
        <div style={{
          position: 'absolute', width: '5px', height: '5px', borderRadius: '50%',
          background: 'var(--pm-accent-purple)', opacity: 0.2,
          top: '70%', right: '25%',
          animation: 'forgeDrift 7s infinite alternate', zIndex: 0
        }} />
        <div style={{
          position: 'absolute', width: '2px', height: '2px', borderRadius: '50%',
          background: '#fff', opacity: 0.4,
          top: '30%', right: '75%',
          animation: 'forgeDrift 9s infinite alternate-reverse', zIndex: 0
        }} />
        {/* Faint glow at panel edge */}
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: '2px',
          background: 'linear-gradient(90deg, transparent, var(--pm-accent-teal), transparent)',
          opacity: 0.4
        }} />
      </div>

      {/* Content layer on top of backdrop */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        <div style={{ padding: '24px', borderBottom: '1px solid var(--pm-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backdropFilter: 'blur(4px)' }}>
          <div>
            <h2 className="pm-heading" style={{ fontSize: '20px', margin: 0 }}>Creator Panel</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--pm-text-secondary)', fontSize: '24px', cursor: 'pointer' }}>✕</button>
        </div>

      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', overflowY: 'auto', overflowX: 'hidden', flex: 1 }}>

        {/* 0. API Key Config (Development Only) */}
        {!import.meta.env.PROD && (
          <div>
            <button
              onClick={!!import.meta.env.VITE_GEMINI_API_KEY ? () => alert("Using API Key from environment (.env)") : () => {
                const key = prompt("Enter your Google Gemini API Key:", apiKey);
                if (key !== null) {
                  const trimmed = key.trim();
                  localStorage.setItem('GEMINI_API_KEY', trimmed);
                  setApiKey(trimmed);
                }
              }}
              style={{
                width: '100%',
                background: (!!import.meta.env.VITE_GEMINI_API_KEY || apiKey) ? 'rgba(0, 229, 153, 0.1)' : 'rgba(255,255,255,0.05)',
                border: (!!import.meta.env.VITE_GEMINI_API_KEY || apiKey) ? '1px solid var(--pm-accent-teal)' : '1px solid var(--pm-border)',
                color: (!!import.meta.env.VITE_GEMINI_API_KEY || apiKey) ? 'var(--pm-accent-teal)' : 'var(--pm-text-secondary)',
                fontSize: '13px', padding: '8px 12px', borderRadius: '8px', cursor: 'pointer',
                display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px'
              }}
            >
              {!!import.meta.env.VITE_GEMINI_API_KEY ? '✓ Gemini Key Detected & Usable' : (apiKey ? '⚙️ Gemini Key Configured' : '⚙️ Configure Gemini Key')}
            </button>
          </div>
        )}

        {/* 1. Game Name */}
        <div>
          <label className="pm-label">Game Name</label>
          <GameNameInput
            key={liveParams.gameName || ''}
            value={liveParams.gameName || ''}
            onCommit={commitGameName}
          />
        </div>

        {canSave && isOwner && (
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={liveParams.allowRemix !== false}
              onChange={(e) => {
                const allow = e.target.checked;
                setLiveParams(prev => ({ ...prev, allowRemix: allow }));
                // A game that already has a library row saves the choice at once;
                // an unsaved game carries it into its first Save.
                const rowId = liveParams.savedGameId;
                if (rowId) setGameRemix(rowId, allow);
              }}
              style={{ marginTop: '2px', accentColor: 'var(--pm-accent-teal)' }}
            />
            <span>
              <span className="pm-label" style={{ display: 'block', marginBottom: '2px' }}>Allow others to remix this game</span>
              <span style={{ fontSize: '12px', color: 'var(--pm-text-secondary)' }}>
                Shows a Remix button on its public page and in Community.
              </span>
            </span>
          </label>
        )}

        {onRemix && (
          <button type="button" className="pm-btn pm-btn-outline" onClick={() => { onClose?.(); onRemix(); }}
            style={{ justifyContent: 'center', width: '100%' }}>
            Remix this game
          </button>
        )}

        {/* 2. Prompt Input */}
        <div>
          <label className="pm-label">Regenerate with Prompt</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              className="pm-input"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="e.g. lava runner"
              onKeyDown={(e) => { if (e.key === 'Enter') handlePromptSubmit(); }}
              style={{ flex: 1 }}
            />
            <button
              className="pm-btn pm-btn-primary"
              onClick={handlePromptSubmit}
              disabled={promptBusy || promptReferences.busy}
              style={{ padding: '10px 14px', whiteSpace: 'nowrap', fontSize: '15px' }}
              title="Generate"
            >
              {promptBusy ? '…' : '▶'}
            </button>
          </div>
          <PromptReferences controller={promptReferences} disabled={promptBusy} context="edit" />
          {promptResult && (
            <div style={{
              marginTop: '8px', fontSize: '12px', lineHeight: 1.4,
              color: promptResult.ok ? 'var(--pm-accent-teal)' : 'var(--pm-accent-orange)'
            }}>
              {promptResult.ok ? '✓ ' : ''}{promptResult.text}
            </div>
          )}
        </div>

        {/* 3. Share Game button (primary CTA at top) */}
        <ShareGameButton liveParams={liveParams} prepareShare={prepareShare} publishForShare={publishForShare} />

        {/* 4. Browse All Game Types — opens main selector */}
        <div>
          <label className="pm-label">Game Type</label>
          <button
            onClick={onOpenSelector}
            className="pm-btn pm-btn-outline"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Browse All Game Types ⋯
          </button>
        </div>

        {/* 5. Mode Options / Custom Tuning */}
        <div>
          <label className="pm-label">Mode Options</label>
          <button 
            onClick={() => setPresetKey('custom')}
            className={`pm-btn ${isCustom ? 'pm-btn-primary' : 'pm-btn-outline'}`}
            style={{ width: '100%', padding: '10px' }}
          >
            Custom Tuning
          </button>
        </div>

        {isCustom && (
          <div className="pm-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <h3 className="pm-heading" style={{ fontSize: '16px', margin: 0, borderBottom: '1px solid var(--pm-border)', paddingBottom: '10px' }}>Difficulty & Tuning</h3>
            
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <label className="pm-label" style={{ margin: 0 }}>Difficulty (Auto-scales)</label>
                <span style={{ fontSize: '13px', color: 'var(--pm-accent-purple)', fontWeight: '600' }}>{Math.round(liveParams.difficulty || 5)}</span>
              </div>
              <input type="range" className="pm-slider" name="difficulty" min="1" max="10" step="1" value={liveParams.difficulty || 5} onChange={handleDifficultyChange} />
            </div>

            <div style={{ width: '100%', height: '1px', background: 'var(--pm-border)', margin: '10px 0' }} />

            <h3 className="pm-heading" style={{ fontSize: '16px', margin: 0, borderBottom: '1px solid var(--pm-border)', paddingBottom: '10px' }}>Physics Override</h3>
              
            {liveParams.gameType === 'runner' ? (
              <RunnerControls liveParams={liveParams} onSliderChange={onSliderChange} />
            ) : liveParams.gameType === 'platformer' ? (
              <PlatformerControls liveParams={liveParams} onSliderChange={onSliderChange} />
            ) : liveParams.gameType === 'shooter' ? (
              <ShooterControls liveParams={liveParams} onSliderChange={onSliderChange} />
            ) : (
              <div style={{ color: 'var(--pm-text-tertiary)', fontSize: '13px', fontStyle: 'italic', textAlign: 'center' }}>
                No physics parameters available.
              </div>
            )}
          </div>
        )}

        {/* 6. Config Actions at bottom */}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Save to My Games. This is the panel's answer to "I tweaked the
              sliders" — contract 2B: tweaks update the SAVED CONFIG when the
              user chooses Save, so the library copy is the tuned one. Same
              action as the HUD button (App passes one handler to both).
              Hidden when the deployment has no accounts, so a keyless build
              shows no dead control. */}
          {canSave && (
            <button
              className="pm-btn pm-btn-primary"
              onClick={onSave}
              disabled={saveState === 'saving'}
              style={{ width: '100%', padding: '10px' }}
              title={saveState === 'error' ? 'Could not save — press to try again' : 'Save this game to My Games (includes your current tweaks)'}
            >
              {saveState === 'saving' && '💾 Saving…'}
              {saveState === 'saved' && '✓ Saved to My Games'}
              {saveState === 'error' && '! Save failed — retry'}
              {saveState === 'idle' && '💾 Save to My Games'}
            </button>
          )}
          {/* Downloadable spend report — every AI/cache game carries run telemetry
              now, INCLUDING $0 cache hits (the label shows the CURRENT run's cost;
              the report separates run cost from the art's original cost). */}
          {!!liveParams?.assetMeta && (
            <button
              className="pm-btn pm-btn-outline"
              onClick={() => downloadCostReport(liveParams)}
              style={{ width: '100%', padding: '10px' }}
              title="Download a text report of this run: outcome (cache vs generated), per-call/per-asset cost + timing, cache hit rate and pricing projection"
            >
              💾 Cost Report (≈ ${(liveParams.assetMeta.cost?.estUsd ?? 0).toFixed(2)} this run)
            </button>
          )}
          {/* Segmented timing report. Deliberately NOT gated on assetMeta: the
              share-link path is the one the client times, and a restored boot can
              arrive without assetMeta — the very case the cost-report gate hides. */}
          {timingRuns > 0 && (
            <button
              className="pm-btn pm-btn-outline"
              onClick={() => downloadMetricsReport()}
              style={{ width: '100%', padding: '10px' }}
              title="Download a text report of load times, split by scenario: fresh generation, cache-assisted generation, exact cache hit and shared-link load"
            >
              ⏱️ Timing Report ({timingRuns} run{timingRuns === 1 ? '' : 's'})
            </button>
          )}
          <ConfigActions liveParams={liveParams} setLiveParams={setLiveParams} setPresetKey={setPresetKey} onHomeClick={onHomeClick} />
        </div>
      </div>
    </div>
    </div>
  );
};

export default CreatorPanel;
