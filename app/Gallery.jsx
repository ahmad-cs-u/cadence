import {useEffect,useRef,useState} from "react";
import {artworks} from "../lib/gallery.mjs";
import Icon from "./Icon";

export function Painting({work,onUnavailable}) {
  const [attempt,retry]=useState(0);
  if(attempt>=work.urls.length) return <small>Preview unavailable</small>;
  return <img src={work.urls[attempt]} alt={work.title} style={{objectPosition:work.position}}
    referrerPolicy="no-referrer" onError={()=>{
      if(attempt+1===work.urls.length) onUnavailable?.();
      retry(attempt+1);
    }}/>;
}

export default function Gallery({active,select}) {
  const dialog=useRef(null);
  const [preview,setPreview]=useState(null);
  useEffect(()=>{
    if(preview) dialog.current.showModal();
  },[preview]);
  return <section className="card gallery">
    <div className="between heading">
      <h2>Art gallery</h2>
      <button className="link" onClick={()=>select(null)} disabled={!active}>Restore Islamabad</button>
    </div>
    <p>Choose a public-domain artwork for your focus timer. Your session keeps running as you browse.</p>
    <div className="frames">{artworks.map(work=>
      <article key={work.id}>
        <button className="artTile" aria-pressed={active?.id===work.id} onClick={()=>select(work)}
          style={{background:work.color}} aria-label={"Use "+work.title+" as backdrop"}>
          <Painting work={work}/>
          {active?.id===work.id && <span><Icon name="check" size={16}/>Selected</span>}
        </button>
        <h3>{work.title}</h3>
        <small>{work.artist} · {work.year}</small>
        <div className="flex">
          <button className="link" onClick={()=>setPreview(work)}>View full artwork</button>
          <a className="link" href={work.source} target="_blank" rel="noreferrer">Source ↗</a>
        </div>
      </article>
    )}</div>
    <dialog className="artViewer" ref={dialog} onClose={()=>setPreview(null)} aria-label="View artwork">
      {preview && <>
        <div className="between">
          <div><h2>{preview.title}</h2><small>{preview.artist} · {preview.year}</small></div>
          <button className="round" aria-label="Close artwork" onClick={()=>dialog.current.close()}><Icon name="close"/></button>
        </div>
        <Painting work={preview}/>
        <div className="between">
          <a className="link" href={preview.source} target="_blank" rel="noreferrer">Wikimedia Commons ↗</a>
          <button className="primary" onClick={()=>{select(preview);dialog.current.close();}}>Use for focus</button>
        </div>
      </>}
    </dialog>
  </section>;
}
