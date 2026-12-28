(()=>{
const g=window.gsap,D=window.Draggable,F=window.Flip,t=document.querySelector('.term');if(!g||!D||!F||!t)return;g.registerPlugin(D,F);
const wrap=document.querySelector('.wrap'),btn=document.createElement('button'),slot=document.createElement('div');
btn.type='button';btn.className='term-pop';btn.textContent='Detach';t.querySelector('.term-top').append(btn);
slot.className='term-slot';slot.textContent='Console detached. Drop it here or press Attach.';
const dur=matchMedia('(prefers-reduced-motion: reduce)').matches?0:.6;let drag;
const flip=(change,ease)=>{const st=F.getState(t);change();F.from(st,{duration:dur,ease})};
function detach(){const b=t.getBoundingClientRect(),w=Math.min(b.width,innerWidth-24),h=Math.min(Math.max(b.height,280),innerHeight-80);
  slot.style.height=b.height+'px';slot.style.flexBasis=b.height+'px';t.before(slot);
  flip(()=>{wrap.append(t);t.classList.add('float');g.set(t,{x:0,y:0,width:w,height:h,left:Math.max(12,innerWidth-w-40),top:Math.max(70,innerHeight-h-40)})},'power3.out');
  drag=D.create(t,{trigger:t.querySelector('.term-top'),bounds:window,dragClickables:false,
    onDrag(){slot.classList.toggle('near',this.hitTest(slot,'40%'))},onDragEnd(){if(this.hitTest(slot,'40%'))attach()}})[0];
  btn.textContent='Attach'}
function attach(){drag.kill();slot.classList.remove('near');
  flip(()=>{t.classList.remove('float');g.set(t,{clearProps:'all'});slot.replaceWith(t)},'back.out(1.6)');btn.textContent='Detach'}
btn.addEventListener('click',e=>{e.stopPropagation();t.classList.contains('float')?attach():detach()});
})()
