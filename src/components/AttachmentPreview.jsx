import { useEffect, useRef, useState } from 'react';
import { attachmentIssue } from '../game/commercialPreview.js';
import { attachmentKind, validateAttachmentHeader, normalizeReferenceText } from '../game/localAttachment.js';

// All processing stays in this component. Object URLs are revoked on removal
// and unmount. An explicit copy inserts a bounded plain-text excerpt only.
function MediaPreview({ file, kind }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => {
      if (kind === 'audio') element.pause();
      element.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [file, kind]);
  return kind === 'image'
    ? <img ref={ref} className="pm-attachment-image" alt={'Local preview of ' + file.name} />
    : <audio ref={ref} className="pm-attachment-audio" controls preload="metadata" aria-label={'Listen to ' + file.name} />;
}

function FileReview({ file, disabled, onInsertText, onRemove }) {
  const kind = attachmentKind(file.name);
  const [review, setReview] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function inspect() {
      try {
        const bytes = new Uint8Array(await file.slice(0, kind === 'text' ? 8192 : 32).arrayBuffer());
        if (!validateAttachmentHeader(file.name, bytes)) throw new Error('File content does not match the selected format.');
        let excerpt = '';
        if (kind === 'text') {
          // Streaming decoding tolerates a UTF-8 character cut by the byte limit.
          const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes, {stream: file.size > bytes.length});
          excerpt = normalizeReferenceText(decoded);
          if (!excerpt) throw new Error('This text file has no usable text excerpt.');
        }
        if (!cancelled) setReview({ ok: true, excerpt });
      } catch {
        if (!cancelled) setReview({ ok: false });
      }
    }
    inspect();
    return () => { cancelled = true; };
  }, [file, kind]);
  return (
    <li className="pm-attachment-review">
      <div className="pm-attachment-row">
        <span>{file.name} ({Math.ceil(file.size/1024)} KiB)</span>
        <button type="button" className="pm-btn pm-btn-muted" aria-label={'Remove ' + file.name} disabled={disabled} onClick={onRemove}>Remove</button>
      </div>
      {!review && <small role="status">Checking local file…</small>}
      {review && !review.ok && <small role="status">Cannot preview this file: invalid, unreadable or unsupported content.</small>}
      {review?.ok && (kind === 'image' || kind === 'audio') && <MediaPreview file={file} kind={kind} />}
      {review?.ok && kind === 'pdf' && <small>PDF detected. Document extraction is not available in this preview.</small>}
      {review?.ok && kind === 'text' && (
        <div className="pm-attachment-text">
          <p>{review.excerpt}</p>
          <small>Up to 1,200 characters from the beginning of the file. Only copy text you are comfortable including in a game prompt.</small>
          {onInsertText && <button type="button" className="pm-btn pm-btn-muted" disabled={disabled || copied}
            onClick={() => { onInsertText(review.excerpt); setCopied(true); }}>{copied ? 'Excerpt added' : 'Add excerpt to prompt'}</button>}
        </div>
      )}
    </li>
  );
}

export default function AttachmentPreview({ disabled = false, surface = 'creator', onInsertText }) {
  const [files, setFiles] = useState([]);
  const [notice, setNotice] = useState('');
  const inputRef = useRef(null);
  function select(event) {
    if (disabled) { event.target.value = ''; return; }
    const next = [...files];
    const rejected = [];
    for (const file of Array.from(event.target.files || [])) {
      if (next.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) continue;
      const issue = attachmentIssue(file, next);
      if (issue) rejected.push(file.name + ': ' + issue);
      else next.push(file);
    }
    setFiles(next);
    setNotice(rejected.join(' '));
    event.target.value = '';
  }
  return (
    <section className="pm-attachment-preview" aria-label="Reference attachments" data-testid={'attachment-preview-' + surface}>
      <input ref={inputRef} type="file" multiple disabled={disabled}
        aria-label="Select reference files" accept=".jpg,.jpeg,.png,.webp,.mp3,.wav,.pdf,.txt"
        onChange={select} hidden />
      <button type="button" className="pm-btn pm-btn-muted pm-attachment-add" disabled={disabled} onClick={() => inputRef.current?.click()}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l10.61-10.61a4 4 0 0 1 5.66 5.66L9.41 17.41a2 2 0 0 1-2.83-2.83l9.9-9.9" />
        </svg>
        Attach files
      </button>
      <small>Local previews only. Images, audio and PDFs are not included in game generation. TXT excerpts can be copied into the editable prompt.</small>
      <small>JPG, PNG, WebP, MP3, WAV, PDF, TXT · 3 files · 10 MiB per file · 20 MiB total.</small>
      {files.length > 0 && <ul className="pm-attachment-list">{files.map((file) => (
        <FileReview key={file.name + ':' + file.size + ':' + file.lastModified} file={file} disabled={disabled}
          onInsertText={onInsertText} onRemove={() => {setFiles(prev => prev.filter(f=>f!==file)); setNotice('');}} />
      ))}</ul>}
      {notice && <p role="status">{notice}</p>}
      {files.length>0 && <p role="status">{surface === 'quick-edit' ? 'Apply uses only the editable prompt.' : 'Generate uses only the editable prompt.'} Attached files are not uploaded or saved.</p>}
    </section>
  );
}
