import cues from './cues.json';
import {original} from './original.js';

function buffer(w,h) {
 const canvas=document.createElement('canvas');
 canvas.width=w; canvas.height=h;
 return canvas.getContext('2d');
}
function ease(x){
 const p=Math.min(1,Math.max(0,x));
 return p*p*(3-2*p);
}

// Each atlas stores the exposed paper or background, with an alpha channel
// following the printed strokes or the silhouette of the moving object.
function part(image,atlas,W,H,[mode,x,y,w,h,sy,dx,dy],index) {
 const moving=mode==='slide';
 const piece=buffer(w,h);
 piece.drawImage(atlas,0,sy,w,h,0,0,w,h);
 if(moving) {
   piece.globalCompositeOperation='source-in';
   piece.drawImage(image,-x,-y,W,H);
 }
 return (c,t)=>{
  const delay=index*.31;
  const p=ease((t-.08-delay)/1.32)-ease((t-4.85+delay*.6)/1.12);
  if(p>=1)return;
  c.save();
  c.translate(x,y);
  if(moving){
    c.drawImage(atlas,0,sy,w,h,0,0,w,h);
    c.drawImage(piece.canvas,dx*W*(1-p)/100,dy*H*(1-p)/100);
  }else{
    c.beginPath();
    if(mode==='type'){
      for(let j=0;j<7;j++){
        const k=ease(2*p-j/6);
        c.rect(j*w/7,0,w/7+.6,h*(1-k));
      }
    } else if(mode==='fold'){
      for(let j=0;j<5;j++){
        const k=ease(1.8*p-j*.2);
        c.rect(j*w/5,k*h,w/5+.4,h*(1-k));
      }
    } else {
      c.moveTo(w+1,-1);
      for(let j=0;j<=70;j++){
        const edge=1.38*p-.19+.16*(j/70-.5)+.045*Math.sin(j*.51)+.022*Math.sin(j*1.77);
        c.lineTo(w*edge,j*h/70);
      }
      c.lineTo(w+1,h+1);
    }
    c.clip();
    c.drawImage(piece.canvas,0,0);
  }
  c.restore();
 };
}

function glow(c,x,y,w,h,color){
 c.save();c.translate(x,y);c.scale(w,h);
 const g=c.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,color);g.addColorStop(1,'transparent');
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}

function accent(c,[kind,x,y,rx,ry],index,t,soft,W,H){
 const u=t*Math.PI/3;
 const p=ease((t-.24-index*.54)/(kind==='glass'?2.2:3.9));
 const strength=Math.sin(Math.PI*p);
 c.save(); c.translate(x*W/100,y*H/100);c.scale(rx*W/100,ry*H/100);
 c.globalCompositeOperation='screen';
 if(kind==='focus'){
    c.globalCompositeOperation='source-over';
    const focus=ease((t-.08)/1.7)-ease((t-4.6)/1.4);
    // Focus travels across the selected subject, keeping the frame fixed.
    c.beginPath();
    c.rect(-x/rx,-y/ry,100/rx,100/ry);
    c.moveTo(-.3+.6*focus+focus*1.4,0);
    c.ellipse(-.3+.6*focus,0,.001+1.4*focus,.001+1.3*focus,0,0,Math.PI*2);
    c.clip('evenodd');
    c.globalAlpha=.60*(1-focus);
    c.drawImage(soft,-x/rx,-y/ry,100/rx,100/ry);
 }else if(kind==='leaves'){
    c.globalCompositeOperation='multiply';
    for(let i=0;i<19;i++){
      c.save();c.translate(.88*Math.sin(i*11)+.19*Math.sin(u+i),.88*Math.cos(i*8)+.15*Math.cos(u+i));
      c.rotate(i+.4*Math.sin(u+i));glow(c,0,0,.18,.48,'#4b391f4d');c.restore();
    }
 }else if(kind==='lamp'||kind==='flame'){
    const fire=kind==='flame';
    const f=fire?.55+.23*Math.sin(u*7)+.12*Math.sin(u*19)+.09*Math.cos(u*11):strength*.86;
    c.globalAlpha=f;glow(c,0,0,1.4,1.4,'#ff9f37cf');
    if(fire)glow(c,.042*Math.cos(u*9),-.06*f,.32,.36,'#fff5b4ff');
 }else if(kind==='glint'){
    c.globalAlpha=Math.pow(strength,7);
    glow(c,0,0,1,.16,'#fffbe7');glow(c,0,0,.12,.86,'#ffffff');glow(c,0,0,.41,.41,'#fff6ce');
 }else if(kind==='sun'){
    c.globalCompositeOperation='multiply';
    glow(c,.86*Math.cos(u+index),.18,1.6,1.4,'#725a463d');
    c.globalCompositeOperation='screen';c.rotate(.42);
    glow(c,1.6*Math.sin(u+index),0,.68,1.62,'#ffe1ab61');
 }else{
    c.beginPath();c.ellipse(0,0,1,1,0,0,Math.PI*2);c.clip();
    c.globalAlpha=strength;
    c.rotate(kind==='glass'?.12:.46);
    const offset=p*2.6-1.3;
    glow(c,offset,0,.33,1.42,'#fffbe899');
    glow(c,offset+.24,0,.062,1.14,'#ffffff80');
 }
 c.restore();
}

export async function prepare(canvas,image,key,base) {
 const load=async name=>{
   const im=new Image();
   im.src=base+'/'+name+'.webp';
   await im.decode();return im;
 };
 const cue=cues[key];
 if(typeof cue==='number') return original(canvas,cue,load);
 if(!cue)throw Error('No motion cue');
 const [spec,lights]=cue;
 const [W,H,regions]=spec||[image.naturalWidth,image.naturalHeight,[]];
 const atlas=spec?await load(key):null;
 const parts=regions.map((r,i)=>part(image,atlas,W,H,r,i));
 const c=canvas.getContext('2d',{alpha:false});
 const soft=buffer(54,Math.round(54*H/W));
 soft.drawImage(image,0,0,soft.canvas.width,soft.canvas.height);
 // Extend the palette behind portrait art without cropping the product.
 const bleed=buffer(1,1);
 bleed.fillStyle='#f5f3ef';bleed.fillRect(0,0,1,1);
 bleed.drawImage(image,0,0,image.naturalWidth*.05,image.naturalHeight*.05,0,0,1,1);
 return t=>{
   t%=6;
   const w=canvas.width,h=canvas.height;
   const scale=Math.min(w/W,h/H);
   c.resetTransform();
   c.fillStyle='#f5f3ef';c.fillRect(0,0,w,h);
   if(!['N007-0','N019-0'].includes(key)){
     c.globalAlpha=.38;c.drawImage(bleed.canvas,0,0,w,h);c.globalAlpha=1;
   }
   c.save();
   c.translate((w-W*scale)*.5,(h-H*scale)*.5);
   c.scale(scale,scale);
   c.beginPath();c.rect(0,0,W,H);c.clip();
   c.fillStyle='#f5f3ef';c.fillRect(0,0,W,H);
   c.drawImage(image,0,0,W,H);
   for(const draw of parts)draw(c,t);
   lights.forEach((light,i)=>accent(c,light,i,t,soft.canvas,W,H));
   c.restore();
 };
}
