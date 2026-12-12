import {useEffect,useState} from 'react';
import {Bell,X} from 'lucide-react';
import './toast.css';

export function Toast({message,onDismiss,durationMs=7000,compact=false}:{message:string;onDismiss:()=>void;durationMs?:number;compact?:boolean}){
  const [hovered,setHovered]=useState(false);
  const [focused,setFocused]=useState(false);
  const paused=focused||(!compact&&hovered);
  useEffect(()=>{
    if(!message||paused)return;
    const timer=window.setTimeout(onDismiss,durationMs);
    return()=>window.clearTimeout(timer);
  },[message,onDismiss,paused,durationMs]);
  if(!message)return null;
  return <aside className={compact?'app-toast app-toast-compact':'app-toast'} aria-label="Notifikasi"
    onMouseEnter={compact?undefined:()=>setHovered(true)} onMouseLeave={compact?undefined:()=>setHovered(false)}
    onFocus={()=>setFocused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false)}}>
    {!compact&&<span className="app-toast-icon" aria-hidden="true"><Bell size={19}/></span>}
    <div className="app-toast-content" role="status" aria-live="polite" aria-atomic="true">{!compact&&<strong>Notifikasi</strong>}<p>{message}</p></div>
    <button type="button" className="app-toast-close" aria-label="Tutup notifikasi" onClick={onDismiss}><X size={17}/></button>
  </aside>;
}
