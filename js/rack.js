(()=>{
const rack=document.querySelector('.ft-rack'),g=window.gsap;if(!rack)return;
if(!g){rack.classList.add('no-gsap');return}
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
rack.querySelectorAll('a.ft-port').forEach(a=>{
 const plug=a.querySelector('.ft-plug'),led=a.querySelector('.ft-led');
 const tl=g.timeline({paused:true})
  .fromTo(plug,{y:64,autoAlpha:0},{y:14,autoAlpha:1,duration:.35,ease:'power2.out'})
  .to(plug,{y:0,duration:.18,ease:'back.out(3)'},'+=.08')
  .to(led,{backgroundColor:'#25d572',duration:.05})
  .to(led,{opacity:.25,duration:.08,repeat:3,yoyo:true});
 const on=()=>calm?tl.progress(1):tl.timeScale(1).play();
 const off=()=>{if(a.matches(':hover,:focus-visible'))return;calm?tl.progress(0).pause():tl.timeScale(1.8).reverse()};
 a.addEventListener('pointerenter',on);a.addEventListener('focus',on);
 a.addEventListener('pointerleave',off);a.addEventListener('blur',off);
 let touch=false;a.addEventListener('pointerdown',e=>touch=e.pointerType==='touch');
 a.addEventListener('click',e=>{if(!touch||calm||e.metaKey||e.ctrlKey)return;e.preventDefault();on();setTimeout(()=>location.assign(a.href),650)});
 addEventListener('pageshow',e=>{if(e.persisted){a.blur();tl.progress(0).pause()}});
});
})()
