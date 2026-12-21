"use client";

import { useEffect, useRef } from "react";
import { assetPath } from "@/lib/site-path";

type Player = { score: number; update: (active: boolean) => void };
const visible = new Set<Player>();
function schedule() {
 const limit = window.innerWidth < 768 ? 1 : 2;
 const playing = [...visible].sort((a,b)=>b.score-a.score).slice(0,limit);
 for(const player of visible) player.update(!document.hidden && playing.includes(player));
}

export function CaseMotion({id,hero=false}:{id:string;hero?:boolean}) {
 const ref=useRef<HTMLCanvasElement>(null);
 const key=id+(hero?"-1":"-0");
 useEffect(()=>{
   const canvas=ref.current;
   const holder=canvas?.parentElement;
   const image=holder?.querySelector("img");
   if(!canvas || !holder || !image || !window.IntersectionObserver) return;
   const reduce=matchMedia("(prefers-reduced-motion: reduce)");
   const connection=(navigator as Navigator & {connection?: EventTarget & {saveData?: boolean}}).connection;
   let frame=0, generation=0, active=false, ratio=0, hover=false, elapsed=0;
   const resize=()=>{
      const w=holder.clientWidth, h=holder.clientHeight;
      if(!w||!h)return;
      const scale=Math.min(devicePixelRatio,2,(hero?1920:1240)/Math.max(w,h));
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
   };
   const ro=new ResizeObserver(resize);
   const player: Player={score:0,update(next){
     if(active===next)return;
     active=next;
     const version=++generation;
     if(!next){
       cancelAnimationFrame(frame);
       ro.disconnect();
       canvas.hidden=true;
       canvas.width=canvas.height=1;
       return;
     }
     async function start(target:HTMLCanvasElement,poster:HTMLImageElement){
       const [{prepare}]=await Promise.all([import("./render.js"),poster.decode()]);
       if(version!==generation)return;
       const draw=await prepare(target,poster,key,assetPath("/motion/v1"));
       if(version!==generation)return;
       resize();ro.observe(holder!);
       let last=performance.now()-40;
       function tick(now:number){
         if(version!==generation)return;
         if(now-last>=32){
           elapsed=(elapsed+Math.min(90,now-last)/1000)%6;
           last=now;
           try { draw(elapsed); target.hidden=false; } catch { player.update(false);return; }
         }
         frame=requestAnimationFrame(tick);
       }
       tick(performance.now());
     }
     start(canvas,image).catch(()=>{if(version===generation)player.update(false);});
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
     io.disconnect();ro.disconnect();
     stopTracking?.();
     holder.removeEventListener("pointerenter",enter);
     holder.removeEventListener("pointerleave",leave);
     document.removeEventListener("visibilitychange",schedule);
     reduce.removeEventListener("change",sync);
     connection?.removeEventListener("change",sync);
     visible.delete(player);player.update(false);schedule();
   };
 },[key,hero]);
 return <canvas data-motion={key} ref={ref} aria-hidden="true" hidden />;
}
