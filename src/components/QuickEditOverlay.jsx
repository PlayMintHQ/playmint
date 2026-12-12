import {brokerEnabled,offlineArtPreview} from '../game/advanced/environment.js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import PromptReferences from './PromptReferences.jsx';
import { usePromptReferences } from '../game/usePromptReferences.js';

/**
 * A one-field prompt box over the running game. The full Creator Panel is a
 * drawer of sliders and share controls; a player who just wants "make it
 * night-time" should not have to open all of it. Submitting goes through the
 * SAME App handler as the panel, so tweak / restyle / regenerate semantics are
 * identical — this component only collects the sentence.
 */
const QuickEditOverlay = ({ isOpen, onClose, onSubmit, loading, mode }) => {
  const [text, setText] = useState('');
  const [notice,setNotice] = useState('');
  useEffect(()=>{
    if (!notice) return;
    const timer=setTimeout(()=>setNotice(''),5500);
    return ()=>clearTimeout(timer);
  },[notice]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const inputRef = useRef(null);
  const promptReferences = usePromptReferences({ active: isOpen && !loading });

  useEffect(() => {
    if (!isOpen) return undefined;
    setNotice('');
    setMessage(null);
    setBusy(false);
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(()=>{
    if(isOpen && !loading && !busy && message)inputRef.current?.focus();
  },[isOpen,loading,busy,message]);

  const submit = useCallback(async (proposal) => {
    const value = (typeof proposal === 'string' ? proposal : text).trim();
    if (!value || busy || promptReferences.busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const prepared = await promptReferences.prepare({ mode, prompt: value });
      const result = await onSubmit(prepared.editPrompt || prepared.prompt, {
        analysisRun:prepared.analysisRun, referenceToken: prepared.referenceToken, referenceIdentity: prepared.referenceIdentity,
        referenceHasImages: prepared.referenceHasImages, referenceOriginalPrompt: value,
        referenceCalls: prepared.referenceCalls,
      });
      if (result && result.applied === false) {
        setMessage({ ok: false, text: result.summary || 'No changes were applied.', suggestions:result.suggestions, proposal:result.proposal });
        setBusy(false);
        return;
      }
      setText('');
      promptReferences.clear();
      if (result?.notice) setNotice(result.notice);
      onClose?.();
    } catch (err) {
      setMessage({ ok: false, text: err?.message || 'Could not apply that change.' });
      setBusy(false);
    }
  }, [text, busy, onSubmit, onClose, mode, promptReferences]);

  // React handlers never run inside [data-pm-modal] (App's capture guard stops
  // propagation before React's root listener), so Escape/Enter are native
  // window-capture listeners — the same recipe as AuthDialog.
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; }, [submit]);
  // While an edit is being interpreted/applied the box must not be dismissable:
  // closing it would resume the game while the change is still in flight.
  const busyRef = useRef(false);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  useEffect(() => {
    if (!isOpen || loading) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!busyRef.current) onClose?.();
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && document.activeElement === inputRef.current) {
        e.preventDefault();
        e.stopPropagation();
        submitRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isOpen, onClose, loading]);

  if (loading) return null;
  if (!isOpen) return notice ? <div role="status" className="pm-card" style={{
    position:'fixed',bottom:'24%',left:'50%',transform:'translateX(-50%)',zIndex:11000,
    width:'max-content',maxWidth:'88vw',padding:'8px 14px',pointerEvents:'none'
  }}>{notice}</div> : null;

  return (
    <div
      data-pm-modal
      className="pm-quick-edit"
      role="dialog"
      aria-modal="true"
      aria-label="Quick edit"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && !busyRef.current) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 12500,
        background: 'rgba(2, 6, 12, 0.62)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))'
      }}
    >
      <form
        className="pm-card"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        style={{
          width: '100%',
          maxWidth: '520px',
          maxHeight: '100%',
          boxSizing: 'border-box',
          overflowY: 'auto',
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <h2 className="pm-heading" style={{ margin: 0, fontSize: '18px' }}>Quick edit</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close quick edit"
            style={{ background: 'none', border: 'none', color: 'var(--pm-text-secondary)', fontSize: '22px', cursor: 'pointer', lineHeight: 1 }}
          >
            ✕
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '13px', color: 'var(--pm-text-secondary)' }}>
          {brokerEnabled ? 'Describe your edit. New artwork and changes to the world, boss or campaign restart the run.' : offlineArtPreview
            ? 'Describe a hero, enemy or gameplay change in your own words. Changing the world, boss or campaign restarts the run.'
            : 'Describe a change to the running game. Small changes apply live; bigger ones redraw or regenerate the world.'}
        </p>

        <input
          ref={inputRef}
          type="text"
          className="pm-input"
          value={text}
          onChange={(e) => {setText(e.target.value);setMessage(null);}}
          placeholder="What would you like to change?"
          disabled={busy}
          autoComplete="off"
        />

        <PromptReferences controller={promptReferences} disabled={busy} context="quick-edit" />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {['Make it night', 'Replace the enemies with robots', 'Change this into a fire world', 'Make the player faster'].map((chip) => (
            <button key={chip} type="button" className="pm-btn pm-btn-outline" disabled={busy}
              onClick={() => { setText(chip); setMessage(null); inputRef.current?.focus(); }}
              style={{ fontSize: '12px', padding: '4px 10px' }}>
              {chip}
            </button>
          ))}
        </div>

        {message?.proposal && <button type="button" className="pm-btn pm-btn-outline" disabled={busy}
          onClick={()=>submit(message.proposal)}>Apply “{message.proposal}”</button>}
        {!message?.proposal && message?.suggestions?.length>0 && <div>
          <p>Apply just this change</p>
          {message.suggestions.map(part=><button type="button" className="pm-btn pm-btn-outline" key={part}
            disabled={busy} onClick={()=>submit(part)}>{part}</button>)}
        </div>}
        {message && (
          <p role="alert" style={{
            margin: 0,
            fontSize: '12px',
            lineHeight: 1.4,
            color: message.ok ? 'var(--pm-accent-teal)' : 'var(--pm-accent-orange)'
          }}>
            {message.ok ? '✓ ' : ''}{message.text}
          </p>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="pm-btn pm-btn-muted" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="pm-btn pm-btn-primary" disabled={busy || !text.trim()}>
            {busy ? 'Applying…' : 'Apply'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default QuickEditOverlay;
