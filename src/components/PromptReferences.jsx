import React, { useId, useRef, useState } from 'react';
import { REFERENCE_ACCEPT } from '../game/referenceFiles.js';
import './PromptReferences.css';

const Paperclip = () => <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m21 11-8.5 8.5a6 6 0 0 1-8.5-8.5L13 2.5a4 4 0 0 1 5.7 5.7l-8.5 8.5a2 2 0 0 1-2.9-2.9l8-8" /></svg>;
const Lock = () => <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>;

export default function PromptReferences({ controller, disabled = false, context = 'create' }) {
  const { access, items, error, busy, addFiles, remove, setRole, authStatus, openSignIn } = controller;
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef(null);
  const helpId = useId();
  const ready = access.state === 'ready' && access.eligible;
  const unavailable = access.state === 'coming-soon';
  const loading = access.state === 'loading';
  const locked = !ready && !unavailable && !loading;
  const inactive = disabled || busy;
  const label = loading ? 'Vérification…' : unavailable ? 'Bientôt disponible' : locked ? 'Dès Founder' : 'Ajouter une référence';
  const maxImageMo = access.limits.maxImageBytes / 1048576;
  const maxDocMo = access.limits.maxDocumentBytes / 1048576;

  return <div className="pm-prompt-references" data-testid={`prompt-references-${context}`}>
    <button type="button" className={`pm-reference-attach ${ready ? '' : 'pm-reference-inactive'}`}
      disabled={inactive} aria-label={`Joindre une référence — ${label}`} aria-describedby={helpId}
      aria-expanded={expanded || items.length > 0} onClick={() => {
        setExpanded(true);
        if (ready) inputRef.current?.click();
      }}>
      <Paperclip /><span>Références</span>{locked && <Lock />}<small>{label}</small>
    </button>
    {ready && <input ref={inputRef} type="file" accept={REFERENCE_ACCEPT} multiple hidden
      aria-label="Sélectionner des références" disabled={inactive} onChange={event => {
        addFiles(event.target.files);
        event.target.value = '';
      }} />}
    <div id={helpId} className="pm-reference-help" hidden={!expanded && !items.length && !error && !busy}>
      {loading ? <p role="status">Vérification de la disponibilité des références…</p> : unavailable ?
        <p>Les références seront bientôt disponibles. Aucun abonnement ne les débloque pour le moment.</p> : locked ?
          <><p>Les images d’inspiration et documents sont réservés aux comptes Founder, Creator et Premium.</p>
            {authStatus === 'guest' && <button type="button" className="pm-reference-signin" onClick={openSignIn}>Se connecter à son compte</button>}</> :
          <><p>Une image JPG, PNG ou WebP ({maxImageMo} Mo max.) et un document TXT, MD ou PDF ({maxDocMo} Mo max.). PDF : {access.limits.maxPdfPages} pages maximum ; texte : {access.limits.maxTextChars.toLocaleString('fr-FR')} caractères.</p>
            <p>Choisissez des fichiers que vous pouvez utiliser. Ils seront envoyés pour analyse seulement au lancement de votre demande et ne seront pas ajoutés au lien de partage.</p></>}
    </div>
    {items.length > 0 && <ul className="pm-reference-list" aria-label="Références sélectionnées">
      {items.map(item => <li key={item.id} className="pm-reference-file">
        {item.previewUrl ? <img src={item.previewUrl} alt={`Aperçu de ${item.file.name}`} /> : <span className="pm-reference-doc" aria-hidden="true">{item.extension.toUpperCase()}</span>}
        <div className="pm-reference-file-copy"><strong title={item.file.name}>{item.file.name}</strong>
          <small>{Math.ceil(item.file.size / 1024)} Ko · sélectionné</small>
          {item.kind === 'image' ? <label>Inspiration pour <select aria-label={`Usage de ${item.file.name}`} value={item.role} disabled={inactive} onChange={event => setRole(item.id, event.target.value)}>
            <option value="style">Style visuel</option><option value="player">Personnage</option><option value="environment">Décor</option>
          </select></label> : <small>Scénario ou règles · analyse au lancement</small>}
        </div>
        <button type="button" className="pm-reference-remove" aria-label={`Retirer ${item.file.name}`} disabled={inactive} onClick={() => remove(item.id)}>×</button>
      </li>)}
    </ul>}
    {items.length > 0 && !busy && <p className="pm-reference-note">{context !== 'create' ? 'Ces références accompagneront votre modification.' : 'Ces références s’utilisent avec Generate. Quick Start ouvre uniquement une partie déjà créée.'}</p>}
    {busy && <p className="pm-reference-note" role="status">Analyse des références… Votre demande est conservée.</p>}
    {error && <p className="pm-reference-error" role="alert">{error}</p>}
  </div>;
}
