"use client";

import { useEffect, useRef } from "react";
import { caseMovie, selectedCases, stillOnly } from "./revision";

type Player = { score: number; update: (active: boolean) => void };
const visible = new Set<Player>();
function schedule() {
 const limit = window.innerWidth < 768 ? 1 : 2;
 const playing = [...visible].sort((a,b)=>b.score-a.score).slice(0,limit);
 for(const player of visible) player.update(!document.hidden && playing.includes(player));
}

type MotionProps = { id: string; hero?: boolean };

export function CaseMotion(props: MotionProps) {
  return selectedCases.has(props.id) && !stillOnly.has(props.id) ? <ActiveCaseMotion {...props} /> : null;
}

function ActiveCaseMotion({id,hero=false}: MotionProps) {
 const ref=useRef<HTMLVideoElement>(null);
 const key=id+(hero?"-1":"-0");
 useEffect(()=>{
   const video=ref.current;
   const holder=video?.parentElement;
   if(!video || !holder || !window.IntersectionObserver) return;
   const movie=video;
   const reduce=matchMedia("(prefers-reduced-motion: reduce)");
   const connection=(navigator as Navigator & {connection?: EventTarget & {saveData?: boolean}}).connection;
   const source=caseMovie(id, hero);
   let active=false, ratio=0, hover=false;
   let release: number | undefined;
   function reveal() {
     if(active && !movie.paused && movie.readyState >= 2) movie.hidden=false;
   }
   function fallback() {
     movie.hidden=true;
   }
   movie.addEventListener('playing',reveal);
   movie.addEventListener('error',fallback);
   const player: Player={score:0,update(next){
     if(active===next)return;
     active=next;
     window.clearTimeout(release);
     if(!next){
       movie.pause();
       movie.hidden=true;
       release=window.setTimeout(()=>{
         movie.removeAttribute('src');
         movie.load();
       },15000);
       return;
     }
     if(!movie.hasAttribute('src')) movie.src=source;
     movie.muted=true;
     void movie.play().then(reveal,()=>{if(movie.paused)fallback()});
   }};
   function sync(){
     player.score=ratio+(hover?2:0);
     if(ratio>.08 && !reduce.matches && !connection?.saveData) visible.add(player);
     else {visible.delete(player);player.update(false);}
     schedule();
   }
   const enter=()=>{hover=true;sync();}, leave=()=>{hover=false;sync();};
   // A sticky hero can be covered by the article while still intersecting.
   const io=new IntersectionObserver(entries=>{
     ratio=entries[entries.length-1].intersectionRatio;sync();
   },{threshold:[0,.09,.25,.5,.75,.95,1]});
   let stopTracking: (()=>void) | undefined;
   if(hero){
     const paper=holder.closest("figure")?.nextElementSibling;
     if(paper){
       const check=()=>{ratio=Math.min(1,Math.max(0,paper.getBoundingClientRect().top/holder.clientHeight));sync();};
       window.addEventListener("scroll",check,{passive:true});
       window.addEventListener("resize",check);
       check();
       stopTracking=()=>{window.removeEventListener("scroll",check);window.removeEventListener("resize",check);};
     }else io.observe(holder);
   }else io.observe(holder);
   holder.addEventListener("pointerenter",enter);
   holder.addEventListener("pointerleave",leave);
   document.addEventListener("visibilitychange",schedule);
   reduce.addEventListener("change",sync);
   connection?.addEventListener("change",sync);
   return ()=>{
     io.disconnect();
     movie.removeEventListener('playing',reveal);
     movie.removeEventListener('error',fallback);
     stopTracking?.();
     holder.removeEventListener("pointerenter",enter);
     holder.removeEventListener("pointerleave",leave);
     document.removeEventListener("visibilitychange",schedule);
     reduce.removeEventListener("change",sync);
     connection?.removeEventListener("change",sync);
     visible.delete(player);player.update(false);
     window.clearTimeout(release);
     movie.removeAttribute("src");movie.load();schedule();
   };
 },[key,id,hero]);
 return <video data-motion={key} ref={ref} muted playsInline loop preload="none" aria-hidden="true" hidden />;
}
