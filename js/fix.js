(()=>{
const q=s=>document.querySelector('#fix '+s),out=q('pre'),inp=q('input');
const M='255.255.255.0',up=c=>!c.down;
// each fault gets a random-number picker r(list) and returns one ticket
const F=[
r=>{const a=r([1,3,5]),k='fa0/'+(a+1),v=r([10,20,30]);return{name:'Silent port',story:`PC1 cannot ping PC2. Both belong to VLAN ${v}.`,net:['PC1 Fa0/'+a,'SW1','PC2 '+k],ifs:{['fa0/'+a]:{vlan:v},[k]:{vlan:v,down:1}},ping:`192.168.${v}.12`,ok:s=>up(s.ifs[k])&&up(s.ifs['fa0/'+a])&&s.ifs[k].vlan===v&&s.ifs['fa0/'+a].vlan===v,hint:'Look for an administratively down port.',fix:['configure terminal','interface '+k,'no shutdown']}},
r=>{const a=r([2,4,6]),k='fa0/'+(a+1),v=r([10,20,30]);return{name:'Wrong room',story:'PC2 moved desks. Link light is on, ping still fails.',net:['PC1 Fa0/'+a,'SW1','PC2 '+k],ifs:{['fa0/'+a]:{vlan:v},[k]:{vlan:v+r([1,5,89])}},ping:`192.168.${v}.12`,ok:s=>up(s.ifs[k])&&up(s.ifs['fa0/'+a])&&s.ifs[k].vlan===v&&s.ifs['fa0/'+a].vlan===v,hint:'Compare the VLAN of both ports.',fix:['configure terminal','interface '+k,'switchport access vlan '+v]}},
r=>{const n=r([1,5,9]),ip=`192.168.${n}.1`,h=r([100,150,200]);return{dev:'R1',name:'Short mask',story:`PC1 is 192.168.${n}.${h}/24 and cannot reach gateway ${ip}.`,net:['PC1 .'+h,'SW1','R1 g0/0'],ifs:{'g0/0':{ip,mask:'255.255.255.'+r([192,224])}},ping:`192.168.${n}.${h}`,ok:s=>up(s.ifs['g0/0'])&&s.ifs['g0/0'].ip===ip&&s.ifs['g0/0'].mask===M,hint:'Does the gateway subnet include the PC?',fix:['configure terminal','interface g0/0','ip address '+ip+' '+M]}},
r=>{const n=r([2,6,8]),h=r([10,20,30]),gw=`10.0.${n}.1`;return{dev:'R1',name:'Address clash',story:`PC1 (10.0.${n}.${h}) reports an IP conflict. The gateway should be ${gw}.`,net:['PC1 .'+h,'SW1','R1 g0/0'],ifs:{'g0/0':{ip:`10.0.${n}.${h}`,mask:M}},ping:`10.0.${n}.${h}`,ok:s=>up(s.ifs['g0/0'])&&s.ifs['g0/0'].ip===gw&&s.ifs['g0/0'].mask===M,hint:'Which address is the router using?',fix:['configure terminal','interface g0/0','ip address '+gw+' '+M]}},
r=>{const n=r([50,60,70]),gw=`192.168.${n}.1`;return{name:'Lost switch',story:`SW1 (192.168.${n}.2) cannot reach the server 172.16.0.10 through router ${gw}.`,net:['SW1 .2','R1 .1','Server'],ifs:{vlan1:{ip:`192.168.${n}.2`,mask:M}},gw:`192.168.${n}.${r([11,100,254])}`,ping:'172.16.0.10',ok:s=>s.gw===gw&&up(s.ifs.vlan1),hint:'Where does the switch send traffic for other networks?',fix:['configure terminal','ip default-gateway '+gw]}},
r=>{const v=r([20,30,40]),k=r(['g0/1','g0/2']);return{name:'Trunk block',story:`VLAN ${v} users on SW1 cannot reach VLAN ${v} on SW2. VLAN 10 works.`,net:['PC1 VLAN '+v,'SW1 '+k,'SW2'],ifs:{'fa0/1':{vlan:v},[k]:{trunk:['10']}},ping:`192.168.${v}.20`,ok:s=>up(s.ifs[k])&&s.ifs[k].trunk.includes(''+v)&&s.ifs[k].trunk.includes('10')&&up(s.ifs['fa0/1'])&&s.ifs['fa0/1'].vlan===v,hint:'Check which VLANs the trunk carries.',fix:['configure terminal','interface '+k,'switchport trunk allowed vlan add '+v]}},
r=>{const n=r([20,30,40]),net=`172.16.${n}.0`;return{dev:'R1',name:'No way there',story:`R1 cannot reach 172.16.${n}.10 behind R2 (next hop 10.1.1.2).`,net:['R1 g0/1','10.1.1.0/30','R2'],ifs:{'g0/1':{ip:'10.1.1.1',mask:'255.255.255.252'}},routes:[],ping:`172.16.${n}.10`,ok:s=>up(s.ifs['g0/1'])&&s.ifs['g0/1'].ip==='10.1.1.1'&&s.routes.includes(net+' '+M+' 10.1.1.2'),hint:'Is there a route to that network?',fix:['configure terminal','ip route '+net+' '+M+' 10.1.1.2']}},
r=>{const k='fa0/'+r([7,8,9]);return{name:'Speed trap',story:'The PC card is fixed at 100 Mbps. Its link stays down.',net:['PC1 100M','SW1 '+k,'Server'],ifs:{[k]:{vlan:1,speed:'10'}},ping:'192.168.1.50',ok:s=>up(s.ifs[k])&&['100','auto'].includes(s.ifs[k].speed),hint:'Compare the port speed with the PC.',fix:['configure terminal','interface '+k,'speed auto']}}];

const pool=[];F.forEach((f,i)=>{const path=[];let more=true;while(more){let k=0;const size=[];
 const tk=f(l=>{size[k]=l.length;path[k]=path[k]||0;return l[path[k++]]});tk.id=i+':'+path.join('.');pool.push(tk);
 more=false;for(let j=size.length-1;j>=0;j--){if(++path[j]<size[j]){more=true;break}path[j]=0}}});
const sig=x=>x.story+x.net.join();
const uniq=new Set();for(let i=pool.length-1;i>=0;i--){const k=sig(pool[i]);if(uniq.has(k))pool.splice(i,1);else uniq.add(k)}
let prac={done:[],seen:[]};try{prac=Object.assign(prac,JSON.parse(localStorage.getItem('noshut-practice')))}catch(e){}
const keep=()=>{try{localStorage.setItem('noshut-practice',JSON.stringify(prac))}catch(e){}};
const rng=seed=>()=>(seed=(seed*48271)%2147483647)/2147483647;
const ymd=d=>d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
const now=new Date(),today=ymd(now),yest=ymd(new Date(now.getFullYear(),now.getMonth(),now.getDate()-1));
let seed=1;for(const c of today)seed=(seed*31+c.charCodeAt(0))%2147483647;
const R=rng(seed||1),pick=l=>l[Math.floor(R()*l.length)];
const types=F.map((f,i)=>[R(),i]).sort((a,b)=>a[0]-b[0]).slice(0,3).map(x=>F[x[1]]);
const daily=types.map(f=>f(pick));
let save={};try{save=JSON.parse(localStorage.getItem('noshut-fix'))||{}}catch(e){}
if(save.day!==today)save={day:today,done:[0,0,0],hints:0,answers:0,streak:save.streak||0,last:save.last};
const store=()=>{try{localStorage.setItem('noshut-fix',JSON.stringify(save))}catch(e){}};
const all=()=>save.done.every(Boolean);
let next_,n=0,t,s,mode,port,asked,hist=[],h=0;
const say=x=>{out.textContent+=x+'\n';out.scrollTop=out.scrollHeight};
const prm=()=>(t.dev||'SW1')+['#','(config)#','(config-if)#'][mode];
const result=()=>`NoShut ${now.getDate()} ${now.toLocaleString('en',{month:'short'})}: 3/3, hints ${save.hints}, answers ${save.answers}`;
const paint=ok=>{if(ok!==undefined)q('.fx-net').classList.toggle('up',ok);const live=q('.fx-net').classList.contains('up');
 q('label span').textContent=prm();q('.fx-state').textContent=live?'Link up. Ticket closed.':'Link down.';
 const streak=save.last===today||save.last===yest?save.streak:0;
 q('.fx-score').textContent=`Today ${save.done.filter(Boolean).length}/3. Streak ${streak} ${streak===1?'day':'days'}.`;
 q('.fx-tabs').querySelectorAll('button').forEach((b,i)=>{if(i<3){b.textContent=(i+1)+(save.done[i]?' ✓':'');b.setAttribute('aria-pressed',i===n)}else{b.disabled=!all();b.setAttribute('aria-pressed',n===3)}});
 bar();q('.fx-report').hidden=!all();q('.fx-result').textContent=all()?result():''};
const load=(i,ticket)=>{clearTimeout(next_);n=i;t=ticket||daily[i];s=JSON.parse(JSON.stringify({ifs:t.ifs,gw:t.gw,routes:t.routes}));mode=0;port=null;asked=0;
 q('h3').textContent=t.name;q('.fx-story').textContent=t.story;q('.fx-net').querySelectorAll('span').forEach((e,k)=>e.textContent=t.net[k]);
 q('.fx-answer').textContent='Show answer';out.textContent='';say('Console connected to '+(t.dev||'SW1')+'.');paint(!!(n<3&&save.done[n]));
 const at=prac.done.indexOf(t.id);if(n===3&&at<0)q('h3').textContent=`Question ${prac.done.length+1}: ${t.name}`;
 if(n===3&&at>=0){q('h3').textContent=`Review ${at+1} of ${prac.done.length}: ${t.name}`;say('You solved this one. Commands that fix it:');t.fix.forEach(x=>say('  '+x));paint(true)}};
const review=step=>{const at=n===3?prac.done.indexOf(t.id):-1,i=at<0?prac.done.length-1:at+step;
 if(step>0&&(at<0||i>=prac.done.length))return practice();const x=pool.find(x=>x.id===prac.done[i]);if(x)load(3,x)};
const practice=()=>{const today_=daily.map(sig),left=pool.filter(x=>!prac.done.includes(x.id)&&!today_.includes(sig(x)));
 // the pending question stays until it is solved, even after a reload
 let x=left.find(x=>x.id===prac.cur);
 if(!x){if(!left.length)return say('No new practice questions left today. Press "Restart practice" to go again.');
  x=left[Math.floor(Math.random()*left.length)];prac.cur=x.id;keep()}
 load(3,x)};
const bar=()=>{const c=pool.filter(x=>prac.done.includes(x.id)).length;q('progress').max=pool.length;q('progress').value=c;q('.fx-count').textContent=`Practice solved ${c} of ${pool.length}`;q('.fx-restart').hidden=!c;
 const at=n===3&&t?prac.done.indexOf(t.id):-1;q('.fx-prev').disabled=!all()||!c||at===0;q('.fx-next').disabled=!all()||n===3&&at<0};
// IOS style short forms: "sh ip int br", "conf t", "no shut"
const is=(w,c)=>{const k=c.split(' ');return w.length===k.length&&k.every((x,i)=>x.startsWith(w[i]))};
const bad=()=>say("% Invalid input detected. Type ? for commands.");
const exec=w=>{const e=Object.entries(s.ifs),r=t.dev==='R1';
 if(is(w,'show ip interface brief'))return e.forEach(([k,c])=>say(k.padEnd(8)+(c.ip||'unassigned').padEnd(16)+(c.down?'administratively down':c.speed==='10'?'down':'up')));
 if(!r&&is(w,'show vlan brief'))return e.forEach(([k,c])=>c.vlan&&say('VLAN '+c.vlan+'  '+k));
 if(!r&&is(w,'show interfaces trunk'))return e.forEach(([k,c])=>c.trunk&&say(k+'  trunking  allowed: '+c.trunk.join(',')));
 if(!r&&is(w,'show interfaces status'))return e.forEach(([k,c])=>say(k.padEnd(8)+(c.down?'disabled':c.speed==='10'?'notconnect':'connected').padEnd(12)+'speed '+(c.speed||'auto')));
 if(r&&is(w,'show ip route')){e.forEach(([k,c])=>say('C  '+c.ip+' '+c.mask+', '+k));return s.routes.forEach(x=>say('S  '+x))}
 if(is(w,'show running-config')){e.forEach(([k,c])=>say(['interface '+k,c.vlan>1&&' switchport access vlan '+c.vlan,c.trunk&&' switchport mode trunk\n switchport trunk allowed vlan '+c.trunk.join(','),c.ip&&' ip address '+c.ip+' '+c.mask,c.speed&&' speed '+c.speed,c.down&&' shutdown'].filter(Boolean).join('\n')));if(s.gw)say('ip default-gateway '+s.gw);return (s.routes||[]).forEach(x=>say('ip route '+x))}
 if(is(w,'show history'))return hist.slice(-10).forEach(x=>say('  '+x));
 if(w.length===2&&'ping'.startsWith(w[0])){const ok=w[1]===t.ping&&!!t.ok(s);say(ok?'!!!!!\nSuccess rate is 100 percent':'.....\nSuccess rate is 0 percent');
  if(ok&&n===3&&!prac.done.includes(t.id)){prac.done.push(t.id);keep();say('Solved. Next question loading.');next_=setTimeout(practice,1800)}
  if(ok&&n<3&&!save.done[n]){save.done[n]=1;if(all()){save.streak=save.last===yest?save.streak+1:1;save.last=today}store()}return paint(ok)}
 bad()};
const run=line=>{say(prm()+' '+line);const w=line.toLowerCase().trim().split(/\s+/);if(!w[0])return;hist.push(line.trim());h=hist.length;
 if(w[0]==='?')return say(`show ip interface brief, show running-config, show history, ${t.dev==='R1'?'show ip route':'show vlan brief, show interfaces trunk, show interfaces status'}, ping ${t.ping}, configure terminal, interface <name>, end, exit\nIn config mode put "do" before show and ping.`);
 if(w[0]==='do'){if(!mode||w.length<2)return bad();return exec(w.slice(1))}
 if(is(w,'end')){mode=0;return paint()}
 if(is(w,'exit')){mode=Math.max(0,mode-1);return paint()}
 if(!mode){if(is(w,'enable'))return;if(is(w,'configure terminal')){mode=1;return paint(false)}return exec(w)}
 if(w[0].startsWith('sh')&&'show'.startsWith(w[0])||w[0]==='ping')return say('% Invalid input. In config mode use: do '+line.trim());
 if(w[0].length>2&&'interface'.startsWith(w[0])){const m=w.slice(1).join('').match(/^([a-z]+)(\d+\/\d+)$/),k=m&&Object.keys(s.ifs).find(x=>x[0]===m[1][0]&&x.endsWith(m[2]));if(!k)return say('% Invalid interface');port=k;mode=2;return paint()}
 if(!s.routes===false&&w.length===5&&is(w.slice(0,2),'ip route')){s.routes.push(w.slice(2).join(' '));return paint(false)}
 if(s.gw&&w.length===3&&is(w.slice(0,2),'ip default-gateway')){s.gw=w[2];mode=1;return paint(false)}
 if(mode!==2)return bad();
 const c=s.ifs[port],a=w[w.length-1];
 if(is(w,'shutdown'))c.down=1;else if(is(w,'no shutdown'))delete c.down;
 else if(!c.trunk&&is(w.slice(0,3),'switchport access vlan')&&w.length===4&&+a>0&&+a<4095)c.vlan=+a;
 else if(c.trunk&&w.length===6&&is(w.slice(0,5),'switchport trunk allowed vlan add'))c.trunk.push(...a.split(','));
 else if(c.trunk&&w.length===5&&is(w.slice(0,4),'switchport trunk allowed vlan'))c.trunk=a.split(',');
 else if(c.ip&&w.length===4&&is(w.slice(0,2),'ip address')){c.ip=w[2];c.mask=w[3]}
 else if(w.length===2&&'speed'.startsWith(w[0])&&['10','100','auto'].includes(a))c.speed=a;
 else return bad();
 paint(false)};
['1','2','3','Practice'].forEach((x,i)=>{const b=document.createElement('button');b.type='button';b.textContent=x;b.onclick=()=>i<3?load(i):practice();q('.fx-tabs').append(b)});
q('.fx-hint').onclick=()=>{if(n<3){save.hints++;store()}say('Hint: '+t.hint);paint()};
q('.fx-answer').onclick=e=>{if(!asked){asked=1;say('Think first. What does the symptom rule out? Which show command tests your guess?\nStill stuck? Press "Show it anyway".');e.target.textContent='Show it anyway';return}
 if(asked===1&&n<3){save.answers++;store()}asked=2;say('Answer:');t.fix.forEach(x=>say('  '+x));say('  end\n  ping '+t.ping);paint()};
q('.fx-prev').onclick=()=>review(-1);q('.fx-next').onclick=()=>review(1);
q('.fx-restart').onclick=()=>{prac={done:[]};keep();n===3?practice():paint()};
q('.fx-reset').onclick=()=>load(n,t);
q('.fx-copy').onclick=e=>navigator.clipboard&&navigator.clipboard.writeText(result()).then(()=>e.target.textContent='Copied');
inp.onkeydown=e=>{const up_=e.key==='ArrowUp'||e.ctrlKey&&e.key==='p',dn=e.key==='ArrowDown'||e.ctrlKey&&e.key==='n';
 if(e.key==='Enter'){run(inp.value);inp.value=''}
 else if(up_||dn){e.preventDefault();h=Math.max(0,Math.min(hist.length,h+(up_?-1:1)));inp.value=hist[h]||''}};
load(Math.max(0,save.done.indexOf(0)));
})()
