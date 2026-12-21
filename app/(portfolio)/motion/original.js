// Approved six-second compositions. Keep mutable drawing state local to one canvas.
const dependencies = [
 'floor p0 p1 p2 p3 p4 p5 pack',
 'title fruit0 fruit1',
 'shopblank shop flower coconut bloom paint',
 'shop board wash bloom paint',
 'paper tea letter blank paint',
 'paper tea letter blank paint phone list2 hand order'
];
export async function original(canvas,id,load) {
const imgs={};
await Promise.all(dependencies[id].split(' ').map(async name=>{imgs[name]=await load(name)}));
const clamp=v=>Math.max(0,Math.min(1,v)),lerp=(a,b,x)=>a+(b-a)*x,seg=(t,a,b)=>clamp((t-a)/(b-a)),ease=x=>x*x*(3-2*x),E=(t,a,b)=>ease(seg(t,a,b)),win=(t,a,b,c,d)=>E(t,a,b)-E(t,c,d),out=x=>1-(1-x)**4,PI=Math.PI;
const fields={},buf=document.createElement('canvas'),bc=buf.getContext('2d',{willReadFrequently:true});
function readMap(n){const im=imgs[n];buf.width=im.width;buf.height=im.height;bc.drawImage(im,0,0);fields[n]=bc.getImageData(0,0,im.width,im.height)}
let c;
function saved(f){c.save();f();c.restore()}
function clip(x,y,w,h,f,r=0){saved(()=>{c.beginPath();if(r)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);c.clip();f()})}
function opacity(a,f){if(a>0)saved(()=>{c.globalAlpha*=clamp(a);f()})}
function pic(n,...args){c.drawImage(imgs[n],...args)}
function part(n,s,x,y,w,h,dx=x,dy=y,dw=w,dh=h){pic(n,x*s,y*s,w*s,h*s,dx,dy,dw,dh)}
function ink(name,field,p,x,y,w,h,s=0,grain=.12){
 if(p<=0)return;
 if(p>=1){if(s)part(name,s,x,y,w,h);else pic(name,x,y,w,h);return}
 const a=fields[field],width=a.width,height=a.height;
 buf.width=width;buf.height=height;
 const d=bc.createImageData(width,height),m=a.data,px=d.data,threshold=(p*(1+grain)-grain*.5)*255,k=1/grain;
 for(let i=0;i<px.length;i+=4)px[i+3]=(threshold-m[i])*k+127;
 bc.putImageData(d,0,0); bc.globalCompositeOperation='source-in';
 if(s)bc.drawImage(imgs[name],x*s,y*s,w*s,h*s,0,0,width,height);else bc.drawImage(imgs[name],0,0,width,height);
 c.drawImage(buf,x,y,w,h)
}
function juice(t){
 const slide=(a,b,dx,dy,idx)=>{
 let q=1-out(seg(t,a,a+.89))+seg(t,b,b+.64)**3;
 if(q>=1)return;
 saved(()=>{c.translate(q*dx,q*dy);c.shadowColor='rgba(42,0,4,.32)';c.shadowOffsetX=-9;c.shadowOffsetY=7;c.shadowBlur=8;for(let i of idx)pic('p'+i,0,0,900,675)})};
 pic('floor',0,0,900,675);
 slide(.18,5.31,-490,66,[0,2]);slide(.52,5.12,510,-65,[1,3]);
 slide(.92,4.80,290,69,[5]);slide(1.07,4.58,-735,222,[4]);
 opacity(win(t,1.27,1.92,4.21,4.63),()=>pic('pack',0,0,900,675));
 // A travelling glint on the actual two metal lids.
 for(let [x,y,r,a] of [[240,402,60,1.83],[719,265,56,2.26]]){
 const v=seg(t,a,a+.58);if(!v||v===1)continue;
 saved(()=>{c.beginPath();c.ellipse(x,y,r,r*.591,-.07,0,PI*2);c.clip();c.translate(x-r*1.6+v*r*3.2,y);c.rotate(.35);const g=c.createLinearGradient(-18,0,18,0);g.addColorStop(0,'#ffffff00');g.addColorStop(.55,'#fffbd4a6');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(-18,-75,36,150)})}
}
function zhero(t){
 c.fillStyle='#d22d2b';c.fillRect(0,0,960,587);
 part('title',2,0,482,960,105);
 c.fillStyle='#5cc3e4';c.fillRect(462,492,470,70)
 for(let j=0;j<24;j++){
 let x=471+j*18.68,phase=t-j*.023,h=win(phase,0,.35,5.07,5.45);
 let b=Math.sin(PI*seg(phase,2.68,3.08));
 if(h>0)part('title',2,x,504,16,49,x,548-44*h-b*17,16,49*h+17*b)
 }
 // Packaging colour inventories, revealed in alternating vertical strips.
 for(let j=0;j<16;j++){
 let f=win(t,.022*j,.31+.022*j,.92+.021*j,1.39+.021*j);
 if(f<=0)continue;
 const x=j*60;c.fillStyle=t<.86?'#62c2e6':'#b5cc41';c.fillRect(x,j%2?482*(1-f):0,60.8,482*f);
 }
 const logo=t<.86?'fruit0':'fruit1',q=win(t,.26,.58,1.09,1.46);
 if(q>0)saved(()=>{c.translate(480,238);c.rotate(-.08*(1-q));const w=258*q;pic(logo,-w/2,-w/2*imgs[logo].height/imgs[logo].width,w,w*imgs[logo].height/imgs[logo].width)});
 const line=(x,y,w,h,a,b)=>{let q=out(seg(t,a,a+.56))-seg(t,b,b+.35)**3;if(q>0)clip(x,y,w,h,()=>part('title',2,x,y,w,h,x,y+(1-q)*(h+1)))};
 for(let [j,x] of [259,329,398,463,526,578,639].entries()){
 const right=[329,398,463,526,578,639,704][j];line(x,190,right-x,77,1.41+j*.057,5.23+j*.045)}
 line(331,275,309,41,1.86,5.12);line(331,319,309,29,1.99,5.01);
 for(let j=0;j<3;j++)line([330,440,545][j],355,98,35,2.16+.105*j,4.74+j*.073);
 if(t>2.88&&t<4.68)part('title',2,0,0,960,482)
}
function store(t){
 pic('shopblank',0,0,900,600);
 for(let j=0;j<7;j++){
 const x=[413,449,482,515,548,577,605,632],w=x[j+1]-x[j];
 let k=win(t,.12+j*.15,.62+j*.15,4.85+.08*(6-j),5.34+.08*(6-j));
 clip(x[j],206,w,49,()=>part('shop',2,x[j],206,w,49,x[j],206+49*(1-k)))
 }
 // The print grows on the two unprinted sections of the façade.
 for(const [u,v,w,h,a,side] of [[113,125,203,231,.12,1]]){
 let q=win(t,a,a+1.92,4.05+(side>0?.36:0),5.73+(side>0?.22:0))
 if(q<=0)continue;
 saved(()=>{c.translate(u+(side<0?w:0),v+h);c.scale(side,1);c.rotate(.025*Math.sin(PI*t-.6*a)*q);
 c.globalCompositeOperation='multiply';ink('flower','bloom',q,0,-h,w,h,0,.105)})}
 saved(()=>{c.globalCompositeOperation='multiply';
 let q=win(t,.72,2.24,4.22,5.42);
 c.translate(696,310);c.scale(1.71,1.71);c.translate(-1023,-423);
 ink('coconut','paint',q,1023,423,109,111,0,.09) });
 opacity(.47*win(t,1,2,4.25,5.2),()=>{c.globalCompositeOperation='screen';const g=c.createRadialGradient(445,399,9,445,399,200);g.addColorStop(0,'#ffcb78a6');g.addColorStop(1,'#f4bc5600');c.fillStyle=g;c.fillRect(370,260,260,278)})
}
function chun(t){
 pic('shop',0,0,1200,800);
 // Unfold the photographic construction hoarding along its existing edge.
 for(let j=0;j<6;j++){
 let x=329+j*140.67,delay=(5-j)*.095,k=win(t,.04+delay,.32+delay,5.02+j*.095,5.32+j*.095);
 if(k<=0)continue;
 let w=140.67;clip(x+w*(1-k),0,w*k+1.2,800,()=>{
 part('wash',1.5,x,0,w+.8,800);
 if(k<1){let g=c.createLinearGradient(x,0,x+w,0);g.addColorStop(0,'rgba(25,41,46,'+(.4*(1-k))+')');g.addColorStop(1,'rgba(25,41,46,0)');c.fillStyle=g;c.fillRect(x,147,w,625)}
 }) }
 const f=win(t,.74,2.63,4.24,5.02);
 if(f>0)ink('board','bloom',f,341,352,326,388,1.5,.068);
 for(let j=0;j<8;j++){
 const row=j>>2,col=j%4,x=[663,778,904,1021,1139],y=row?537:386,dt=.143*j;
 const a=win(t,1.18+dt,2.24+dt,4.04+(7-j)*.07,4.80+(7-j)*.07);
 if(a>0)ink('board','paint',a,x[col],y,x[col+1]-x[col]+.4,row?137:151,1.5,.09);
 }
 if(t>3.26&&t<4.03)pic('board',0,0,1200,800)
}
function tea(t){
 pic('paper',0,0,1000,667);
 const green=win(t,.04,1.58,4.86,5.93)
 ink('blank','paint',green,335,257,293,369,1.44,.13);
 for(let j=0;j<2;j++){
 const k=win(t,.65+.97*j,2.15+.97*j,4.58-.21*j,5.49-.21*j);
 if(!k)continue;
 saved(()=>{c.translate(342,242+j*66);c.transform(1,.194,0,1,0,0);
 const mx=215*k;
 clip(-4,-5,mx,72,()=>{c.transform(1,-.194,0,1,0,0);pic('letter',-342,-242-j*66,1000,667)})})}
 if(t>=3.16&&t<4.36)pic('tea',0,0,1000,667);
}
function phone(t){
 pic('phone',0,0,602,700);
 clip(183.3,80.6,235.6,513.3,()=>{
 const shift=win(t,.02,.88,5.25,5.97)*102-102;
 clip(183,311,236,269,()=>{
  part('phone',2,183,420,236,105,183,206-shift);
  part('phone',2,183,311,236,284,183,311-shift);
 });
 // Brand card expands from the actual listing thumbnail. The source platform is never changed.
 const a=win(t,1.34,2.17,4.29,5.14);
 if(a>0){
  const x=lerp(190,183,a),y=lerp(313,104,a),w=lerp(54,236,a),h=lerp(55,492,a);
  clip(x,y,w,h,()=>{
   c.fillStyle='#fff';c.fillRect(x,y,w,h);
   const sz=lerp(54,236,a);
   const cy=lerp(341,333,a);
   if(a<1)part('phone',2,190,313,54,55,x,cy-sz/2,sz,sz);
   opacity(E(a,.15,.94),()=>{
    c.fillStyle='#fff';c.fillRect(x,y,w,h);
    saved(()=>{ c.translate(x+w*.5,cy);const scale=w/454;c.scale(scale,scale);c.translate(-518,-344);tea(Math.max(0,(t-1.15)*1.32)) })
   });
  },5*(1-a));if(a>.98)part('list2',2,183,581,236,13,183,581,237,13)
 }
 },39);
}
const scenes=[juice,zhero,store,chun,tea,phone],dims=[[900,675],[960,587],[900,600],[1200,800],[1000,667],[602,700]],still=['pack','title','shop','board','tea','phone'];

function draw(canvas,id,time,ratio,orig=false,width=1280){
 let [w,h]=dims[id];let height=Math.round(width/ratio);
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
 c=canvas.getContext('2d',{alpha:false,willReadFrequently:id===5});c.resetTransform();c.fillStyle=['#b82b25','#d22d2b','#efeff1','#efeff1','#fff','#fff'][id];c.fillRect(0,0,width,height);
 let scale=Math.max(width/w,height/h);
 if(id===5)scale=height/610;
 if(id===4)scale=Math.min(scale,height/621);
 if(id===2)scale=width/w;
 if(id===0)scale=Math.min(width/w,height/655);
 if(id===1)scale=ratio<1.4?width/w:height/587;
 if(id===3&&ratio>2.3)scale=height/794; if(id===3&&ratio<1.4)scale=width/w;
 const dw=w*scale,dh=h*scale,dx=(width-dw)/2,dy=(height-dh)/2+(id===2&&ratio>1.6?height*.046:0);
 if(dx>.01&&id!==5&&id!==4&&id!==0){
  if(id===1){c.fillStyle='#5cc3e4';c.fillRect(0,dy+482*scale,width,height)}
  else{const im=imgs[still[id]];c.drawImage(im,225,0,53,im.height,0,dy,dx+1,dh);c.drawImage(im,im.width-25,0,23,im.height,dx+dw-1,dy,dx+2,dh)}
 }
 if(id===1&&dy>0){c.fillStyle="#5cc3e4";c.fillRect(0,dy+dh-1,width,dy+1)} if(id===3&&dy>0){let im=imgs.shop;c.drawImage(im,0,0,im.width,10,0,0,width,dy+1);c.drawImage(im,0,im.height-10,im.width,10,0,height-dy-1,width,dy+1)}
 if(!orig&&id===1&&ratio>2.15){let f=Math.min(1,Math.max(0,win(time,.28,1.12,4.72,5.63)));if(orig)f=1;
 for(let k=0;k<2;k++){let sw=dx*f,xx=k?width-sw:0;c.fillStyle=k?'#b5cc41':'#62c2e6';c.fillRect(xx,0,sw,height);
 if(sw>0)clip(xx,0,sw,height,()=>{let im=imgs['fruit'+k],w=dx*.51; c.drawImage(im,xx+sw/2-w/2,height*.5-w*im.height/im.width/2,w,w*im.height/im.width)})}}
 if(!orig&&id===5&&ratio>2.15){

 const z=win(time,1.44,2.46,4.26,5.24);
 saved(()=>{c.translate(width*.236,height*.47);let k=height/218;c.scale(k,k);
  c.translate(-449,-338);ink('letter','hand',win(time,.24,1.38,4.86,5.81),347,256,207,162,1.44,.09)
 });
 saved(()=>{let h=height*.76,w=h*78/85;
 c.translate(width*.763,height*.5);
 opacity(z,()=>{part('order',2,133,359,78,85,-w/2,-h/2+(1-z)*h*.38,w,h)})})
 }
 if(id===0&&dx>0){
 let plate=imgs.floor;c.drawImage(plate,0,0,70,plate.height,0,dy,dx+1,dh);c.drawImage(plate,plate.width-62,0,62,plate.height,width-dx-1,dy,dx+1,dh);
 }
 c.translate(dx,dy);c.scale(scale,scale);c.save();c.beginPath();c.rect(id===0?-dx/scale:0,0,id===0?width/scale:w,h);c.clip();if(orig)pic(still[id],0,0,w,h);else scenes[id](time);c.restore();
 if(id===0&&dx>0){c.resetTransform();let edge=Math.ceil(dx),pad=12; if(orig||time>=1.2&&time<=4.47){c.drawImage(canvas,edge,0,pad,height,0,0,edge+1,height);c.drawImage(canvas,width-edge-pad,0,pad,height,width-edge-1,0,edge+1,height)}}
}
for(const key of ['bloom','paint','hand']) if(imgs[key]) readMap(key);
return time=>draw(canvas,id,time%6,canvas.width/canvas.height,false,canvas.width);
}
