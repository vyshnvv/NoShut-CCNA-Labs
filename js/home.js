const root=document.documentElement;
try{if(localStorage.getItem('theme')!=='dark')root.dataset.theme='light'}catch(e){}
document.getElementById('themeToggle').onclick=()=>{const l=root.dataset.theme!=='light';root.dataset.theme=l?'light':'';try{localStorage.setItem('theme',l?'light':'dark')}catch(e){}};
// content is visible without GSAP; motion is extra
if(window.gsap&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  gsap.from('h1,.hero p',{y:60,opacity:0,duration:.9,stagger:.12,ease:'power3.out'});
  gsap.from('.win',{clipPath:'inset(0 0 100% 0)',duration:.45,stagger:.12,delay:.25,ease:'steps(8)',clearProps:'clipPath'});
}
