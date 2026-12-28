// letter roll on nav links
document.querySelectorAll?.('[data-roll]').forEach(a=>{const s=a.textContent;a.setAttribute('aria-label',s);a.innerHTML='<span class="roll" aria-hidden="true">'+[...s].map((c,n)=>`<i style="--n:${n}">${c}</i>`).join('')+'</span>';});
;
(()=>{const x=document.querySelector('.ft-cta .ft-rise');if(!x||!window.IntersectionObserver)return;x.style.cssText='opacity:0;transform:translateY(40px)';new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){x.style.cssText='';o.disconnect()}}).observe(x.parentNode)})()
;
(()=>{
const rev=document.querySelector('.ft-rev'),back=rev.querySelector('.ft-back'),sheet=rev.querySelector('.ft-sheet'),hop=rev.querySelector('.ft-hop');
const g=window.gsap,calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
// pin only when the whole footer fits the screen, else it scrolls normally
const fit=()=>{const h=back.offsetHeight;rev.style.height=h+'px';rev.classList.toggle('pin',h<=innerHeight);window.ScrollTrigger&&ScrollTrigger.refresh()};
new ResizeObserver(()=>requestAnimationFrame(fit)).observe(back);addEventListener('resize',fit);
back.addEventListener('focusin',()=>scrollTo(0,document.documentElement.scrollHeight));
if(g&&window.ScrollTrigger&&!calm){g.registerPlugin(ScrollTrigger);
 const tl=g.timeline({paused:true})
  .fromTo(sheet,{y:70,rotation:-1},{y:0,rotation:0,duration:.75,ease:'back.out(2.4)'})
  .fromTo(hop,{yPercent:100},{yPercent:0,duration:.6,ease:'back.out(1.6)'},'-=.4');
 ScrollTrigger.create({trigger:rev,start:'top 70%',onEnter:()=>tl.restart(),onLeaveBack:()=>tl.pause(0)});}
const balls=hop.querySelectorAll('.ft-ball');
const eyes=[...hop.querySelectorAll('.ft-pup')].map((p,i)=>({b:balls[i],set:g?[g.quickTo(p,'x',{duration:.25}),g.quickTo(p,'y',{duration:.25})]:null,p}));
addEventListener('pointermove',e=>eyes.forEach(({b,p,set})=>{const r=b.getBoundingClientRect(),dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2,
 d=Math.hypot(dx,dy)||1,m=Math.min(5,d/15),x=dx/d*m,y=dy/d*m-(m?1:0);
 if(set){set[0](x);set[1](y)}else p.setAttribute('transform',`translate(${x} ${y})`)}),{passive:true});
})()
;
(()=>{
const t=document.querySelectorAll('.ft-tooth');
if(matchMedia('(prefers-reduced-motion: reduce)').matches){t.forEach(x=>x.classList.add('on'));return}
t.forEach(x=>{const flip=()=>{x.classList.toggle('on');setTimeout(flip,150+Math.random()*900)};setTimeout(flip,Math.random()*900)});
})()
;
(()=>{
const rev=document.querySelector('.ft-rev');if(!rev)return;
const gate=()=>Math.floor(rev.getBoundingClientRect().top+scrollY-innerHeight);
let open=false,last=scrollY,quiet;
const arm=()=>{if(scrollY>=gate()-2)open=true};
const hold=()=>scrollTo({top:gate(),behavior:'instant'});
addEventListener('wheel',e=>{if(!quiet)arm();clearTimeout(quiet);quiet=setTimeout(()=>quiet=0,220);
 const g=gate();if(!open&&g>0&&e.deltaY>0&&scrollY<=g+2&&scrollY+e.deltaY*(e.deltaMode?32:1)>g&&!e.ctrlKey){e.preventDefault();hold()}},{passive:false});
addEventListener('touchstart',arm,{passive:true});addEventListener('keydown',e=>{if(!e.repeat)arm()});addEventListener('mousedown',arm);
addEventListener('focusin',e=>{if(rev.contains(e.target))open=true});
addEventListener('scroll',()=>{const g=gate();if(!open&&g>0&&last<=g+2&&scrollY>g+2){hold();last=g;return}last=scrollY;if(scrollY<g-40)open=false},{passive:true});
})()
;
(()=>{
// mouse only: touch screens keep their own scrollbar
const g=window.gsap;if(!g||!matchMedia('(pointer:fine)').matches)return;
const d=document.documentElement,bar=document.createElement('div'),t=document.createElement('i');
bar.className='sbar';bar.setAttribute('aria-hidden','true');bar.append(t);document.body.append(bar);d.classList.add('sb');
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,to=g.quickTo(t,'y',{duration:calm?0:.25,ease:'power3'});
const max=()=>d.scrollHeight-innerHeight,room=()=>bar.clientHeight-t.offsetHeight;
let last=scrollY,idle,grab=null;
const move=()=>{to(max()>0?scrollY/max()*room():0)};
const size=()=>{bar.style.display=max()>1?'':'none';t.style.height=Math.max(48,bar.clientHeight*innerHeight/d.scrollHeight)+'px';move()};
addEventListener('scroll',()=>{move();bar.classList.add('moving');
 if(!calm)g.to(t,{scaleY:1+Math.min(.35,Math.abs(scrollY-last)/400),duration:.12,overwrite:'auto'});last=scrollY;
 clearTimeout(idle);idle=setTimeout(()=>{bar.classList.remove('moving');g.to(t,{scaleY:1,duration:.5,ease:'elastic.out(1,.4)',overwrite:'auto'})},140)},{passive:true});
const seek=y=>scrollTo({top:(y-bar.getBoundingClientRect().top-grab)/room()*max(),behavior:'instant'});
bar.addEventListener('pointerdown',e=>{e.preventDefault();grab=e.target===t?e.clientY-t.getBoundingClientRect().top:t.offsetHeight/2;bar.setPointerCapture(e.pointerId);if(e.target!==t)seek(e.clientY)});
bar.addEventListener('pointermove',e=>{if(grab!==null)seek(e.clientY)});
bar.addEventListener('lostpointercapture',()=>grab=null);
new ResizeObserver(size).observe(document.body);addEventListener('resize',size);size();
})()
