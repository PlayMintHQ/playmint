import { useRef, useState } from 'react';
import { attachmentIssue } from '../game/commercialPreview.js';

// Fixture-only local selection prototype. Files never enter a prompt, cache,
// provider request, storage bucket or saved game. No upload is performed.
export default function AttachmentPreview({ disabled = false, surface = 'creator' }) {
  const [files, setFiles] = useState([]);
  const [notice, setNotice] = useState('');
  const inputRef = useRef(null);
  function select(event) {
    if (disabled) { event.target.value = ''; return; }
    const next = [...files];
    const rejected = [];
    for (const file of Array.from(event.target.files || [])) {
      const issue = attachmentIssue(file, next);
      if (issue) rejected.push(file.name + ': ' + issue);
      else if (!next.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) next.push(file);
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
      <small>Prototype: local selection only. Files are not uploaded or used in the game yet.</small>
      <small>JPG, PNG, WebP, MP3, WAV, PDF, TXT · 3 files · 10 MiB per file · 20 MiB total.</small>
      {files.length > 0 && <ul className="pm-attachment-list">{files.map((file,index) => (
        <li key={file.name + ':' + file.lastModified + ':' + index}>
          <span>{file.name} ({Math.ceil(file.size/1024)} KiB)</span>
          <button type="button" className="pm-btn pm-btn-muted" aria-label={'Remove ' + file.name} disabled={disabled}
            onClick={() => {setFiles(prev => prev.filter((_,i)=>i!==index)); setNotice('');}}>Remove</button>
        </li>
      ))}</ul>}
      {notice && <p role="status">{notice}</p>}
      {files.length>0 && <p role="status">{surface === 'quick-edit' ? 'Apply uses only the typed prompt.' : 'Generate uses only the typed prompt.'} Remove files when finished reviewing this prototype.</p>}
    </section>
  );
}
