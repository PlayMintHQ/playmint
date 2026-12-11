import React, { useEffect, useRef, useState } from 'react';
import './QuickEditLoading.css';
import { brokerEnabled } from '../game/advanced/environment.js';

const stops=[[20,54],[55,28],[78,60],[39,71],[64,39],[25,32],[79,28],[48,56]];

export default function QuickEditLoading({state,onCancel}) {
  const [sparks,setSparks]=useState(0);
  const target=useRef(null);
  const back=useRef(null);
  useEffect(()=>{
    target.current?.focus({preventScroll:true});
    const key=e=>{
      if(e.key==='Escape' && !state.committed){e.preventDefault();onCancel();}
      if(e.key==='Tab'){
        e.preventDefault();
        (document.activeElement===target.current && back.current?back:target).current?.focus();
      }
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  },[onCancel,state.committed]);
  const [x,y]=stops[sparks%stops.length];
  const log=state.logs.at(-1)?.replace(/^\[[^\]]+\]\s*/,'');
  return <section data-pm-modal className="pm-edit-loading" role="dialog" aria-modal="true" aria-labelledby="pm-edit-load-title">
    <div className="pm-edit-loading-card">
      <div className="pm-edit-sky" data-gemini={brokerEnabled || undefined}>
        <span className="pm-edit-count" aria-live="polite">✦ {sparks}</span>
        <button type="button" ref={target} className="pm-edit-spark" aria-label="Collect a spark"
          style={{left:x+'%',top:y+'%'}} onClick={()=>setSparks(value=>value+1)}>✦</button>
        <span className="pm-edit-sky-caption">Catch the sparks while you wait</span>
      </div>
      <div className="pm-edit-loading-body">
        <h2 id="pm-edit-load-title">Updating your game</h2>
        <p role="status">{log}</p>
        <progress aria-label="Edit progress" max="100" value={state.progress}/>
        {!state.committed && <button type="button" ref={back} className="pm-btn pm-btn-outline" onClick={onCancel}>Cancel edit</button>}
      </div>
    </div>
  </section>;
}
