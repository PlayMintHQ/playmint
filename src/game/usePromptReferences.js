import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/authContext.js';
import { analysePromptReferences, getReferenceAccess, REFERENCE_LIMITS, validateReferenceFile } from './referenceFiles.js';

export function usePromptReferences({ active = true } = {}) {
  const { user, status: authStatus, openSignIn } = useAuth();
  const [access, setAccess] = useState({ state: 'loading', eligible: false, limits: REFERENCE_LIMITS });
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const itemsRef = useRef([]);
  const abortRef = useRef(null);
  const busyRef = useRef(false);
  const selectionEpoch = useRef(0);

  const clear = () => {
    selectionEpoch.current += 1;
    for (const item of itemsRef.current) if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    itemsRef.current = [];
    setItems([]);
    setError('');
  };

  useEffect(() => {
    clear();
    abortRef.current?.abort();
    busyRef.current = false;
    setBusy(false);
  }, [user?.id]);

  useEffect(() => {
    if (!active || authStatus === 'loading') return;
    const controller = new AbortController();
    setAccess({ state: 'loading', eligible: false, limits: REFERENCE_LIMITS });
    getReferenceAccess({ signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setAccess(result);
    }).catch(() => {
      if (!controller.signal.aborted) setAccess({ state: 'coming-soon', eligible: false, limits: REFERENCE_LIMITS,
        message: 'Les références ne sont pas disponibles pour le moment.' });
    });
    return () => controller.abort();
  }, [active, authStatus, user?.id]);

  useEffect(() => () => {
    selectionEpoch.current += 1;
    abortRef.current?.abort();
    for (const item of itemsRef.current) if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  }, []);

  const addFiles = async files => {
    if (access.state !== 'ready' || !access.eligible || busyRef.current) return;
    const epoch = selectionEpoch.current;
    const initial = itemsRef.current;
    const next = [...initial];
    const discardRead = () => {
      for (const item of next) if (!initial.includes(item) && item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    };
    let issue = '';
    for (const file of Array.from(files || [])) {
      try {
        const info = validateReferenceFile(file, next, access.limits);
        if (info.extension === 'txt' || info.extension === 'md') {
          const text = await file.text();
          if (epoch !== selectionEpoch.current) { discardRead(); return; }
          if (text.length > access.limits.maxTextChars) throw new Error(`Ce document dépasse ${access.limits.maxTextChars.toLocaleString('fr-FR')} caractères. Choisissez un extrait plus court.`);
          if (!text.trim()) throw new Error('Ce document ne contient pas de texte.');
        }
        next.push({ id: crypto.randomUUID(), file, ...info,
          role: info.kind === 'image' ? 'style' : 'rules',
          previewUrl: info.kind === 'image' ? URL.createObjectURL(file) : null });
      } catch (err) { issue = err.message; }
    }
    if (epoch !== selectionEpoch.current) { discardRead(); return; }
    itemsRef.current = next;
    setItems(next);
    setError(issue);
  };

  const remove = id => {
    if (busyRef.current) return;
    selectionEpoch.current += 1;
    const removed = itemsRef.current.find(item => item.id === id);
    if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
    itemsRef.current = itemsRef.current.filter(item => item.id !== id);
    setItems(itemsRef.current);
    setError('');
  };

  const setRole = (id, role) => {
    if (busyRef.current || !['player', 'environment', 'style', 'rules'].includes(role)) return;
    itemsRef.current = itemsRef.current.map(item => item.id === id && item.kind === 'image' ? { ...item, role } : item);
    setItems(itemsRef.current);
  };

  const prepare = async options => {
    if (!itemsRef.current.length) return { prompt: options.prompt };
    if (access.state !== 'ready' || !access.eligible) throw new Error('Les références ne sont pas disponibles pour ce compte.');
    if (busyRef.current) throw new Error('L’analyse des références est déjà en cours.');
    busyRef.current = true;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    abortRef.current = controller;
    try { return await analysePromptReferences(itemsRef.current, { ...options, signal: controller.signal }); }
    catch (err) {
      if (!controller.signal.aborted) setError(err.message);
      throw err;
    } finally {
      if (abortRef.current === controller) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  };

  return { access, items, error, busy, addFiles, remove, setRole, prepare, clear, authStatus, openSignIn };
}
