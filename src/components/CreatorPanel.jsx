import ArtFamilySelect from './ArtFamilySelect';
import React, { memo, useCallback, useState, useEffect } from 'react';
import { GAME_PRESETS } from '../gameConfig';
import { IconShare, IconExport, IconImport, IconReset, IconHome } from './Icons';
import { downloadCostReport } from '../game/assetPipeline/costReport';
import { downloadMetricsReport } from '../game/metricsReport';
import { getRecords as getTimingRecords } from '../game/metrics';
import { ensureUploaded } from '../game/assetCache';
import { applyDifficultyPreset, DIFFICULTY_CONTROL, MODE_CONTROLS, MOVEMENT_CONTROLS } from '../game/gameplaySettings';
import { ArenaRuleControls, ModeSliders, SettingsGroup } from './GameplayControls';
import { resolveArenaRules } from '../game/modes/arenaHazards';
import { shareLink, copyLink, gameShareUrl } from '../utils/shareUtils';
import ConfirmDialog from './ConfirmDialog';
import { setGameRemix } from '../game/savedGames';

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
        id="pm-settings-name"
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
  onArtFamilyChange = null,
  styleAiEnabled = false,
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
  const timingRuns = import.meta.env.DEV && isOpen ? getTimingRecords().length : 0;
  const [promptText, setPromptText] = useState('');
  const [promptBusy, setPromptBusy] = useState(false);
  const [promptResult, setPromptResult] = useState(null);
  const [styleBusy, setStyleBusy] = useState(false);
  const [styleResult, setStyleResult] = useState('');
  const [styleDraft, setStyleDraft] = useState(null);
  useEffect(()=>{setStyleDraft(null);setStyleResult('');},[liveParams.saveRunId]);
  const chosenStyle=styleDraft || liveParams.artFamily || 'retro';
  const handleStyleApply=async()=>{
    if(!onArtFamilyChange||styleBusy)return;
    setStyleBusy(true);setStyleResult('');
    try{const result=await onArtFamilyChange(chosenStyle,chosenStyle===liveParams.artFamily);setStyleResult(result?.summary||'');if(result?.applied)setStyleDraft(null);}
    catch(e){setStyleResult(e.message||'Style unavailable.');}
    finally{setStyleBusy(false);}
  };
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('GEMINI_API_KEY') || '');
  const commitGameName = useCallback((name) => {
    setLiveParams(prev => (prev.gameName === name ? prev : { ...prev, gameName: name }));
  }, [setLiveParams]);

  const handlePromptSubmit = async () => {
    if (!promptText.trim() || !onPromptGenerate) return;

    // Immediately blur the text input field synchronously before closing/unmounting the panel
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    setPromptBusy(true);
    setPromptResult(null);
    try {
      const result = await onPromptGenerate(promptText.trim());
      setPromptText('');
      // Live tweaks return a summary of what changed; full regenerations reboot the game
      if (result && result.summary) {
        setPromptResult({ ok: result.applied !== false, text: result.summary });
      }
    } finally {
      setPromptBusy(false);
    }
  };

  const handleDifficultyChange = (e) => {
    const difficulty = Number(e.target.value);
    setLiveParams(previous => applyDifficultyPreset(previous, difficulty));
  };

  return (
    <div 
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="pm-glass-panel pm-beta-creator-panel"
      inert={!isOpen}
      style={{
        position: 'fixed', top: 0, right: 0, height: '100dvh',
        width: '100%', maxWidth: '430px',
        transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.25s ease-out', zIndex: 1000,
        display: 'flex', flexDirection: 'column',
        borderLeft: '1px solid var(--pm-border)',
        overflow: 'hidden',
        pointerEvents: 'auto'
      }}
    >
      <header className="pm-beta-settings-heading">
        <h2 className="pm-heading">Game settings</h2>
        <button type="button" className="pm-btn pm-btn-muted" onClick={onClose}>Close</button>
      </header>
      <div className="pm-beta-settings-body">

        <SettingsGroup title="General">
          <div>
            <label className="pm-label" htmlFor="pm-settings-name">Game name</label>
            <GameNameInput key={liveParams.gameName || ''} value={liveParams.gameName || ''} onCommit={commitGameName} />
          </div>
          <button type="button" className="pm-btn pm-btn-outline" onClick={onOpenSelector}>Browse all game types</button>
          <form onSubmit={(event) => { event.preventDefault(); handlePromptSubmit(); }}>
            <label className="pm-label" htmlFor="pm-settings-prompt">Regenerate with prompt</label>
            <div className="pm-beta-settings-prompt">
              <input id="pm-settings-prompt" type="text" className="pm-input" value={promptText}
                onChange={(event) => setPromptText(event.target.value)} placeholder="e.g. lava runner" />
              <button className="pm-btn pm-btn-primary" type="submit" disabled={promptBusy || !promptText.trim()}>
                {promptBusy ? 'Working…' : 'Apply prompt'}
              </button>
            </div>
            {promptResult && <p className="pm-beta-setting-help" role="status">{promptResult.text}</p>}
          </form>
        </SettingsGroup>

        {onArtFamilyChange && <SettingsGroup title="Graphical style · current game">
          <ArtFamilySelect value={chosenStyle} onChange={value=>{setStyleDraft(value);setStyleResult('');}} disabled={styleBusy||promptBusy} inGame />
          <small>Current style: {liveParams.artFamily || 'retro'} · {styleAiEnabled?'Guarded AI available for missing assets':'Library and cache only · new artwork unavailable'}.</small>
          <button type="button" className="pm-btn pm-btn-primary" disabled={styleBusy||promptBusy||(chosenStyle===liveParams.artFamily&&!styleAiEnabled)} onClick={handleStyleApply}>{styleBusy?'Loading artwork…':chosenStyle===liveParams.artFamily?'Improve current artwork':'Apply style to this game'}</button>
          {liveParams.assetMeta?.styleStudy && <p className="pm-beta-setting-help" role="status">Experimental style reconstruction of this game, not a certified premium art pack.</p>}
          {styleResult && <p className="pm-beta-setting-help" role="status">{styleResult}</p>}
        </SettingsGroup>}
        {liveParams.assetMeta?.librarySearch && <SettingsGroup title="Library search · test report">
          <small>{liveParams.assetMeta.librarySearch.search.sourceCount} imported indexes searched for the last request. Raw archives are not all converted.</small>
          <p>Resolved visuals: {liveParams.assetMeta.librarySearch.total} · Library: {liveParams.assetMeta.librarySearch.library} · Cache: {liveParams.assetMeta.librarySearch.cache} · Cloudflare: {liveParams.assetMeta.librarySearch.cloudflare ?? 0} · PixelLab: {liveParams.assetMeta.librarySearch.pixellab ?? 0} · Gemini: {liveParams.assetMeta.librarySearch.gemini ?? 0} · Other: {liveParams.assetMeta.librarySearch.other ?? 0}</p>
          <small>Production goal: ≥90% reuse, ≤10% new AI artwork across providers; not a per-game quota.</small>
          {!!liveParams.assetMeta.librarySearch.pending.length && <p>Still unresolved: {liveParams.assetMeta.librarySearch.pending.join(', ')}</p>}
        </SettingsGroup>}
        <SettingsGroup title="Gameplay & difficulty">
          {isCustom ? (
            <ModeSliders controls={[DIFFICULTY_CONTROL]} liveParams={liveParams} onSliderChange={handleDifficultyChange} />
          ) : (
            <button type="button" className="pm-btn pm-btn-outline" onClick={() => setPresetKey('custom')}>Custom tuning</button>
          )}
        </SettingsGroup>

        {isCustom && (
          <>
            <SettingsGroup title="Physics & movement" collapsible>
              <ModeSliders controls={MOVEMENT_CONTROLS[liveParams.gameType]} liveParams={liveParams} onSliderChange={onSliderChange} />
            </SettingsGroup>
            <SettingsGroup title="Mode-specific settings" collapsible>
              <ModeSliders controls={MODE_CONTROLS[liveParams.gameType]} liveParams={liveParams} onSliderChange={onSliderChange} />
              {liveParams.gameType === 'platformer' && (
                <label className="pm-beta-setting-toggle">
                  <input type="checkbox" checked={!!liveParams.actionProjectileEnabled}
                    onChange={(event) => setLiveParams((previous) => ({ ...previous, actionProjectileEnabled: event.target.checked }))} />
                  Enable projectiles
                </label>
              )}
              {liveParams.gameType === 'shooter' && <ArenaRuleControls rules={resolveArenaRules(liveParams)} onSliderChange={onSliderChange} />}
            </SettingsGroup>
          </>
        )}

        <SettingsGroup title="Saving, sharing & publishing">
          {canSave && (
            <button type="button" className="pm-btn pm-btn-primary" onClick={onSave} disabled={saveState === 'saving'}>
              {{ saving: 'Saving…', saved: 'Saved to My Games', error: 'Save failed. Try again.', idle: 'Save to My Games' }[saveState]}
            </button>
          )}
          <ShareGameButton liveParams={liveParams} prepareShare={prepareShare} publishForShare={publishForShare} />
          {canSave && isOwner && (
            <label className="pm-beta-setting-toggle">
              <input type="checkbox" checked={liveParams.allowRemix !== false} onChange={(event) => {
                const allow = event.target.checked;
                setLiveParams((previous) => ({ ...previous, allowRemix: allow }));
                if (liveParams.savedGameId) setGameRemix(liveParams.savedGameId, allow);
              }} />
              <span>Allow others to remix this game
                <small className="pm-beta-setting-help">Shows Remix on the public game page and in Explore.</small>
              </span>
            </label>
          )}
          {onRemix && (
            <button type="button" className="pm-btn pm-btn-outline" onClick={() => { onClose?.(); onRemix(); }}>
              Remix this game
            </button>
          )}
        </SettingsGroup>

        <SettingsGroup title="Configuration tools" collapsible>
          <ConfigActions liveParams={liveParams} setLiveParams={setLiveParams} setPresetKey={setPresetKey} onHomeClick={onHomeClick} />
        </SettingsGroup>

        {import.meta.env.DEV && (
          <SettingsGroup title="Developer tools" collapsible>
            <button type="button" className="pm-btn pm-btn-outline" onClick={() => {
              if (import.meta.env.VITE_GEMINI_API_KEY) {
                alert('Using API key from the environment.');
                return;
              }
              const key = prompt('Enter your Google Gemini API key:', apiKey);
              if (key !== null) {
                const trimmed = key.trim();
                localStorage.setItem('GEMINI_API_KEY', trimmed);
                setApiKey(trimmed);
              }
            }}>{import.meta.env.VITE_GEMINI_API_KEY || apiKey ? 'Gemini key configured' : 'Configure Gemini key'}</button>
            {!!liveParams.assetMeta && (
              <button type="button" className="pm-btn pm-btn-outline" onClick={() => downloadCostReport(liveParams)}>
                Cost report ({liveParams.assetMeta.cost?.unknownCostCalls ? 'partial estimate: ' : '≈ '}${(liveParams.assetMeta.cost?.estUsd ?? 0).toFixed(4)} USD{liveParams.assetMeta.cost?.unknownCostCalls ? ' + unknown charges' : ''})
              </button>
            )}
            {timingRuns > 0 && (
              <button type="button" className="pm-btn pm-btn-outline" onClick={() => downloadMetricsReport()}>
                Timing report ({timingRuns} {timingRuns === 1 ? 'run' : 'runs'})
              </button>
            )}
          </SettingsGroup>
        )}
      </div>
    </div>
  );
};

export default CreatorPanel;
