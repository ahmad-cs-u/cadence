import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import Gallery, { Painting } from "./Gallery";
import { artworks } from "../lib/gallery.mjs";

function playMusic() {
  const audio = new AudioContext();
  const volume = audio.createGain();
  volume.gain.value = 0.13;
  volume.connect(audio.destination);
  const chords = [[146.83, 220, 277.18, 329.63], [110, 164.81, 246.94, 277.18],
    [123.47, 185, 220, 293.66], [98, 146.83, 220, 246.94]];
  let beat = 0;
  function note() {
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    const time = audio.currentTime;
    voice.frequency.value = chords[Math.floor(beat / 8) % 4][[0, 1, 2, 3, 1, 2, 3, 2][beat % 8]];
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.55, time + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 3.8);
    voice.connect(gain).connect(volume);
    voice.start();
    voice.stop(time + 4);
    beat++;
  }
  note();
  const loop = setInterval(note, 570);
  return () => {
    clearInterval(loop);
    volume.gain.setTargetAtTime(0, audio.currentTime, 0.04);
    setTimeout(() => audio.close(), 250);
  };
}

export default function Focus({ full, onFinish, resetKey }) {
  const [active,setActive]=useState(null);
  const [unavailable,setUnavailable]=useState(false);
  const choice="cadence.focus-art";
  useEffect(()=>{
    try {setActive(artworks.find(w=>w.id===localStorage.getItem(choice))??null);}
    catch { /* Preferences are optional. */ }
  },[]);
  function select(work) {
    setUnavailable(false);
    setActive(work);
    try {localStorage.setItem(choice,work?.id??"");} catch { /* Use this tab only. */ }
  }
  const [minutes, choose] = useState(25);
  const [left, setLeft] = useState(1500);
  const [end, setEnd] = useState(0);
  const stop = useRef(null);
  const [music, setMusic] = useState(false);
  const completed = useRef(0);
  const [error, setError] = useState("");
  function reset(duration) {
    choose(duration);
    setLeft(duration * 60);
    setEnd(0);
  }
  useEffect(() => () => stop.current?.(), []);
  useEffect(() => {
    reset(25);
    stop.current?.();
    stop.current = null;
    setMusic(false);
  }, [resetKey]);
  useEffect(() => {
    if (!end) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(remaining);
      if (!remaining && completed.current !== end) {
        completed.current = end;
        setEnd(0);
        onFinish(minutes);
      }
    };
    const timer = setInterval(tick, 300);
    return () => clearInterval(timer);
  }, [end, minutes, onFinish]);

  function toggleMusic() {
    try {
      if (music) { stop.current(); stop.current = null; }
      else stop.current = playMusic();
      setMusic(!music);
    } catch { setError("Audio unavailable in this browser."); }
  }
  const pad = n => String(n).padStart(2, "0");
  return <div className={"focusSpace"+(full?" stack":"")}>
    <section className={"scene " + (full ? "wide" : "")+(active&&!unavailable?" painted":"")}>
    {active && !unavailable && <Painting key={active.id} work={active} onUnavailable={()=>setUnavailable(true)}/>}
    <h2><Icon name="Focus" size={21}/>Focus room</h2>
    <div className="pills">{[15,25,50].map(n =>
      <button key={n} disabled={!!end} aria-pressed={minutes===n} onClick={()=>reset(n)}>{n} min</button>)}</div>
    <div className="time" role="timer">{pad(Math.floor(left / 60))}:{pad(left % 60)}</div>
    <div className="flex controls">
      <button className="primary" onClick={()=>{
        if (end) setEnd(0);
        else {
          const seconds = left || minutes * 60;
          setLeft(seconds);
          setEnd(Date.now() + seconds * 1000);
        }
      }}><Icon name={end?"pause":"play"} size={15}/>{end?"Pause":left && left!==minutes*60?"Resume":"Start focus"}</button>
      <button className="round" aria-label="Reset timer" title="Reset timer" onClick={()=>reset(minutes)}><Icon name="reset" size={17}/></button>
      <button className="round" aria-label="Ambient music" title="Ambient music" aria-pressed={music} onClick={toggleMusic}><Icon name={music?"sound":"mute"} size={18}/></button>
    </div>
    {error && <small>{error}</small>}
    <span className="location"><Icon name="pin" size={14}/>{active&&!unavailable?active.title:"Islamabad"}</span>
    </section>
    {full && <>
      {unavailable && <p>Artwork unavailable. Showing Islamabad until you retry or select another work.</p>}
      <Gallery active={active} select={select}/>
    </>}
  </div>;
}
