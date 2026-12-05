// Local-only reference processing. No network, persistence or model requests.
export function attachmentKind(name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (['jpg','jpeg','png','webp'].includes(ext)) return 'image';
  if (['mp3','wav'].includes(ext)) return 'audio';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'txt') return 'text';
  return null;
}

export function validateAttachmentHeader(name, bytes) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  const ascii = (pos, value) => [...value].every((c,i) => bytes[pos+i] === c.charCodeAt(0));
  const starts = (...values) => values.every((v,i) => bytes[i] === v);
  switch(ext) {
    case 'jpg': case 'jpeg': return starts(255,216,255);
    case 'png': return starts(137,80,78,71,13,10,26,10);
    case 'webp': return ascii(0,'RIFF') && ascii(8,'WEBP');
    case 'wav': return ascii(0,'RIFF') && ascii(8,'WAVE');
    case 'mp3': return ascii(0,'ID3') || (bytes.length >= 4 && bytes[0]===255 && (bytes[1]&224)===224 && (bytes[1]&24)!==8 && (bytes[1]&6)!==0);
    case 'pdf': return ascii(0,'%PDF-');
    case 'txt': return !bytes.some(n => n===0 || (n<32 && ![9,10,13].includes(n)));
    default: return false;
  }
}

export function normalizeReferenceText(text, max = 1200) {
  return String(text || '').replace(/\uFEFF/g,'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
}

export function appendReferenceText(prompt, text, max = 2400) {
  const current=String(prompt || '');
  const snippet=normalizeReferenceText(text);
  if (!snippet) return current;
  const separator=current.trim() ? '\n\nReference: ' : '';
  const room=Math.max(0,max-current.length-separator.length);
  if (!room) return current;
  return current+separator+snippet.slice(0,room);
}

export function formatQuotaReset(value) {
  if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null;
  const date=new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(date)+' UTC';
}
