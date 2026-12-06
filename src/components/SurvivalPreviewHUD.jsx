import {useEffect,useState} from 'react';
export default function SurvivalPreviewHUD(){
  const [stats,setStats]=useState(null);
  useEffect(()=>{const listener=e=>setStats(e.detail);window.addEventListener('pm-survival-update',listener);
    return()=>window.removeEventListener('pm-survival-update',listener);},[]);
  return <div style={{position:'absolute',top:'clamp(100px, 16dvh, 132px)',left:'50%',transform:'translateX(-50%)',
    display:'flex',gap:12,alignItems:'center',whiteSpace:'nowrap',pointerEvents:'none',padding:'8px 12px',
    border:'1px solid #65e5aa66',background:'#061c1be8',borderRadius:10,color:'#f2fff8',fontSize:12,fontWeight:700,zIndex:3}}>
    <span style={{color:'#7cf1c2'}}>SURVIVAL LAB</span>{stats&&<><span>TIME {stats.seconds}s</span>
      <span style={{color:'#ff8484'}}>HP {stats.health}/{stats.maxHealth}</span><span>GEMS {stats.supplies}</span></>}
  </div>;
}
