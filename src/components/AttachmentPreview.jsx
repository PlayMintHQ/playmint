import { useRef, useState } from 'react';
import { attachmentIssue } from '../game/commercialPreview.js';

// Fixture-only local selection prototype. Files never enter a prompt, cache,
// provider request, storage bucket or saved game. No upload is performed.
export default function AttachmentPreview() {
  const [files, setFiles] = useState([]);
  const [notice, setNotice] = useState('');
  const inputRef = useRef(null);
  function select(event) {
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
    <details className="pm-beta-mode-guide">
      <summary>Attach reference files — prototype</summary>
      <p>Local selection only. Images, audio and documents are not uploaded or used for game generation yet.</p>
      <input ref={inputRef} type="file" multiple
        aria-label="Select reference files" accept=".jpg,.jpeg,.png,.webp,.mp3,.wav,.pdf,.txt"
        onChange={select} hidden />
      <button type="button" className="pm-btn pm-btn-muted" onClick={() => inputRef.current?.click()}>＋ Add files</button>
      <small> JPG, PNG, WebP, MP3, WAV, PDF, TXT · 3 files · 10 MiB per file · 20 MiB total (prototype limits)</small>
      {files.length > 0 && <ul className="pm-attachment-list">{files.map((file,index) => (
        <li key={file.name + ':' + file.lastModified + ':' + index}>
          <span>{file.name} ({Math.ceil(file.size/1024)} KiB)</span>
          <button type="button" className="pm-btn pm-btn-muted" aria-label={'Remove ' + file.name}
            onClick={() => {setFiles(prev => prev.filter((_,i)=>i!==index)); setNotice('');}}>Remove</button>
        </li>
      ))}</ul>}
      {notice && <p role="status">{notice}</p>}
      {files.length>0 && <p role="status">Generate still uses only the typed prompt. Remove files when finished reviewing this prototype.</p>}
    </details>
  );
}
