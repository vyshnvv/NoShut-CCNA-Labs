const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce && window.gsap) {
  gsap.to('[data-enter]', {opacity:1, y:0, duration:.7, stagger:.07, ease:'power3.out', delay:.1});
} else {
  document.querySelectorAll('[data-enter]').forEach(el=>{el.style.opacity=1; el.style.transform='none'});
}
const root = document.documentElement, btn = document.getElementById('themeToggle');
const saved = (()=>{try{return localStorage.getItem('theme')}catch(e){return null}})();
if (saved !== 'dark') root.setAttribute('data-theme', 'light');
btn.addEventListener('click', ()=>{
  const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  if (next === 'light') root.setAttribute('data-theme','light'); else root.removeAttribute('data-theme');
  try{localStorage.setItem('theme', next)}catch(e){}
});

function bid(s){ return String(s.prio).padStart(5,'0')+'.'+s.mac.replace(/[:.\-]/g,'').toUpperCase(); }
function cmp(a,b){ for(let i=0;i<a.length;i++){ if(a[i]<b[i]) return -1; if(a[i]>b[i]) return 1; } return 0; }
// age = seconds since the port was told to forward
function portState(role,age,rstp){
  if(role==='Down') return 'Down';
  if(role==='Blocking'||role.endsWith('Inc')) return rstp?'Discarding':'Blocking';
  if(rstp) return age<1?'Discarding':'Forwarding';
  return age<15?'Listening':age<30?'Learning':'Forwarding';
}
// one Hello round: every switch tells neighbours "root, my cost, me"
function bpduRound(sws,links,best){
  const next={...best}, sent=[];
  links.forEach((l,i)=>{ if(l.down) return;
    [[l.a,l.b],[l.b,l.a]].forEach(([s,o])=>{
      const m=best[s], me=bid(sws.find(x=>x.id===s)), c=m.cost+(l.u?.[o]?.cost??l.cost);
      sent.push({i,from:s,to:o,root:m.root,cost:m.cost,rev:s!==l.a});
      if(m.root<next[o].root || (m.root===next[o].root && c<next[o].cost)) next[o]={root:m.root,cost:c};
    });
  });
  return {next,sent};
}
const PC=(l,s)=>l.u?.[s]?.cost??l.cost, PP=(l,s)=>l.u?.[s]?.pp??128;
function stp(sws,links){
  const by={}, count={}, cost={}, root={}, roles=links.map(()=>({}));
  sws.forEach(s=>{by[s.id]=s; count[s.id]=0;});
  // port number = order the link was added
  const ports=links.map(l=>({[l.a]:++count[l.a], [l.b]:++count[l.b]}));
  const ends=links.flatMap((l,i)=>l.down?[]:[{i,s:l.a,o:l.b,c:PC(l,l.a)},{i,s:l.b,o:l.a,c:PC(l,l.b)}]);
  // lowest BID first, so each cut-off island elects its own root
  sws.slice().sort((a,b)=>cmp([bid(a)],[bid(b)])).forEach(r=>{
    if(r.id in cost) return;
    cost[r.id]=0; root[r.id]=r.id;
    for(let k=1;k<sws.length;k++) ends.forEach(e=>{
      if(root[e.o]===r.id && (!(e.s in cost) || cost[e.o]+e.c<cost[e.s])){ cost[e.s]=cost[e.o]+e.c; root[e.s]=r.id; }
    });
  });
  const rootPort={};
  sws.forEach(s=>{
    if(root[s.id]===s.id) return;
    const key=e=>[cost[e.o]+e.c, bid(by[e.o]), PP(links[e.i],e.o)*1000+ports[e.i][e.o], PP(links[e.i],s.id)*1000+ports[e.i][s.id]];
    rootPort[s.id]=ends.filter(e=>e.s===s.id).sort((x,y)=>cmp(key(x),key(y)))[0].i;
  });
  links.forEach((l,i)=>{
    if(l.down){ roles[i][l.a]=roles[i][l.b]='Down'; return; }
    const key=s=>[cost[s], bid(by[s]), PP(l,s)*1000+ports[i][s]];
    const des=cmp(key(l.a),key(l.b))<0?l.a:l.b;
    [l.a,l.b].forEach(s=>roles[i][s]= rootPort[s]===i?'Root': s===des?'Designated':'Blocking');
  });
  return {roles,ports,cost,root};
}
function guarded(sws,links){
  const cut={}, view=()=>stp(sws,links.map((l,i)=>cut[i]?{...l,down:true}:l));
  let r=view(); const base=r;
  links.forEach((l,i)=>{ if(l.down||!l.uni) return;
    const s=base.roles[i][l.a]==='Designated'?l.b:l.a;
    cut[i]={s,role:l.g?.[s]==='loop'?'LoopInc':'Designated'}; });
  r=view();
  for(let again=true;again;){ again=false;
    links.some((l,i)=>!l.down&&!cut[i]&&[l.a,l.b].some(s=>{
      if(l.g?.[s]!=='root'||r.roles[i][s]==='Designated') return false;
      cut[i]={s,role:'RootInc'}; r=view(); return again=true; })); }
  Object.entries(cut).forEach(([i,c])=>{ const l=links[i]; r.roles[i][l.a]=r.roles[i][l.b]='Designated'; r.roles[i][c.s]=c.role;
    if(l.uni&&c.role==='Designated'){ const seen=new Set([l.a]), fw=(m,x)=>r.roles[m][x]==='Root'||r.roles[m][x]==='Designated';
      for(const a of seen) links.forEach((m,j)=>{ if(j!=i&&!m.down&&fw(j,m.a)&&fw(j,m.b)){ if(m.a===a) seen.add(m.b); if(m.b===a) seen.add(m.a); } });
      if(!seen.has(l.b)) return; r.loop=`Loop on ${l.a} to ${l.b}: both ends forward. Loop guard would block it.`; } });
  r.cut=cut;
  return r;
}
(function(){
  const $=id=>document.getElementById(id);
  const COSTS={100:'10M',19:'100M',4:'1G',2:'10G'};
  const make=n=>({id:'SW'+n, prio:32768, mac:Array(6).fill(String.fromCharCode(64+n).repeat(2)).join(':')});
  let sws=[], links=[];
  const open=new Set(); let msg='', rstp=false, since={}, was=null, r;
  const edge={}; // per switch access port: {fast,guard,dev,at,err}
  const SPEED=5, now=()=>Date.now()/1000*SPEED;
  const KIND={Listening:'var(--lis)',Learning:'var(--lrn)',Forwarding:'var(--fwd)',Blocking:'var(--blk)',Discarding:'var(--blk)',Down:'#777'};
  const IF=c=>({100:'Et',19:'Fa',4:'Gi',2:'Te'})[c]+'0/';
  const roleName=x=>x==='RootInc'?'Root-inconsistent':x==='LoopInc'?'Loop-inconsistent':rstp&&x==='Blocking'?'Alternate':x;
  const state=(i,s)=>portState(r.roles[i][s], since[i+s]===undefined?99:now()-since[i+s], rstp);
  const port=s=>edge[s]||(edge[s]={fast:false,guard:false,dev:'',at:0,err:false});
  const edgeState=e=>e.off?'shut down':e.err?'err-disabled':!e.dev?'empty':e.fast&&e.dev==='PC'?'Forwarding':portState('Designated',now()-e.at,rstp&&false);
  // isometric 3D switch, original drawing
  function icon(x,y,top,tint){
    const c=tint||(top?['#7cff8a','#3fae55','#2c7f3d']:['#5aa9d6','#2f7ca8','#205a7d']);
    return `<g transform="translate(${x},${y})" stroke="#0b2233" stroke-width="1">
      <polygon points="-34,-6 -14,-22 38,-22 18,-6" fill="${c[0]}"/><polygon points="-34,-6 18,-6 18,14 -34,14" fill="${c[1]}"/><polygon points="18,-6 38,-22 38,-2 18,14" fill="${c[2]}"/>
      <path d="M-18,-11h24m-5,-3l5,3l-5,3M22,-17h-24m5,-3l-5,3l5,3" fill="none" stroke="#fff" stroke-width="2"/></g>`;
  }
  const pos={}, slots=[[400,90],[620,410],[180,410],[620,130],[400,440],[180,130]];
  let view=[80,20,640,464];
  const svg=$('stpDiagram');
  const setView=()=>svg.setAttribute('viewBox',view.join(' '));
  function zoom(k,c=[view[0]+view[2]/2,view[1]+view[3]/2]){
    const w=Math.min(1600,Math.max(250,view[2]*k)), f=w/view[2];
    view=[c[0]-(c[0]-view[0])*f, c[1]-(c[1]-view[1])*f, w, view[3]*f]; setView();
  }
  const point=e=>{const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [q.x,q.y];};
  let drag=null, picked=null, down=[0,0]; // switch id, or pan start point
  svg.addEventListener('pointerdown',e=>{ down=[e.clientX,e.clientY]; drag=e.target.closest('[data-sw]')?.dataset.sw||{from:point(e)}; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove',e=>{
    if(!drag) return;
    const [x,y]=point(e);
    if(typeof drag==='string'){
      // refuse positions that would stack switches
      if(sws.every(s=>s.id===drag||Math.hypot(pos[s.id][0]-x,pos[s.id][1]-y)>90)){ pos[drag]=[x,y]; paint(); }
    } else { view[0]+=drag.from[0]-x; view[1]+=drag.from[1]-y; setView(); }
  });
  svg.addEventListener('pointercancel',()=>drag=null);
  svg.addEventListener('pointerup',e=>{
    const id=typeof drag==='string'?drag:null; drag=null;
    if(Math.hypot(e.clientX-down[0],e.clientY-down[1])>5) return;
    const from=picked; picked=from?null:id;
    if(from&&id&&from!==id){ $('stpA').value=from; $('stpB').value=id; $('addLink').click(); }
    else { paint(); $('stpNote').textContent=picked?picked+' picked. Click another switch to link.':''; }
  });
  svg.addEventListener('wheel',e=>{ e.preventDefault(); zoom(e.deltaY>0?1.1:1/1.1,point(e)); },{passive:false});
  $('zin').addEventListener('click',()=>zoom(1/1.25));
  $('zout').addEventListener('click',()=>zoom(1.25));
  $('zfit').addEventListener('click',()=>{
    const pts=Object.values(pos), xs=pts.map(q=>q[0]), ys=pts.map(q=>q[1]);
    let to=[80,20,640,464];
    if(pts.length){
      const w=Math.max(500,Math.max(...xs)-Math.min(...xs)+240, (Math.max(...ys)-Math.min(...ys)+240)*800/580), h=w*580/800;
      to=[(Math.min(...xs)+Math.max(...xs)-w)/2,(Math.min(...ys)+Math.max(...ys)-h)/2,w,h];
    }
    if(!window.gsap||window.matchMedia('(prefers-reduced-motion: reduce)').matches){ view=to; setView(); return; }
    gsap.to(view,{0:to[0],1:to[1],2:to[2],3:to[3],duration:.8,ease:'power3.inOut',overwrite:true,onUpdate:setView});
  });
  let best=null, sig='', round=0;
  function step(){
    const s=JSON.stringify([sws,links,Object.keys(r.cut||{})]);
    if(s!==sig){ sig=s; round=0; best=Object.fromEntries(sws.map(x=>[x.id,{root:bid(x),cost:0}])); $('bpduLog').textContent=''; }
    if(!links.some(l=>!l.down)){ $('bpduLog').textContent='Add a link first.'; return; }
    const {next,sent}=bpduRound(sws,links.map((l,i)=>r.cut[i]?{...l,down:true}:l),best), name=b=>sws.find(x=>bid(x)===b).id;
    const changed=sws.filter(x=>next[x.id].root!==best[x.id].root||next[x.id].cost!==best[x.id].cost);
    $('bpduLog').textContent+=`Round ${++round}\n`+sent.map(m=>`  ${m.from} → ${m.to}: root ${name(m.root)}, cost ${m.cost}`).join('\n')+
      `\n  ${changed.length?changed.map(x=>`${x.id} now says root ${name(next[x.id].root)}, cost ${next[x.id].cost}`).join('; '):'No change: converged.'}\n`;
    best=next; animate(sent);
  }
  let run=0;
  function animate(sent){
    if(reduce||typeof requestAnimationFrame!=='function') return;
    const me=++run, g=document.createElementNS('http://www.w3.org/2000/svg','g'), t0=performance.now();
    g.setAttribute('pointer-events','none');
    const frame=now=>{
      const f=Math.min(1,(now-t0)/1500);
      if(me!==run||f===1){ g.remove(); return; }
      g.innerHTML=sent.map(m=>{const path=svg.querySelector(`path[data-i="${m.i}"]`); if(!path) return '';
        const q=path.getPointAtLength(path.getTotalLength()*(m.rev?1-f:f));
        return `<rect x="${q.x-7}" y="${q.y-5}" width="14" height="10" rx="2" fill="#ffb020" stroke="#000"/>`;}).join('');
      svg.appendChild(g); requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  $('bpdu').addEventListener('click',step);
  let term='SW1';
  const con={}, cli=id=>con[id]||(con[id]={log:'',mode:0,port:null,live:'',hist:[]});
  const sw=id=>sws.find(x=>x.id===id), nm=id=>sw(id)?.name||id;
  const prompt=id=>nm(id)+['>','#','(config)#','(config-if)#','(config-vlan)#'][cli(id).mode];
  const dotted=m=>m.replace(/:/g,'').toLowerCase().match(/.{4}/g).join('.');
  const LONG={Gi:'GigabitEthernet',Fa:'FastEthernet',Te:'TenGigabitEthernet',Et:'Ethernet'};
  // every port of a switch: cabled links, then the access port
  const ifs=s=>links.map((l,i)=>[l,i]).filter(([l])=>l.a===s.id||l.b===s.id)
    .map(([l,i])=>({l,i,n:IF(l.cost)+r.ports[i][s.id]})).concat({n:'Fa0/24',acc:true});
  const cfg=(s,n)=>(s.if=s.if||{})[n]||(s.if[n]={});
  const key=(s,p)=>p.acc?cfg(s,p.n):((p.l.u=p.l.u||{})[s.id]=p.l.u[s.id]||{});
  const isUp=(s,p)=>p.acc?!port(s.id).off&&!port(s.id).err&&!!port(s.id).dev:!p.l.down;
  const isShut=(s,p)=>p.acc?port(s.id).off:p.l.down;
  const vlans=s=>s.vl||(s.vl={1:'default'});
  function stpText(s){
    const top=sws.find(x=>x.id===r.root[s.id]), mine=ifs(s).filter(p=>p.l&&!p.l.down), rp=mine.find(p=>r.roles[p.i][s.id]==='Root');
    return `VLAN0001\n  Spanning tree enabled protocol ${rstp?'rstp':'ieee'}\n  Root ID    Priority    ${top.prio+1}\n             Address     ${dotted(top.mac)}\n`+
      (top===s?'             This bridge is the root\n':`             Cost        ${r.cost[s.id]}\n             Port        ${r.ports[rp.i][s.id]}(${LONG[rp.n.slice(0,2)]}${rp.n.slice(2)})\n`)+
      `             Hello Time  2 sec  Max Age 20 sec  Forward Delay 15 sec\n\n  Bridge ID  Priority    ${s.prio+1}  (priority ${s.prio} sys-id-ext 1)\n             Address     ${dotted(s.mac)}\n             Hello Time  2 sec  Max Age 20 sec  Forward Delay 15 sec\n             Aging Time  20\n\n`+
      'Interface        Role Sts Cost      Prio.Nbr Type\n---------------- ---- --- --------- -------- ----\n'+
      mine.map(p=>{const raw=r.roles[p.i][s.id], u=p.l.u?.[s.id]||{};
        return `${p.n.padEnd(16)} ${({Root:'Root',Blocking:'Altn'}[raw]||'Desg')} ${({Listening:'LSN',Learning:'LRN',Forwarding:'FWD'}[state(p.i,s.id)]||'BLK')} ${String(u.cost??p.l.cost).padEnd(9)} ${((u.pp??128)+'.'+r.ports[p.i][s.id]).padEnd(8)} P2p${raw==='RootInc'?' *ROOT_Inc':raw==='LoopInc'?' *LOOP_Inc':''}`;}).join('\n');
  }
  function running(s){
    const e=port(s.id);
    return ['Building configuration...\n\nCurrent configuration:\n!\nversion 15.0','hostname '+nm(s.id),s.secret&&'enable secret 5 <hashed>','!',
      'spanning-tree mode '+(rstp?'rapid-pvst':'pvst'),s.pfd&&'spanning-tree portfast default',s.bgd&&'spanning-tree portfast bpduguard default','spanning-tree extend system-id',
      s.prio!==32768&&'spanning-tree vlan 1 priority '+s.prio,'!',
      ...ifs(s).map(p=>{const c=key(s,p);return ['interface '+LONG[p.n.slice(0,2)]+p.n.slice(2),c.desc&&' description '+c.desc,
        c.vlan&&' switchport access vlan '+c.vlan,c.mode&&' switchport mode '+c.mode,c.cost&&' spanning-tree cost '+c.cost,c.pp!==undefined&&' spanning-tree port-priority '+c.pp,
        p.l?.g?.[s.id]&&' spanning-tree guard '+p.l.g[s.id],p.acc&&e.fast&&!s.pfd&&' spanning-tree portfast',p.acc&&e.guard&&!s.bgd&&' spanning-tree bpduguard enable',
        p.acc&&e.filter&&' spanning-tree bpdufilter enable',isShut(s,p)&&' shutdown','!'].filter(Boolean).join('\n')}),
      'interface Vlan1',s.ip?' ip address '+s.ip:' no ip address',!s.svi&&' shutdown','!\nend'].filter(Boolean).join('\n');
  }
  const SHOW={
    'spanning-tree':stpText, 'spanning-tree vlan 1':stpText, 'running-config':running,
    'startup-config':s=>s.saved||'startup-config is not present',
    'spanning-tree summary':s=>`Switch is in ${rstp?'rapid-pvst':'pvst'} mode\nRoot bridge for: ${r.root[s.id]===s.id?'default':''}\nPortfast Default             is ${s.pfd?'enabled':'disabled'}\nPortFast BPDU Guard Default  is ${s.bgd?'enabled':'disabled'}`,
    'version':s=>`Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4\n${nm(s.id)} uptime is ${Math.round(performance.now()/60000)} minutes\nBase ethernet MAC Address       : ${s.mac.toUpperCase()}`,
    'ip interface brief':s=>'Interface              IP-Address      OK? Method Status                Protocol\n'+
      ifs(s).map(p=>p.n.replace(/^(..)/,m=>LONG[m]).padEnd(23)+'unassigned      YES manual '+(isShut(s,p)?'administratively down down':isUp(s,p)?'up                    up':'down                  down')).join('\n')+
      '\n'+'Vlan1'.padEnd(23)+(s.ip?.split(' ')[0]||'unassigned').padEnd(16)+'YES manual '+(s.svi?'up                    up':'administratively down down'),
    'interfaces status':s=>'Port      Name               Status       Vlan       Duplex  Speed Type\n'+ifs(s).map(p=>{const c=key(s,p);
      return p.n.padEnd(10)+(c.desc||'').slice(0,18).padEnd(19)+(isShut(s,p)?'disabled':p.acc&&port(s.id).err?'err-disabled':isUp(s,p)?'connected':'notconnect').padEnd(13)+String(c.mode==='trunk'?'trunk':c.vlan||1).padEnd(11)+'auto    auto  10/100/1000BaseTX'}).join('\n'),
    'interfaces trunk':s=>{const t=ifs(s).filter(p=>key(s,p).mode==='trunk'&&isUp(s,p));
      return t.length?'Port        Mode  Encapsulation  Status     Native vlan\n'+t.map(p=>p.n.padEnd(12)+'on    802.1q         trunking   1').join('\n')+'\n\nPort        Vlans allowed on trunk\n'+t.map(p=>p.n.padEnd(12)+'1-1005').join('\n'):''},
    'vlan brief':s=>'VLAN Name                             Status    Ports\n---- -------------------------------- --------- ----------------\n'+Object.entries(vlans(s)).map(([v,n])=>v.padEnd(5)+n.padEnd(33)+'active    '+ifs(s).filter(p=>key(s,p).mode!=='trunk'&&(key(s,p).vlan||1)==+v).map(p=>p.n).join(', ')).join('\n'),
    'mac address-table':s=>'          Mac Address Table\n-------------------------------------------\nVlan    Mac Address       Type        Ports\n'+
      ifs(s).filter(p=>p.l&&!p.l.down&&r.roles[p.i][s.id]!=='Blocking').map(p=>'   1    '+dotted(sw(p.l.a===s.id?p.l.b:p.l.a).mac)+'    DYNAMIC     '+p.n).join('\n'),
    'cdp neighbors':s=>'Device ID    Local Intrfce   Holdtme   Capability  Platform   Port ID\n'+ifs(s).filter(p=>p.l&&!p.l.down).map(p=>{const o=p.l.a===s.id?p.l.b:p.l.a;
      return nm(o).padEnd(13)+p.n.padEnd(16)+'150          S        2960       '+IF(p.l.cost)+r.ports[p.i][o]}).join('\n'),
    'history':s=>cli(s.id).hist.slice(-10).map(x=>'  '+x).join('\n')};
  // command table: [modes, syntax, action]. <x> is an argument, <text> takes the rest of the line
  const C=[], add=(m,syn,fn)=>C.push({m,t:syn.split(' '),fn});
  const go=m=>(s,a,c)=>{c.mode=m};
  add([0],'enable',go(1)); add([1],'disable',go(0)); add([0,1],'exit',(s,a,c)=>{c.log='';c.mode=0}); add([1],'configure terminal',(s,a,c)=>{c.mode=2;return 'Enter configuration commands, one per line.  End with CNTL/Z.'});
  add([2],'exit',go(1)); add([3,4],'exit',go(2)); add([2,3,4],'end',go(1));
  for(const k of Object.keys(SHOW)) add(['history','version'].includes(k)?[0,1]:/config/.test(k)?[1]:[0,1],'show '+k,(s,a,c)=>{c.live=k});
  const save=s=>{s.saved=running(s);return 'Building configuration...\n[OK]'};
  add([1],'write memory',save); add([1],'write',save); add([1],'copy running-config startup-config',save);
  add([2],'hostname <name>',(s,[h])=>{if(!/^[a-z][\w-]{0,62}$/i.test(h))return '% Invalid hostname';s.name=h}); add([2],'no hostname',s=>{delete s.name});
  add([2],'enable secret <pw>',s=>{s.secret=true}); add([2],'no enable secret',s=>{delete s.secret});
  add([2],'spanning-tree mode pvst',()=>{rstp=false;since={}}); add([2],'spanning-tree mode rapid-pvst',()=>{rstp=true;since={}}); add([2],'no spanning-tree mode',()=>{rstp=false;since={}});
  add([2],'spanning-tree vlan <id> priority <n>',(s,[v,n])=>{if(v!=='1')return '% This lab runs spanning tree on VLAN 1 only';
    if(!/^\d+$/.test(n)||+n>61440||n%4096)return '% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440';s.prio=+n});
  for(const k of ['primary','secondary']) add([2],'spanning-tree vlan <id> root '+k,(s,[v])=>{if(v!=='1')return '% This lab runs spanning tree on VLAN 1 only';setRoot(s,k==='secondary')});
  for(const k of ['priority','root']) add([2],'no spanning-tree vlan <id> '+k,s=>{s.prio=32768});
  add([2],'spanning-tree portfast default',s=>{s.pfd=true;port(s.id).fast=true}); add([2],'no spanning-tree portfast default',s=>{s.pfd=false;port(s.id).fast=false});
  add([2],'spanning-tree portfast bpduguard default',s=>{s.bgd=true;port(s.id).guard=true;trip(s)}); add([2],'no spanning-tree portfast bpduguard default',s=>{s.bgd=false;port(s.id).guard=false});
  add([2,3,4],'vlan <id>',(s,[v],c)=>{if(!/^\d+$/.test(v)||v<1||v>1005)return '% Invalid VLAN id';vlans(s)[+v]||(vlans(s)[+v]='VLAN'+String(+v).padStart(4,'0'));c.vlan=+v;c.mode=4});
  add([2],'no vlan <id>',(s,[v])=>{if(v==='1')return '% Default VLAN 1 may not be deleted.';delete vlans(s)[+v]});
  add([4],'name <word>',(s,[n],c)=>{if(c.vlan===1)return '% Default VLAN 1 may not have its name changed.';vlans(s)[c.vlan]=n.slice(0,32)});
  add([2,3,4],'interface <if>',(s,[x],c)=>{const m=x.toLowerCase().match(/^([a-z]+)(\d+(?:\/\d+)?)$/); if(m&&'vlan'.startsWith(m[1])&&m[2]==='1'){c.port='svi';c.mode=3;return}
    const p=m&&ifs(s).find(p=>p.n.slice(2)===m[2]&&LONG[p.n.slice(0,2)].toLowerCase().startsWith(m[1])); if(!p)return '%Invalid interface type and number'; c.port=p.n;c.mode=3});
  // interface commands
  const trip=s=>{const e=port(s.id);if(e.dev==='rogue switch'&&e.guard&&!e.filter&&!e.off)e.err=true};
  const onIf=(syn,fn)=>add([3],syn,(s,a,c)=>{if(c.port==='svi')return '% Command not valid on Vlan1'; const p=ifs(s).find(p=>p.n===c.port); if(!p)return '% That link was removed'; return fn(s,p,a)});
  add([3],'ip address <ip> <mask>',(s,[ip,m],c)=>{const ok=x=>/^(\d{1,3}\.){3}\d{1,3}$/.test(x)&&x.split('.').every(n=>n<256);
    if(c.port!=='svi')return '% IP addresses may not be configured on L2 links.'; if(!ok(ip)||!ok(m))return "% Invalid input detected.";s.ip=ip+' '+m});
  add([3],'no ip address',s=>{delete s.ip});
  for(const [syn,off] of [['shutdown',true],['no shutdown',false]]) add([3],syn,(s,a,c)=>{if(c.port==='svi'){s.svi=!off;return}
    const p=ifs(s).find(p=>p.n===c.port); if(!p)return '% That link was removed';
    if(p.l)p.l.down=off; else{const e=port(s.id);e.off=off;e.err=false;if(!off){e.at=now();trip(s)}}
    return `%LINK-5-CHANGED: Interface ${LONG[p.n.slice(0,2)]}${p.n.slice(2)}, changed state to ${off?'administratively down':'up'}`});
  onIf('description <text>',(s,p,[t])=>{key(s,p).desc=t.slice(0,200)}); onIf('no description',(s,p)=>{delete key(s,p).desc});
  for(const m of ['access','trunk']) onIf('switchport mode '+m,(s,p)=>{key(s,p).mode=m});
  onIf('switchport access vlan <id>',(s,p,[v])=>{if(!/^\d+$/.test(v)||v<1||v>1005)return '% Invalid VLAN id';key(s,p).vlan=+v;
    if(!vlans(s)[+v]){vlans(s)[+v]='VLAN'+String(+v).padStart(4,'0');return '% Access VLAN does not exist. Creating vlan '+v}});
  onIf('spanning-tree cost <n>',(s,p,[n])=>{if(!/^\d+$/.test(n)||n<1||n>200000000)return "% Invalid input detected.";key(s,p).cost=+n});
  onIf('no spanning-tree cost',(s,p)=>{delete key(s,p).cost});
  onIf('spanning-tree port-priority <n>',(s,p,[n])=>{if(!/^\d+$/.test(n)||n>240||n%16)return '% Port Priority in increments of 16 is required';key(s,p).pp=+n});
  onIf('no spanning-tree port-priority',(s,p)=>{delete key(s,p).pp});
  for(const g of ['root','loop','none']) onIf('spanning-tree guard '+g,(s,p)=>{if(!p.l)return '% This lab simulates guard on switch links only';p.l.g=p.l.g||{};if(g==='none')delete p.l.g[s.id];else p.l.g[s.id]=g});
  onIf('no spanning-tree guard',(s,p)=>{delete p.l?.g?.[s.id]});
  const edgeCmd=(syn,f,v)=>onIf(syn,(s,p)=>{if(!p.acc)return '% This lab simulates it on the access port Fa0/24 only';port(s.id)[f]=v;trip(s);
    if(f==='fast'&&v)return '%Warning: portfast should only be enabled on ports connected to a single\n host. Use with CAUTION'});
  edgeCmd('spanning-tree portfast','fast',true); edgeCmd('no spanning-tree portfast','fast',false);
  for(const [f,k] of [['guard','bpduguard'],['filter','bpdufilter']]){edgeCmd(`spanning-tree ${k} enable`,f,true);edgeCmd(`spanning-tree ${k} disable`,f,false);edgeCmd(`no spanning-tree ${k}`,f,false)}

  const isArg=t=>t[0]==='<';
  const fit=(t,w)=>w===undefined||(isArg(t)||t.startsWith(w.toLowerCase()));
  // words of one line, matched against the commands of one mode
  function parse(mode,line){
    const words=line.replace(/\b([a-z]+)\s+(\d+\/\d+)/i,'$1$2').replace(/\b(int\w*\s+vl\w*)\s+(\d)/i,'$1$2').split(/\s+/);
    let left=C.filter(c=>c.m.includes(mode));
    for(let i=0;i<words.length;i++){
      const next=left.filter(c=>c.t[i]&&(c.t[i]==='<text>'||fit(c.t[i],words[i]))||c.t[c.t.length-1]==='<text>'&&i>=c.t.length);
      if(!next.length) return {bad:i,words};
      const exact=next.filter(c=>c.t[i]===words[i].toLowerCase()); left=exact.length?exact:next;
    }
    const full=left.filter(c=>words.length===c.t.length||c.t[c.t.length-1]==='<text>'&&words.length>c.t.length);
    if(!full.length) return {more:true,words};
    if(full.length>1) return {amb:true,words};
    const c=full[0], args=c.t.flatMap((t,i)=>!isArg(t)?[]:[t==='<text>'?words.slice(i).join(' '):words[i]]);
    return {c,args,words};
  }
  // "?" and Tab: what can come next
  function options(mode,line){
    const w=line.split(/\s+/).filter(Boolean), partial=line&&!/\s$/.test(line)?w.pop():'';
    const set=new Set(C.filter(c=>c.m.includes(mode)&&w.every((x,i)=>c.t[i]&&fit(c.t[i],x))).map(c=>c.t[w.length]||'<cr>'));
    return [...set].filter(t=>!partial||t.startsWith(partial.toLowerCase())).sort();
  }
  function exec(s,line){
    const c=cli(s.id);
    if(line.endsWith('?')){ const q=line.slice(0,-1), o=options(c.mode,q); return o.length?'  '+o.join('\n  '):'% Unrecognized command'; }
    let mode=c.mode, body=line;
    if(/^do\s/i.test(line)){ if(c.mode<2) return "% Invalid input detected at '^' marker."; mode=1; body=line.replace(/^do\s+/i,''); }
    const p=parse(mode,body);
    if(p.amb) return `% Ambiguous command: "${body}"`;
    if(p.more) return '% Incomplete command.';
    if(!p.c){ const at=p.words.slice(0,p.bad).join(' ').length+(p.bad?1:0); return ' '.repeat(prompt(s.id).length+1+at+line.length-body.length)+"^\n% Invalid input detected at '^' marker."; }
    return p.c.fn(s,p.args,c)||'';
  }
  function showTerm(){
    const s=sws.find(x=>x.id===term)||sws[0];
    put($('termTabs'),sws.map(x=>`<button type="button" data-term="${x.id}" aria-pressed="${x===s}">${nm(x.id)}</button>`).join(''));
    if(!s){ $('termOut').textContent='Add a switch to open its console.'; return; }
    term=s.id;
    const c=cli(s.id), text=c.log+(c.live?SHOW[c.live](s)+'\n':'')+prompt(s.id);
    if($('termOut').textContent!==text) $('termOut').textContent=text;
  }
  $('termIn').addEventListener('keydown',e=>{
    const up=e.key==='ArrowUp'||e.ctrlKey&&e.key==='p', dn=e.key==='ArrowDown'||e.ctrlKey&&e.key==='n';
    if(up||dn){ e.preventDefault(); const c=cli(term), h=c.hist||[]; c.at=Math.max(0,Math.min(h.length,(c.at??h.length)+(up?-1:1))); e.target.value=h[c.at]||''; return; }
    if(e.key==='Tab'&&e.target.value&&!e.shiftKey){ const v=e.target.value, o=options(cli(term).mode,v).filter(x=>x[0]!=='<'); if(o.length===1){ e.preventDefault(); e.target.value=v.replace(/\S*$/,o[0])+' '; } return; }
    if(e.key!=='Enter') return; const line=e.target.value.trim(), s=sws.find(x=>x.id===term)||sws[0]; e.target.value=''; if(!line||!s) return;
    showTerm(); const c=cli(s.id), before=$('termOut').textContent; msg=''; c.live=''; const reply=exec(s,line);
    (c.hist=c.hist||[]).push(line); c.at=c.hist.length;
    c.log=(before+' '+line+'\n'+(reply?reply+'\n':'')).split('\n').slice(-80).join('\n');
    render(); $('termOut').scrollTop=$('termOut').scrollHeight;
  });
  const put=(el,s)=>{ if(el._h!==s){ el._h=s; el.innerHTML=s; } };
  function paint(){
    sws.forEach(s=>{ if(!pos[s.id]) pos[s.id]=slots.find(q=>Object.values(pos).every(o=>Math.hypot(o[0]-q[0],o[1]-q[1])>90))||[400,260]; });
    // boxes already taken: switch icons and names
    const boxes=sws.map(s=>{const [x,y]=pos[s.id]; return [x-40,y-26,x+40,y+42];});
    const hosts=sws.filter(s=>port(s.id).dev).map(s=>{
      const e=port(s.id),[x,y]=pos[s.id], a=Math.atan2(y-260,x-400), h=[x+Math.cos(a)*95,y+Math.sin(a)*85];
      boxes.push([h[0]-45,h[1]-24,h[0]+45,h[1]+34]); return {s,e,x,y,h};
    });
    const hostSvg=hosts.map(({e,x,y,h:[hx,hy]})=>`<line x1="${x}" y1="${y}" x2="${hx}" y2="${hy}" stroke="${e.err?'#ff6b6b':'#8b857a'}" stroke-width="2" stroke-dasharray="${e.err?'4 5':'0'}"/>`+
      (e.dev==='PC'
        ?`<g transform="translate(${hx},${hy})" stroke="#0b2233"><polygon points="-18,-18 14,-18 20,-22 -12,-22" fill="#c9d6df"/><polygon points="14,-18 20,-22 20,0 14,4" fill="#6c7f8c"/><rect x="-18" y="-18" width="32" height="22" fill="#9fb4c2"/><rect x="-14" y="-15" width="24" height="16" fill="#2f7ca8"/><polygon points="-20,8 14,8 22,3 -12,3" fill="#c9d6df"/></g>`
        :icon(hx,hy,false,['#ff9b8f','#d9534f','#a83a37']))+
      `<text x="${hx}" y="${hy+28}" text-anchor="middle" class="stp-sub halo">${e.dev==='PC'?'PC':'rogue'}${e.err?' (shut)':''}</text>`).join('');
    const free=(x,y)=>boxes.every(q=>x+28<q[0]||x-28>q[2]||y+10<q[1]||y-10>q[3]);
    const seen={}; let lines='', tags='';
    links.forEach((l,i)=>{
      const [u,v]=[l.a,l.b].sort(), k=u+v, n=seen[k]=(seen[k]??-1)+1;
      const total=links.filter(m=>[m.a,m.b].sort().join('')===k).length, bend=(n-(total-1)/2)*70;
      const [ux,uy]=pos[u],[vx,vy]=pos[v], len=Math.hypot(vx-ux,vy-uy)||1;
      const cx=(ux+vx)/2-(vy-uy)/len*bend, cy=(uy+vy)/2+(vx-ux)/len*bend;
      const [x1,y1]=pos[l.a],[x2,y2]=pos[l.b];
      const at=f=>[(1-f)**2*x1+2*(1-f)*f*cx+f*f*x2, (1-f)**2*y1+2*(1-f)*f*cy+f*f*y2];
      lines+=`<path data-i="${i}" d="M${x1},${y1}Q${cx},${cy} ${x2},${y2}" fill="none" stroke="${l.down?'#777':'#4d8cff'}" stroke-width="2" stroke-dasharray="${l.down?'3 6':'0'}"/>`;
      [[l.a,f=>f],[l.b,f=>1-f]].forEach(([s,g])=>{
        const [dx,dy]=at(g(.22)); lines+=`<circle cx="${dx}" cy="${dy}" r="5" fill="${KIND[state(i,s)]}"/>`;
        let spot;
        for(const f of [.22,.3,.38,.16,.45]){ for(const side of [1,-1]){
          const [px,py]=at(g(f)), x=px-(y2-y1)/(Math.hypot(x2-x1,y2-y1)||1)*26*side, y=py+(x2-x1)/(Math.hypot(x2-x1,y2-y1)||1)*16*side;
          if(free(x,y)){ spot=[x,y]; break; } } if(spot) break; }
        spot=spot||at(g(.3));
        boxes.push([spot[0]-28,spot[1]-10,spot[0]+28,spot[1]+10]);
        tags+=`<text x="${spot[0]}" y="${spot[1]+4}" text-anchor="middle" class="stp-sub halo">${IF(l.cost)}${r.ports[i][s]}</text>`;
      });
    });
    put($('stpDiagram'),hostSvg+lines+sws.map(s=>{const [x,y]=pos[s.id];
      return `<g data-sw="${s.id}" style="cursor:pointer">${picked===s.id?`<circle cx="${x}" cy="${y}" r="48" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 5"/>`:''}${icon(x,y,r.root[s.id]===s.id)}<text x="${x}" y="${y+32}" text-anchor="middle" class="stp-lbl halo">${nm(s.id)}${r.root[s.id]!==s.id?'':sws.length>1&&!links.some(l=>!l.down&&(l.a===s.id||l.b===s.id))?' (not linked)':' (root)'}</text></g>`;}).join('')+tags);
    put($('stpTable').querySelector('tbody'),links.flatMap((l,i)=>[l.a,l.b].map(s=>{
      const role=r.roles[i][s], cls={Root:'root',Designated:'des'}[role]||'blk';
      return `<tr><td>${nm(s)} ${IF(l.cost)}${r.ports[i][s]}</td><td>→ ${nm(s===l.a?l.b:l.a)}</td><td><span class="stp-role ${cls}">${roleName(role)}</span> ${state(i,s)}</td></tr>`;})).join(''));
    showTerm();
    put($('stpEdge'),sws.filter(s=>port(s.id).dev).map(s=>`<div>${nm(s.id)} access port: ${port(s.id).dev||'no device'}, ${edgeState(port(s.id))}</div>`).join(''));
  }

  const opts=(list,sel)=>list.map(([v,t])=>`<option value="${v}"${v==sel?' selected':''}>${t}</option>`).join('');

  function setRoot(s, secondary){
    if(secondary){ s.prio=28672; return; }
    const low=Math.min(...sws.filter(x=>x!==s).map(x=>x.prio));
    s.prio=low>24576?24576:Math.max(0,low-4096);
  }
  function edit(i,f,v){
    const s=sws[i];
    if(f==='prio'){
      const p=Number(v);
      if(v.trim()===''||p<0||p>61440||p%4096) return 'Priority must be 0 to 61440, steps of 4096.';
      s.prio=p;
    } else {
      const hex=v.replace(/[:.\-]/g,'').toUpperCase();
      if(!/^[0-9A-F]{12}$/.test(hex)) return 'MAC needs 12 hex digits.';
      if(sws.some(x=>x!==s && bid(x).split('.')[1]===hex)) return 'MAC already used.';
      s.mac=hex.match(/../g).join(':');
    }
    return '';
  }

  function render(){
    r=guarded(sws,links); const ids=sws.map(s=>[s.id,s.name||s.id]);
    $('stpSwitches').innerHTML=sws.map((s,i)=>`<div class="stp-sw${r.root[s.id]===s.id?' isroot':''}" data-i="${i}">
      <h4><span class="dot"></span>${nm(s.id)}</h4>
      <label>Priority<input data-f="prio" type="number" step="4096" min="0" max="61440" value="${s.prio}"></label>
      <label>MAC<input data-f="mac" value="${s.mac}"></label>
      <div class="stp-bid">Root path cost: <b>${r.cost[s.id]}</b></div>
      <details${open.has(s.id)?' open':''} data-id="${s.id}"><summary>Root and access port</summary><div class="acts"><button data-act="primary">Root primary</button> <button data-act="secondary">Root secondary</button> <button data-act="fast">PortFast ${port(s.id).fast?'on':'off'}</button> <button data-act="guard">BPDU Guard ${port(s.id).guard?'on':'off'}</button> <button data-act="pc">Plug PC</button> <button data-act="rogue">Plug rogue switch</button> <button data-act="reset">Reset port</button> <button data-act="delsw">Remove switch</button></div></details></div>`).join('');
    const fwd=new Set();
    links.forEach((l,i)=>[l.a,l.b].forEach(s=>{ if(!['Blocking','Down','RootInc','LoopInc'].includes(r.roles[i][s])) fwd.add(i+s); }));
    if(was) fwd.forEach(k=>{ if(!was.has(k)) since[k]=now(); });
    was=fwd;
    $('addSw').disabled=sws.length>=6;
    $('stpA').innerHTML=opts(ids,$('stpA').value||'SW1');
    $('stpB').innerHTML=opts(ids,sws.some(s=>s.id===$('stpB').value&&s.id!==$('stpA').value)?$('stpB').value:sws.find(s=>s.id!==$('stpA').value)?.id);

    $('stpLinks').innerHTML=links.map((l,i)=>`<div data-l="${i}">${nm(l.a)} ${IF(l.cost)}${r.ports[i][l.a]} – ${nm(l.b)} ${IF(l.cost)}${r.ports[i][l.b]}
      <select aria-label="Link speed">${opts(Object.entries(COSTS).map(([c,t])=>[c,t+' (cost '+c+')']),l.cost)}</select>
      <button data-act="fail">${l.down?'Restore':'Fail'}</button> <button data-act="uni">${l.uni?'Restore BPDUs':'Drop BPDUs'}</button> <button data-act="dellink">Remove</button></div>`).join('');

    paint();
    showTerm();
    $('addLink').disabled=sws.length<2;
    $('stpNote').textContent=r.loop||msg||(sws.length?'':'Press + Add switch, then click two switches to link them.');
    $('mode').textContent='Mode: '+(rstp?'RSTP · switch to STP':'802.1D STP · switch to RSTP');
  }

  document.querySelector('.wrap').addEventListener('click',e=>{
    const act=e.target.id==='addSw'?'addsw':e.target.id==='addLink'?'addlink':e.target.id==='mode'?'mode':e.target.id==='rmLinks'?'rmlinks':e.target.id==='rmAll'?'rmall':e.target.dataset.term?'term':e.target.dataset.act;
    if(!act) return;
    msg='';
    const i=+e.target.closest('[data-i]')?.dataset.i;
    if(act==='term') term=e.target.dataset.term;
    if(act==='rmlinks'||act==='rmall'){ links=[]; since={}; was=null; }
    if(act==='rmall'){ sws=[]; Object.keys(con).forEach(k=>delete con[k]); [edge,pos].forEach(o=>Object.keys(o).forEach(k=>delete o[k])); }
    if(act==='addsw'){
      let n=1; while(sws.some(s=>s.id==='SW'+n)) n++;
      const s=make(n); while(sws.some(x=>x.mac===s.mac)) s.mac=s.mac.slice(0,-1)+'0';
      sws.push(s);
    }
    if(act==='addlink'){
      const a=$('stpA').value,b=$('stpB').value;
      const deg=id=>links.filter(l=>l.a===id||l.b===id).length;
      if(!a||a===b) msg='Pick two different switches.';
      else if(links.filter(l=>[l.a,l.b].includes(a)&&[l.a,l.b].includes(b)).length>=4) msg='Lab limit: 4 parallel links per switch pair.';
      else if(deg(a)>=8||deg(b)>=8) msg='Lab limit: 8 uplink ports per switch.'; else links.push({a,b,cost:4});
    }
    if(act==='dellink'||act==='delsw'){ since={}; was=null; }
    if(act==='fail'){ const l=links[+e.target.closest('[data-l]').dataset.l]; l.down=!l.down; msg=l.down&&!rstp?'Classic STP: an indirect failure also waits Max Age (20s), not simulated.':''; }
    if(act==='uni'){ const l=links[+e.target.closest('[data-l]').dataset.l]; l.uni=!l.uni; }
    if(act==='mode'){ rstp=!rstp; since={}; }
    if(['fast','guard','pc','rogue','reset'].includes(act)){
      const p=port(sws[i].id);
      if(act==='fast') p.fast=!p.fast;
      else if(act==='guard'){ p.guard=!p.guard; if(p.guard&&p.dev==='rogue switch'&&!p.filter&&!p.off){ p.err=true; msg='BPDU Guard shut the port.'; } }
      else if(act==='reset'){ p.dev=''; p.err=false; p.off=false; }
      else if(p.off&&(act==='pc'||act==='rogue')) msg='Port is shut down. Use no shutdown on fa0/24.';
      else if(p.err) msg='Port is err-disabled. Reset it first.';
      else { p.dev=act==='pc'?'PC':'rogue switch'; p.at=now(); p.err=act==='rogue'&&p.guard&&!p.filter;
        if(act==='rogue') msg=p.err?'BPDU Guard shut the port.':p.filter?'BPDU filter dropped the BPDUs. Port keeps forwarding, so a loop can form.':'BPDU received: PortFast lost, port runs normal STP.'; }
    }
    if(act==='dellink') links.splice(+e.target.closest('[data-l]').dataset.l,1);
    if(act==='delsw'){ const id=sws[i].id; delete edge[id]; delete con[id]; delete pos[id]; sws.splice(i,1); links=links.filter(l=>l.a!==id&&l.b!==id); }
    if(act==='primary'||act==='secondary') setRoot(sws[i], act==='secondary');
    render();
  });
  document.querySelector('.wrap').addEventListener('change',e=>{
    const l=e.target.closest('[data-l]'), s=e.target.closest('[data-i]');
    if(l) links[+l.dataset.l].cost=+e.target.value;
    else if(s) msg=edit(+s.dataset.i, e.target.dataset.f, e.target.value);
    else return;
    render();
  });
  render();
  $('stpSwitches').addEventListener?.('toggle',e=>{ const id=e.target.dataset.id; e.target.open?open.add(id):open.delete(id); },true);
  function bar(el){
    const box=document.createElement('div'), th=document.createElement('div');
    box.className='sc'; th.className='sc-thumb';
    // the wrapper takes over stickiness from the scrolling panel
    if(el.classList.contains('stp-sim')){ box.classList.add('sc-sim'); }
    el.before(box); box.append(el,th); el.classList.add('has-bar');
    let h=0; const move=gsap.quickTo(th,'y',{duration:.25,ease:'power2.out'});
    const sync=()=>{
      const max=el.scrollHeight-el.clientHeight;
      th.style.display=max>1?'block':'none';
      h=Math.max(24,el.clientHeight**2/el.scrollHeight||0); th.style.height=h+'px';
      move(max>0?el.scrollTop/max*(el.clientHeight-h):0);
    };
    el.addEventListener('scroll',sync); new ResizeObserver(sync).observe(el); new MutationObserver(sync).observe(el,{childList:true,subtree:true,characterData:true});
    th.addEventListener('pointerdown',e=>{
      const y=e.clientY, top=el.scrollTop; th.setPointerCapture(e.pointerId);
      th.onpointermove=m=>el.scrollTop=top+(m.clientY-y)*(el.scrollHeight-el.clientHeight)/(el.clientHeight-h);
      th.onpointerup=th.onpointercancel=()=>th.onpointermove=null;
    });
    el.addEventListener('pointerenter',()=>gsap.to(th,{opacity:.9,duration:.2}));
    el.addEventListener('pointerleave',()=>gsap.to(th,{opacity:.45,duration:.2}));
  }
  if(document.createElement && !document.querySelector('.stp-left')){
    const q=s=>document.querySelector(s), left=q('.stp-cols>div'), sim=q('.stp-sim');
    left.classList.add('stp-left'); left.prepend(q('.stp-bar')); left.insertBefore?.(q('.stp-result'),q('#stpSwitches')); sim.append(q('.term'));
    q('.stp-bar').append(q('#stpNote'));
    if(window.gsap) ['.stp-left','#bpduLog','#termOut'].forEach(s=>bar(q(s)));
  }
  if(typeof setInterval==='function') setInterval(paint,500).unref?.();
})();
