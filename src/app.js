// AI safety’s open questions: page logic.
// Positions and replies are stored in Cloud Firestore and people sign in with Google (Firebase).
// config.js (written by build.mjs) holds the Firebase web settings. They are public by design:
// firestore.rules controls who can change what.
(()=>{
'use strict';
const CFG=window.SITE_CONFIG||{};


const A5=['Strongly disagree','Somewhat disagree','Neither agree nor disagree','Somewhat agree','Strongly agree'];
const Q=[
{id:'pace-pause',g:'Messaging',k:'Position',t:'Pace or pause',s:'“Pace” is better language than “pause” for the AI safety movement.',o:A5},
{id:'si-statement',g:'Messaging',k:'Position',t:'Signing the Statement on Superintelligence',s:'Signing the Statement on Superintelligence is a good thing.',o:A5,n:'The statement calls for a prohibition on developing superintelligence until there is broad scientific consensus that it can be done safely and controllably, and strong public buy-in.',l:['Read the statement','https://superintelligence-statement.org']},
{id:'lead-extinction',g:'Messaging',k:'Position',t:'Leading with extinction risk',s:'The AI safety movement should lead with extinction risk, as opposed to job loss, harm to children, scams, etc.',o:A5},
{id:'chips',g:'Governments',k:'Position',t:'Chip exports to China',s:'The U.S. should restrict AI chip exports to China.',o:A5},
{id:'us-pause',g:'Governments',k:'Position',t:'U.S. pauses unilaterally',s:'The U.S. should unilaterally pause frontier AI development.',o:A5},
{id:'treaty',g:'Governments',k:'Forecast',t:'A U.S.–China treaty',s:'A U.S.–China treaty on AI is more likely than not.',o:A5},
{id:'who-leads',g:'Governments',k:'Position',t:'Companies or government in the lead',s:'It’s better for frontier AI development to be led by government than by private companies.',o:A5},
{id:'lab-pause',g:'Labs',k:'Position',t:'One lab pauses unilaterally',s:'An individual frontier U.S. lab should unilaterally pause.',o:A5},
{id:'quit-labs',g:'Labs',k:'Position',t:'Quitting frontier labs',s:'People at frontier labs should quit, whatever their role.',o:A5,n:'Put another way: are there any net-positive roles at frontier labs right now?'},
{id:'public-consent',g:'Labs',k:'Position',t:'Building without public support',s:'Labs should build superintelligence if they think it’s safe, even if most of the public isn’t on board.',o:A5,r:'public-stop'},
{id:'public-stop',g:'Labs',k:'Position',t:'Stopping when the public says no',s:'An AI company should not continue AI development, regardless of what competitors do, if the majority of the public has made clear it does not want development to continue.',o:A5,r:'public-consent'},
{id:'anthropic-mistake',g:'Labs',k:'Look-back',t:'Was creating Anthropic a mistake',s:'At the current moment, it looks like the creation of Anthropic was a mistake.',o:A5},
{id:'anthropic-better',g:'Labs',k:'Position',t:'Anthropic vs. OpenAI and Google on safety',s:'Anthropic is approaching safety meaningfully better than OpenAI and Google.',o:A5,r:'anthropic-mistake'},
{id:'open-weights',g:'Labs',k:'Position',t:'Open or closed frontier models',s:'It’s better for models at the frontier to be open than closed.',o:A5,n:'Open means the model’s weights are published, so anyone can download, run and change it.'},
{id:'alignment-research',g:'Alignment',k:'Position',t:'Is alignment research net good',s:'Alignment research is net good for the world.',o:A5,n:'This may come down to how likely you think it is that superintelligence is inherently too risky to pursue.',r:'alignment-difficulty'},
{id:'alignment-difficulty',g:'Alignment',k:'Forecast',t:'How hard alignment will be',s:'Alignment is likely to be hard.',o:A5,r:'alignment-research'},
{id:'ai-does-alignment',g:'Alignment',k:'Forecast',t:'AI doing the alignment work',s:'AI systems can do most of the alignment work needed for superintelligence.',o:A5,r:'alignment-difficulty'},
{id:'detect-deception',g:'Alignment',k:'Forecast',t:'Knowing smarter AI won’t deceive us',s:'We’ll likely find a way to be sure that smarter-than-human AIs won’t deceive us.',o:A5}
];
const QI=Object.fromEntries(Q.map(q=>[q.id,q]));
const has=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(QI,id);
const S={fb:null,dbState:'wait',me:null,authUser:null,authReady:false,owner:null,qdocs:{},names:{},gotQ:false,gotM:false,liveQ:false,liveM:false,people:Object.create(null),msgs:[],got:false,live:false,failed:'',sel:Q[0].id,f:{},drafts:{},cx:{},ad:{},reply:null,sug:false,builtOwner:null,editName:false,acctMsg:'',busy:false,open:null,addMsg:'',addH:null,wantOpen:null,seen:null,sg:{key:'',unsub:null,mine:[],all:[],got:false,err:'',open:false,want:false,busy:false,msg:''}};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=s=>String(s).replace(/[^A-Za-z0-9_-]/g,'_');
const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const num=v=>typeof v==='number'&&isFinite(v)?v:0;
const millis=v=>v&&typeof v.toMillis==='function'?v.toMillis():0;
const clip=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pend=new Set();
const MAX_REPLIES=50;
const MAX_SUGG=20;
const MAX_CHANGES=20;
// Changes of view are recorded from this date. A position first posted earlier may have moved before then, so
// for those the last save, not the first post, is the earliest date we know the old stance was held.
const TRACKED=Date.UTC(2026,11,25);
let ptr=false,timer=0;

// Keeps answers for known questions only, with the same length limits as the database rules.
function cleanAnswers(a){
  const out={};
  if(a&&typeof a==='object')for(const q of Q){const v=a[q.id];if(v&&typeof v==='object'&&Number.isInteger(v.s)&&v.s>=0&&v.s<5)out[q.id]={s:v.s,w:str(v.w,1500).trim(),c:str(v.c,1000).trim(),u:v.u===true,t:num(v.t)};}
  return out;
}
function isOwner(){return !!(S.me&&S.owner===S.me);}
function ownerId(){return S.owner;}
function myName(){const p=S.me&&S.people[S.me];return p?p.n:'';}
function stance(u,qid){const p=u&&S.people[u];const a=p&&p.a[qid];return a?a.s:null;}
function nm(u){return u===S.me?'You':((S.people[u]&&S.people[u].n)||'Someone');}
function canPost(){return !!(S.fb&&S.me&&S.live&&myName());}
function when(t){if(!t)return '';const d=new Date(t),n=new Date();return d.toLocaleDateString(undefined,d.getFullYear()===n.getFullYear()?{month:'short',day:'numeric'}:{month:'short',day:'numeric',year:'numeric'});}
// "Posted Dec 14", plus "edited Dec 20" when the position was changed on a later day.
function dated(a){
  const f=a.f||a.t;if(!f)return '';
  let s='Posted '+when(f);
  if(a.t&&when(a.t)!==when(f))s+=' · edited '+when(a.t);
  return s;
}
function act(u,qid){let t=S.people[u].a[qid].t;for(const m of S.msgs)if(m.q===qid&&m.to===u&&m.t>t)t=m.t;return t;}

// ---- New replies to you ----
// A reply is for you if it's under your position, or if it's the position's author writing back in a thread
// you had already posted in. It stops being new once you open it from the list, mark all as read, or post in
// that thread after it. What you've read is kept in this browser only, so another device keeps its own count.
function seen(){
  if(S.seen&&S.seen.u===S.me)return S.seen;
  let v=null;
  try{v=JSON.parse(localStorage.getItem('seen:'+S.me));}catch(_){}
  return S.seen={u:S.me,all:num(v&&v.all),ids:new Set(v&&Array.isArray(v.ids)?v.ids:[])};
}
function saveSeen(){
  const v=S.seen;
  try{localStorage.setItem('seen:'+v.u,JSON.stringify({all:v.all,ids:[...v.ids]}));}catch(_){}// storage off: lasts until reload
}
const mkey=m=>m.by+'/'+m.id;
function news(){
  if(!S.me||!S.got)return [];
  const v=seen(),first={},last={},th=m=>m.q+'/'+m.to;
  for(const m of S.msgs)if(m.by===S.me&&m.to){const k=th(m);first[k]=Math.min(first[k]||Infinity,m.t);last[k]=Math.max(last[k]||0,m.t);}
  return S.msgs.filter(m=>{
    if(!m.to||m.by===S.me||m.t<=v.all||v.ids.has(mkey(m)))return false;
    const k=th(m);
    return (m.to===S.me||(m.by===m.to&&first[k]<m.t))&&!(last[k]>m.t);
  }).sort((a,b)=>b.t-a.t);
}
function newsHTML(){
  const n=news();if(!n.length)return '';
  return `<div class="news"><h2>${n.length} new ${n.length===1?'reply':'replies'} to you</h2><ul>${n.slice(0,5).map(m=>`<li><button type="button" class="linkbtn sm" id="n-${safe(m.by)}-${safe(m.id)}" data-news="${esc(m.id)}" data-by="${esc(m.by)}">${esc(nm(m.by))} on “${QI[m.q].t}”</button><span class="small">${esc(clip(m.x,90))}</span></li>`).join('')}</ul>${n.length>5?`<p class="small">And ${n.length-5} more</p>`:''}<button type="button" class="linkbtn sm" id="n-all">Mark all as read</button></div>`;
}
function openNews(d){
  const m=S.msgs.find(x=>x.id===d.news&&x.by===d.by);if(!m)return;
  seen().ids.add(mkey(m));saveSeen();
  const a=document.activeElement;if(a)a.blur();
  if(m.q!==S.sel){select(m.q);location.hash=m.q;}
  refresh();
  const id='m-'+safe(m.by)+'-'+safe(m.id),el=document.getElementById(id);
  if(el){el.tabIndex=-1;el.focus({preventScroll:true});}
  jump(id);
}
function readAll(){
  const v=seen();
  for(const m of news())v.all=Math.max(v.all,m.t);
  saveSeen();refresh();
}
// Marked as read in another tab.
addEventListener('storage',e=>{if(S.me&&(e.key===null||e.key==='seen:'+S.me)){S.seen=null;refresh();}});

// ---- Changes of view ----
// When someone picks a different stance, the old one is kept with its date, what changed their mind and the reply they credit.
function changesOf(h){
  if(!h||typeof h!=='object')return [];
  const ok=n=>Number.isInteger(n)&&n>=0&&n<5;
  return Object.keys(h).filter(id=>h[id]&&typeof h[id]==='object'&&ok(h[id].s)&&ok(h[id].n)).map(id=>{const v=h[id];return {id,s:v.s,n:v.n,x:str(v.x,1000),r:str(v.r,200),b:millis(v.b),t:millis(v.t)};}).sort((a,b)=>b.t-a.t);
}
function heldSince(a){return a.h.length?a.h[0].t:a.f&&a.f>=TRACKED?a.f:a.t;}
function changesHTML(u,q){
  const a=S.people[u].a[q.id];if(!a.h.length)return '';
  const at=(s,t)=>`<b>${q.o[s]}</b>${t?` (${when(t)})`:''}`;
  const who=u===ownerId()?'my':u===S.me?'your':'their';
  return `<div class="chgs"><h4>How ${who} view changed</h4><ul>${a.h.map(c=>{
    const m=c.r&&S.msgs.find(m=>m.q===q.id&&mkey(m)===c.r);
    return `<li><p>${at(c.s,c.b)} → ${at(c.n,c.t)}</p>${c.x?`<p class="tx"><span class="cl">What changed ${who} mind:</span> ${esc(c.x)}</p>`:''}${m?`<button type="button" class="linkbtn sm" id="hc-${safe(u)}-${safe(c.id)}" data-jump="m-${safe(m.by)}-${safe(m.id)}">Credits ${m.by===S.me?'your':esc(nm(m.by))+'’s'} reply</button>`:''}${u===S.me&&S.live?`<button type="button" class="linkbtn sm" id="hd-${safe(c.id)}" data-hdel="${esc(c.id)}">Remove</button>`:''}</li>`;}).join('')}</ul></div>`;
}
async function delChange(b){
  if(!canPost()||!arm(b))return;
  const {F}=S.fb;
  b.disabled=true;
  try{await F.updateDoc(qref(S.sel),new F.FieldPath('a',S.me,'h',b.dataset.hdel),F.deleteField());}
  catch(e){if(b.isConnected){b.disabled=false;delete b.dataset.armed;b.textContent=errText(e);}}
}
// Shows the "What changed your mind?" fields only while the form holds a different stance from the saved one.
function paintChange(){
  const box=$('#cbox');if(!box)return;
  const sv=saved(),v=readForm();
  box.hidden=!sv||v.s==null||v.s===sv.s;
  const sel=$('#cr');if(box.hidden||document.activeElement===sel)return;
  const ms=S.msgs.filter(m=>m.q===S.sel&&m.by!==S.me).sort((a,b)=>(b.to===S.me)-(a.to===S.me)||b.t-a.t);
  const cur=(S.f[S.sel]&&S.f[S.sel].r)||'';
  sel.innerHTML='<option value="">No particular reply</option>'+ms.map(m=>`<option value="${esc(mkey(m))}">${esc(nm(m.by))}: ${esc(clip(m.x,70))}</option>`).join('');
  sel.value=ms.some(m=>mkey(m)===cur)?cur:'';
  $('#crw').hidden=!ms.length;
}

function paintList(){
  const ae=document.activeElement,aid=ae&&$('#list').contains(ae)?ae.id:'';
  let h='',g='';
  const own=ownerId(),nw=news();
  for(const q of Q){
    if(q.g!==g){if(g)h+='</ul>';g=q.g;h+=`<h2 class="gh">${g}</h2><ul>`;}
    const ms=stance(own,q.id),ys=S.me&&S.me!==own?stance(S.me,q.id):null;
    const c=[0,0,0,0,0];let tot=0;
    for(const u of Object.keys(S.people)){const a=S.people[u].a[q.id];if(a){c[a.s]++;tot++;}}
    const mx=Math.max(1,...c),nr=S.msgs.filter(m=>m.q===q.id).length;
    let rm=!S.got?(S.dbState==='wait'&&!S.failed?'Loading…':''):(ms==null?'My view: not set yet':'Me: '+q.o[ms]);
    if(tot)rm+=` · ${tot} ${tot===1?'position':'positions'}`;
    if(nr)rm+=` · ${nr} ${nr===1?'reply':'replies'}`;
    const nn=nw.filter(m=>m.q===q.id).length;if(nn)rm+=` <span class="new">${nn} new</span>`;
    const on=q.id===S.sel;
    h+=`<li><a class="row${on?' on':''}" id="r-${q.id}" href="#${q.id}"${on?' aria-current="true"':''}><span class="rt">${q.t}</span><span class="rm">${rm}</span><span class="hist" aria-hidden="true">${c.map((n,i)=>`<i class="${i===ms?'m':''}${i===ys?' y':''}"><b style="height:${n?Math.max(14,Math.round(n/mx*100)):0}%"></b></i>`).join('')}</span></a></li>`;
  }
  const ns=isOwner()&&S.sg.got?S.sg.all.length:0;
  const cta=isOwner()?`<button type="button" class="linkbtn" id="sg-cta" data-sgopen="1">Suggested questions${S.sg.got?` (${ns})`:''}</button>`:`Missing a question? <button type="button" class="linkbtn" id="sg-cta" data-sgopen="1">Suggest one</button>`;
  $('#list').innerHTML=`<div>${h}</ul><p class="sgcta">${cta}</p></div>`;
  if(aid){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}
}

function buildDetail(){
  const q=QI[S.sel],i=Q.indexOf(q),pv=Q[(i+Q.length-1)%Q.length],nx=Q[(i+1)%Q.length],o=isOwner();
  S.builtOwner=o;
  $('#detail').innerHTML=`<div>
<nav class="nav" aria-label="Question navigation"><a href="#${pv.id}">← Previous</a><span>${i+1} of ${Q.length}</span><a href="#${nx.id}">Next →</a></nav>
<p class="tags"><span>${q.g}</span><span>${q.k}</span></p>
<h2 id="dq">${q.s}</h2>
${q.n?`<p class="ctx">${q.n}${q.l?` <a href="${q.l[1]}" target="_blank" rel="noopener">${q.l[0]}</a>`:''}</p>`:''}
${q.r?`<p class="ctx">Related: <a href="#${q.r}">${QI[q.r].t}</a></p>`:''}
<h3 class="sh">Where people stand</h3>
<div class="spec" id="spec"></div>
<section id="mine" aria-label="My view"></section>
<div class="addbar" id="addbar" hidden></div>
<form class="you" id="you" novalidate hidden>
<h3 id="yh">${o?'Set my view':'Where do you stand?'}</h3>
<p class="small">${o?'Visitors see this as “My view” at the top of the question.':'Your display name and answer are public.'}</p>
<div class="opts" role="radiogroup" aria-labelledby="yh">${q.o.map((x,j)=>`<input type="radio" name="st" id="st${j}" value="${j}"><label for="st${j}">${x}</label>`).join('')}</div>
<div id="cbox" class="cbox" hidden><label class="fl" for="cw">What changed ${o?'my':'your'} mind? (optional)</label>
<textarea id="cw" rows="2" maxlength="1000"></textarea>
<div id="crw"><label class="fl" for="cr">Credit a reply (optional)</label><select id="cr"></select></div>
<p class="small">The earlier position and both dates will show publicly under the new one.</p></div>
<label class="fl" for="why">${o?'My main reasons':'Your main reason'}</label>
<textarea id="why" rows="4" maxlength="1500"></textarea>
<label class="fl" for="chg">What would change ${o?'my':'your'} mind?</label>
<textarea id="chg" rows="2" maxlength="1000"></textarea>
<label class="ck"><input type="checkbox" id="uns"> <span>I’m not sure what would change my mind, but I’m open to hearing arguments.</span></label>
<div class="act"><button class="btn" id="save" type="submit">Save</button><button class="btn alt" id="clr" type="button" hidden>Remove</button><button class="linkbtn" id="fclose" type="button">Cancel</button><span id="fmsg" role="status"></span></div>
<p class="small" id="fnote" hidden></p>
</form>
<section id="talk" aria-label="Discussion"></section></div>`;
  S.addH=null;fillForm();paintSpec();paintRegions();paintAdd();
}

function paintSpec(){
  const el=$('#spec');if(!el)return;
  const ae=document.activeElement,aid=ae&&el.contains(ae)?ae.id:'';
  const q=QI[S.sel],own=ownerId(),ms=stance(own,q.id),g=[[],[],[],[],[]];
  for(const u of Object.keys(S.people)){const a=S.people[u].a[q.id];if(a&&u!==own)g[a.s].push(u);}
  const cnt=g.map((x,i)=>x.length+(i===ms?1:0)),mx=Math.max(1,...cnt);
  el.innerHTML=q.o.map((o,i)=>`<div class="col${i===ms?' m':''}"><h4>${o}</h4><div class="n">${cnt[i]}</div><div class="bar" style="width:${Math.round(cnt[i]/mx*100)}%"></div>${i===ms?'<p class="mv">My view</p>':''}<div class="chips">${g[i].slice(0,8).map(u=>`<button type="button" class="chip" id="ch-${safe(u)}" data-go="${esc(u)}">${esc(nm(u))}</button>`).join('')}${g[i].length>8?`<span class="more">+${g[i].length-8} more</span>`:''}</div></div>`).join('');
  if(aid){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}
}

function msgHTML(m){
  const q=QI[m.q],s=stance(m.by,m.q),own=ownerId();
  const del=S.live&&S.me&&(m.by===S.me||isOwner());
  return `<div class="msg" id="m-${safe(m.by)}-${safe(m.id)}"><p class="meta"><b>${esc(nm(m.by))}</b>${m.by===own?'<span class="au">author</span>':''}${s!=null?`<span class="pill">${q.o[s]}</span>`:''}<span>${when(m.t)}</span>${m.k==='c'?'<span class="crux">Possible root</span>':''}${news().includes(m)?'<span class="new">New</span>':''}</p><p class="tx">${esc(m.x)}</p>${del?`<button type="button" class="linkbtn sm" id="d-${safe(m.by)}-${safe(m.id)}" data-del="${esc(m.id)}" data-by="${esc(m.by)}">Remove</button>`:''}</div>`;
}
function composer(key,label,ph){
  const id=safe(key);
  return `<div class="comp"><label class="fl" for="t-${id}">${label}</label><textarea id="t-${id}" data-draft="${esc(key)}" rows="3" maxlength="2000" placeholder="${esc(ph)}">${esc(S.drafts[key]||'')}</textarea><label class="ck"><input type="checkbox" id="c-${id}" data-cx="${esc(key)}"${S.cx[key]?' checked':''}> This names a possible root of the disagreement</label><div class="act"><button class="btn" type="button" id="pb-${id}" data-post="${esc(key)}">Post</button>${key[0]==='r'?`<button class="btn alt" type="button" id="x-${id}" data-cancel="1">Cancel</button>`:''}<span class="cmsg" role="status" id="cm-${id}"></span></div></div>`;
}
const OPEN='Not sure, but open to hearing arguments.';
function sugBtn(u){return canPost()&&u!==S.me&&S.reply!==u?`<button type="button" class="linkbtn" id="sg-${safe(u)}" data-suggest="${esc(u)}">Suggest something</button>`:'';}
function threadHTML(u,q){
  const ms=S.msgs.filter(m=>m.q===q.id&&m.to===u).sort((a,b)=>a.t-b.t),own=ownerId(),o=isOwner();
  let h=ms.length?`<div class="thread">${ms.map(msgHTML).join('')}</div>`:'';
  if(canPost()){
    const sg=S.sug&&S.reply===u;
    const label=sg?(u===own&&!o?'Suggest what might change my mind':`Suggest what might change ${esc(nm(u))}’s mind`):u===own&&!o?'Reply to my view':u===S.me?'Add to your thread':`Reply to ${esc(nm(u))}`;
    h+=S.reply===u?`<div class="thread">${composer('r:'+q.id+':'+u,label,sg?'A fact, event or argument that might move them':'What do you see differently, and why?')}</div>`:`<button type="button" class="linkbtn" id="rb-${safe(u)}" data-reply="${esc(u)}">${label}</button>`;
  }
  return h;
}
function mineHTML(){
  const q=QI[S.sel],own=ownerId(),p=own&&S.people[own],a=p&&p.a[q.id];
  if(!a){
    const st=S.got?'Not written yet':S.dbState==='none'?'Not available':S.failed?'Not loaded':'Loading…';
    const tx=S.got?(isOwner()?'Use “Set my view” below and it will show here.':'I haven’t recorded my view on this one yet.'):'';
    return `<div class="mine"><p class="lab">My view</p><p class="st">${st}</p>${tx?`<p class="tx">${tx}</p>`:''}</div>`;
  }
  return `<div class="mine" id="p-${safe(own)}"><p class="lab">My view${a.t?' · updated '+when(a.t):''}</p><p class="st">${q.o[a.s]}</p>${a.w?`<h4>My main reasons</h4><p class="tx">${esc(a.w)}</p>`:''}${a.u?`<h4>What would change my mind</h4><p class="tx">${OPEN}</p>${sugBtn(own)}`:a.c?`<h4>What would change my mind</h4><p class="tx">${esc(a.c)}</p>`:''}${changesHTML(own,q)}</div>${threadHTML(own,q)}`;
}
function cardHTML(u,q){
  const a=S.people[u].a[q.id],ms=stance(ownerId(),q.id),dt=dated(a);
  let dist='';
  if(ms!=null){const d=Math.abs(a.s-ms);dist=d===0?'Same as my view':d===4?'Opposite of my view':`${d} ${d===1?'step':'steps'} from my view`;}
  return `<article class="card" id="p-${safe(u)}"><div class="who"><b>${esc(nm(u))}</b><span class="pill">${q.o[a.s]}</span>${dist?`<span class="dist">${dist}</span>`:''}${dt?`<span class="dist">${dt}</span>`:''}</div>${a.w?`<h4>Main reason</h4><p class="tx">${esc(a.w)}</p>`:'<p class="tx mut">No reasoning added.</p>'}${a.u?`<h4>What would change ${u===S.me?'your':'their'} mind</h4><p class="tx">${OPEN}</p>${sugBtn(u)}`:a.c?`<h4>What would change ${u===S.me?'your':'their'} mind</h4><p class="tx">${esc(a.c)}</p>`:''}${changesHTML(u,q)}${threadHTML(u,q)}</article>`;
}
function talkHTML(){
  if(!S.got)return `<p class="mut">${S.dbState==='none'||S.failed?'':'Loading discussion…'}</p>`;
  const q=QI[S.sel],own=ownerId(),qm=S.msgs.filter(m=>m.q===q.id);
  const holders=Object.keys(S.people).filter(u=>S.people[u].a[q.id]);
  const roots=qm.filter(m=>m.k==='c').sort((a,b)=>a.t-b.t);
  let h='<h3>Possible roots of disagreement</h3>';
  h+=roots.length?`<div class="roots"><ul>${roots.map(m=>`<li><b>${esc(nm(m.by))}:</b> ${esc(clip(m.x,240))} <button type="button" class="linkbtn sm" data-jump="m-${safe(m.by)}-${safe(m.id)}">See in thread</button></li>`).join('')}</ul></div>`:'<p class="mut">None named yet. When a reply says what a disagreement comes down to, tick “possible root” and it is collected here.</p>';
  const others=holders.filter(u=>u!==own).sort((a,b)=>act(b,q.id)-act(a,q.id));
  h+='<h3>Everyone’s reasoning</h3>';
  h+=others.length?others.map(u=>cardHTML(u,q)).join(''):'<p class="mut">No one else has added a position here yet.</p>';
  const gen=qm.filter(m=>!m.to||!holders.includes(m.to)).sort((a,b)=>a.t-b.t);
  h+='<h3>General discussion</h3>'+gen.map(msgHTML).join('');
  if(canPost())h+=composer('g:'+q.id,'Add to the general discussion','A question, a consideration, or a point that cuts across positions');
  else{
    if(!gen.length)h+='<p class="mut">Nothing here yet.</p>';
    if(S.fb&&S.authReady&&!S.me)h+='<p class="small">Sign in to reply or add to the discussion. <button class="linkbtn" type="button" data-signin="1">Sign in with Google</button></p>';
  }
  return h;
}
function acctHTML(){
  if(S.dbState!=='ok'||!S.authReady)return '';
  const msg=S.acctMsg?`<p class="small" role="status">${esc(S.acctMsg)}</p>`:'';
  if(!S.me)return `<div class="arow"><button class="btn" type="button" id="signin" data-signin="1">Sign in with Google</button><span class="small" style="margin:0">to add your position or reply. Reading doesn’t need an account.</span></div>${msg}`;
  if(!S.live)return '<p class="small">Loading your account…</p>';
  const n=myName();
  if(!n||S.editName){
    const v=S.ad['nm-in']!=null?S.ad['nm-in']:(n||(S.authUser&&S.authUser.displayName)||'');
    return `<label class="fl" for="nm-in">How should your name appear?</label><div class="arow"><input type="text" id="nm-in" maxlength="60" value="${esc(v)}" autocomplete="nickname"><button class="btn" type="button" id="nm-save"${S.busy?' disabled':''}>Save name</button>${n?'<button class="btn alt" type="button" id="nm-cancel">Cancel</button>':''}<button class="linkbtn" type="button" id="signout">Sign out</button></div>${msg}`;
  }
  return `<div class="arow"><span>Signed in as <b>${esc(n)}</b></span><button class="linkbtn" type="button" id="nm-edit">Change name</button><button class="linkbtn" type="button" id="signout">Sign out</button></div>${msg}${importHTML()}`;
}
function importHTML(){
  if(!isOwner())return '';
  const p=S.people[S.me];if(p&&Object.keys(p.a).length)return '';
  return `<details class="imp"><summary>Import my answers from the earlier version</summary><label class="fl" for="imp-t">Paste the exported answers</label><textarea id="imp-t" rows="4"></textarea><div class="act"><button class="btn" type="button" id="imp-go">Import</button></div></details>`;
}
// ---- Suggested questions ----
// Visitors suggest questions to add. Only they and the page owner can read them (see firestore.rules).
function sgItems(uid,d){
  const i=d&&d.i&&typeof d.i==='object'?d.i:{};
  return Object.keys(i).filter(k=>i[k]&&typeof i[k]==='object'&&typeof i[k].x==='string'&&i[k].x).map(k=>({id:k,by:uid,x:i[k].x.slice(0,300),w:str(i[k].w,1000),t:millis(i[k].t)}));
}
function sgItemHTML(m,o){
  return `<li id="sg-${safe(m.by)}-${safe(m.id)}"><p class="meta">${o?`<b>${esc(nm(m.by))}</b>`:''}<span>${when(m.t)}</span></p><p class="tx">${esc(m.x)}</p>${m.w?`<p class="tx mut">${esc(m.w)}</p>`:''}<button type="button" class="linkbtn sm" id="sgd-${safe(m.by)}-${safe(m.id)}" data-sgdel="${esc(m.id)}" data-by="${esc(m.by)}">Remove</button></li>`;
}
function suggHTML(){
  const g=S.sg,ready=S.dbState==='ok'&&S.authReady;
  if(isOwner()){
    let h='<h2 id="sgh">Suggested questions</h2><p class="small">Visitors suggest these from this spot on the page. Only you can see them.</p>';
    if(g.err)return h+`<p class="mut">${esc(g.err)}</p>`;
    if(!g.got)return h+'<p class="mut">Loading suggestions…</p>';
    return h+(g.all.length?`<ul class="sgl">${g.all.map(m=>sgItemHTML(m,true)).join('')}</ul>`:'<p class="mut">No suggestions yet.</p>');
  }
  let h='<h2 id="sgh">Suggest a question</h2><p class="sgp">Is there an open question people in AI safety disagree on that isn’t on this list? Suggest it and I’ll consider adding it. Only I see suggestions, along with your display name.</p>';
  if(!ready)return h;
  const msg=g.msg?`<span class="small" role="status">${esc(g.msg)}</span>`:'';
  if(!S.me)return h+`<div class="arow"><button class="btn" type="button" id="sg-in" data-signin="1" data-sg="1">Suggest a question</button><span class="small">You’ll sign in with Google first.</span>${msg}</div>`;
  if(g.open){
    h+=`<form id="sgf" novalidate><label class="fl" for="sg-x">Your question</label><textarea id="sg-x" data-draft="sg:x" rows="2" maxlength="300" placeholder="A question, or a statement people could agree or disagree with">${esc(S.drafts['sg:x']||'')}</textarea><label class="fl" for="sg-w">Why people disagree, or any context (optional)</label><textarea id="sg-w" data-draft="sg:w" rows="3" maxlength="1000">${esc(S.drafts['sg:w']||'')}</textarea><div class="act"><button class="btn" type="submit" id="sg-send"${g.busy?' disabled':''}>Send suggestion</button><button class="linkbtn" type="button" id="sg-cancel">Cancel</button>${msg}</div></form>`;
  }else h+=`<div class="arow"><button class="btn" type="button" id="sg-open" data-sgopen="1">Suggest a question</button>${msg}</div>`;
  if(g.err)h+=`<p class="mut">${esc(g.err)}</p>`;
  else if(g.mine.length)h+=`<h3>Your suggestions</h3><ul class="sgl">${g.mine.map(m=>sgItemHTML(m,false)).join('')}</ul>`;
  return h;
}
// Owner: every suggestion. Anyone else signed in: only their own. Waits for meta/site so it knows who the owner is.
function syncSugg(){
  const g=S.sg,mode=!S.fb||!S.me||!S.gotM?'':isOwner()?'all':'mine',key=mode&&mode+':'+S.me;
  if(key===g.key)return;
  if(g.unsub){g.unsub();g.unsub=null;}
  g.key=key;g.mine=[];g.all=[];g.got=false;g.err='';
  if(!key)return;
  const {F,fs}=S.fb;
  const fail=()=>{if(g.key!==key)return;g.got=true;g.err='Suggestions couldn’t be loaded. Reload the page to try again.';paintRegion('#sugg');};
  if(mode==='all')g.unsub=F.onSnapshot(F.collection(fs,'s'),snap=>{
    if(g.key!==key)return;
    const all=[];for(const d of snap.docs)all.push(...sgItems(d.id,d.data({serverTimestamps:'estimate'})));
    g.all=all.sort((a,b)=>b.t-a.t);g.got=true;paintRegion('#sugg');paintList();
  },fail);
  else g.unsub=F.onSnapshot(F.doc(fs,'s',S.me),d=>{
    if(g.key!==key)return;
    g.mine=sgItems(S.me,d.exists()?d.data({serverTimestamps:'estimate'}):{}).sort((a,b)=>b.t-a.t);g.got=true;paintRegion('#sugg');
  },fail);
}
// Repaints the suggestion area even while one of its fields has focus, then focuses a field.
function paintSugg(focusId){
  const a=document.activeElement;if(a&&$('#sugg').contains(a))a.blur();
  paintRegion('#sugg');
  if(focusId){const n=document.getElementById(focusId);if(n)n.focus({preventScroll:true});}
}
function openSugg(){
  const g=S.sg;
  if(S.me&&!isOwner()){g.open=true;g.msg='';paintSugg('sg-x');}
  else{const b=$('#sg-in');if(b)b.focus({preventScroll:true});}
  $('#sugg').scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'});
}
function closeSugg(m){S.sg.open=false;S.sg.msg=m||'';paintSugg('sg-open');}
async function sendSugg(){
  const g=S.sg;
  if(!S.fb||!S.me||g.busy)return;
  const x=(S.drafts['sg:x']||'').trim().slice(0,300),w=(S.drafts['sg:w']||'').trim().slice(0,1000);
  if(x.length<3){g.msg='Write the question first.';paintSugg('sg-x');return;}
  if(g.mine.length>=MAX_SUGG){g.msg=`You can keep up to ${MAX_SUGG} suggestions. Remove an older one to send another.`;paintSugg();return;}
  const {F,fs}=S.fb,rid=newId();
  g.busy=true;g.msg='Sending…';paintSugg();
  try{
    await F.setDoc(F.doc(fs,'s',S.me),{i:{[rid]:{x,w,t:F.serverTimestamp()}},last:rid},{merge:true});
    S.drafts['sg:x']='';S.drafts['sg:w']='';g.busy=false;closeSugg('Thanks! I’ll take a look.');
  }catch(e){g.busy=false;g.msg=errText(e);paintSugg();}
}
async function delSugg(b){
  if(!S.fb||!arm(b))return;
  const {F,fs}=S.fb;
  b.disabled=true;
  try{await F.updateDoc(F.doc(fs,'s',b.dataset.by),new F.FieldPath('i',b.dataset.sgdel),F.deleteField());}
  catch(e){if(b.isConnected){b.disabled=false;delete b.dataset.armed;b.textContent=errText(e);}}
}

const REG={'#mine':mineHTML,'#talk':talkHTML,'#acct':acctHTML,'#news':newsHTML,'#sugg':suggHTML};
function paintRegion(sel){
  const el=$(sel);if(!el)return;
  const ae=document.activeElement;
  if(ae&&el.contains(ae)&&ae.matches('textarea,input')){pend.add(sel);return;}
  pend.delete(sel);
  const aid=ae&&el.contains(ae)?ae.id:'';
  el.innerHTML=REG[sel]();
  if(aid){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}
}
function paintRegions(){paintRegion('#mine');paintRegion('#talk');}
function flush(){if(ptr)return;for(const s of [...pend])paintRegion(s);}
// Repaints the account area even while one of its fields has focus, then focuses a field.
function paintAcct(focusId){
  const a=document.activeElement;if(a&&$('#acct').contains(a))a.blur();
  paintRegion('#acct');
  if(focusId){const n=document.getElementById(focusId);if(n)n.focus({preventScroll:true});}
}

function readForm(){const r=document.querySelector('#you input[name=st]:checked');return {s:r?+r.value:null,w:$('#why').value,c:$('#chg').value,u:$('#uns').checked,x:$('#cw').value,r:$('#cr').value};}
function saved(){const p=S.me&&S.people[S.me];return p?p.a[S.sel]:null;}
function fillForm(){
  if(!$('#you'))return;
  const sv=saved(),v=S.f[S.sel]||(sv?{s:sv.s,w:sv.w,c:sv.c,u:sv.u}:{s:null,w:'',c:'',u:false});
  for(let j=0;j<5;j++){const r=document.getElementById('st'+j);if(r)r.checked=v.s===j;}
  $('#why').value=v.w;$('#chg').value=v.c;$('#cw').value=v.x||'';if(!S.f[S.sel])$('#cr').value='';$('#uns').checked=!!v.u;$('#chg').hidden=!!v.u;
  setFormState();
}
function syncForm(){
  const f=$('#you');if(!f)return;
  const ae=document.activeElement;
  if(!S.f[S.sel]&&!(ae&&f.contains(ae)&&ae.matches('textarea,select')))fillForm();else setFormState();
}
function setFormState(){
  paintChange();
  const ok=canPost();
  for(const el of document.querySelectorAll('#you input,#you textarea,#you select'))el.disabled=!ok;
  $('#save').disabled=!ok;
  const clr=$('#clr');clr.hidden=!saved();clr.disabled=!ok;
  const n=$('#fnote');
  let note='';
  if(!ok){
    if(S.dbState==='none')note='Adding positions isn’t available right now.';
    else if(S.dbState==='wait'||!S.authReady||(!S.live&&!S.failed))note='Loading…';
    else if(S.failed&&!S.live)note='Positions haven’t loaded, so saving is off for now.';
    else if(!S.me)note='Sign in to add your position. <button class="btn" type="button" data-signin="1">Sign in with Google</button>';
    else note='Choose how your name appears (at the top of the page) to add your position.';
  }
  n.innerHTML=note;n.hidden=ok;
}
// The form stays folded behind one button until someone opens it, so readers go straight from my view to everyone's reasoning.
function formOpen(){return S.open===S.sel||!!S.f[S.sel];}
function addHTML(){
  if(S.dbState!=='ok'||!S.got||!S.authReady)return '';
  const q=QI[S.sel],o=isOwner(),sv=saved();
  if(!S.me)return '<div class="arow"><button class="btn" type="button" data-signin="1" data-open="1">Add your position</button><span class="small">Sign in with Google to add yours. Reading doesn’t need an account.</span></div>';
  const label=o?(sv?'Edit my view':'Set my view'):(sv?'Edit your position':'Add your position');
  const cur=sv&&!o?`<span>Your position: <b>${q.o[sv.s]}</b></span>`:'';
  const msg=S.addMsg?`<span class="small" role="status">${esc(S.addMsg)}</span>`:'';
  return `<div class="arow">${cur}<button class="btn${sv?' alt':''}" type="button" id="addpos">${label}</button>${msg}</div>`;
}
function paintAdd(focus){
  const bar=$('#addbar'),f=$('#you');if(!bar||!f)return;
  const open=formOpen();f.hidden=!open;
  const h=open?'':addHTML();bar.hidden=!h;
  if(h!==S.addH){const had=bar.contains(document.activeElement);S.addH=h;bar.innerHTML=h;focus=focus||had;}
  if(focus){const b=$('#addpos')||bar.querySelector('button');if(b)b.focus({preventScroll:true});}
}
function openForm(){S.open=S.sel;S.addMsg='';const m=$('#fmsg');if(m)m.textContent='';paintAdd();const r=document.querySelector('#you input[name=st]:checked')||$('#st0');if(r)r.focus();}
function closeForm(m){delete S.f[S.sel];S.open=null;S.addMsg=m||'';fillForm();paintAdd(true);}
function status(){
  let t='';
  if(S.dbState==='none')t=S.failed||'Positions aren’t available right now.';
  else if(!S.got)t=S.failed||'Loading positions…';
  else{
    const n=Object.keys(S.people).filter(u=>Object.keys(S.people[u].a).length).length;
    t=n?`${n} ${n===1?'person has':'people have'} added positions so far.`:'No positions yet.';
    if(isOwner()){const k=Q.filter(q=>stance(S.me,q.id)!=null).length;t+=` You’ve set your view on ${k} of ${Q.length} questions.`;}
    if(S.failed)t+=' '+S.failed;
  }
  $('#status').textContent=t;
}
function refresh(){
  if(S.builtOwner!==isOwner()&&!S.f[S.sel])buildDetail();
  syncSugg();
  paintRegion('#acct');paintRegion('#news');paintList();syncForm();paintAdd();paintSpec();paintRegions();paintRegion('#sugg');status();
}
function select(id,scroll){
  if(!has(id)||(id===S.sel&&$('#dq')))return;
  S.sel=id;S.reply=null;S.sug=false;S.open=null;S.addMsg='';paintList();buildDetail();
  if(!scroll)return;
  const d=$('#detail'),r=d.getBoundingClientRect();
  if(innerWidth<900||r.top<0)d.scrollIntoView({behavior:reduce?'auto':'smooth'});
}
function jump(id){
  const el=document.getElementById(id);if(!el)return;
  el.scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});
  el.classList.add('hl');setTimeout(()=>el.classList.remove('hl'),1600);
}

// ---- Database ----
// Rebuilds people and replies from the question documents and the names document.
function rebuild(){
  const people=Object.create(null);
  const P=u=>people[u]||(people[u]={a:{},n:''});
  for(const u of Object.keys(S.names)){const n=str(S.names[u],60).trim();if(n)P(u).n=n;}
  const msgs=[];
  for(const qid of Object.keys(S.qdocs)){
    if(!has(qid))continue;
    const d=S.qdocs[qid]||{};
    const a=d.a&&typeof d.a==='object'?d.a:{};
    for(const u of Object.keys(a)){
      const v=a[u];
      if(v&&typeof v==='object'&&Number.isInteger(v.s)&&v.s>=0&&v.s<5)P(u).a[qid]={s:v.s,w:str(v.w,1500),c:str(v.c,1000),u:v.u===true,t:millis(v.t),f:millis(v.f),h:changesOf(v.h)};
    }
    const r=d.r&&typeof d.r==='object'?d.r:{};
    for(const u of Object.keys(r)){
      const mine=r[u];if(!mine||typeof mine!=='object')continue;
      for(const id of Object.keys(mine)){
        const m=mine[id];
        if(!m||typeof m!=='object'||typeof m.x!=='string'||!m.x)continue;
        P(u);
        msgs.push({id,by:u,q:qid,to:typeof m.to==='string'?m.to:null,x:m.x.slice(0,2000),k:m.k===true?'c':'',t:millis(m.t)});
      }
    }
  }
  S.people=people;S.msgs=msgs;
  S.got=S.gotQ&&S.gotM;S.live=S.liveQ&&S.liveM;
  if(S.live){S.failed='';clearTimeout(timer);}
}
function errText(e){
  const c=(e&&e.code)||'';
  if(c==='permission-denied')return 'That wasn’t allowed. Try reloading the page.';
  if(c==='resource-exhausted')return 'The site has hit its free daily limit. Please try again tomorrow.';
  if(c==='invalid-argument')return 'That couldn’t be saved. It may be too long.';
  if(c==='unauthenticated')return 'Please sign in again.';
  return 'Couldn’t save. Check your connection and try again.';
}
function qref(id){const {F,fs}=S.fb;return F.doc(fs,'q',id);}
function newId(){const b=new Uint8Array(9);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(36).padStart(2,'0')).join('').slice(0,16);}

async function savePos(){
  const qid=S.sel,v=readForm(),msg=$('#fmsg');
  if(!canPost())return;
  if(v.s==null){msg.textContent='Pick a position first.';return;}
  const u=!!v.u,w=v.w.trim().slice(0,1500),c=u?'':v.c.trim().slice(0,1000),sv=saved();
  if(sv&&sv.s===v.s&&sv.w===w&&sv.c===c&&!!sv.u===u){closeForm('No changes to save.');return;}
  const moved=!!sv&&sv.s!==v.s;
  if(moved&&sv.h.length>=MAX_CHANGES){msg.textContent=`You can keep up to ${MAX_CHANGES} changes of view on a question. Remove an older one to record another.`;return;}
  const b=$('#save');b.disabled=true;msg.textContent='Saving…';
  const {F}=S.fb;
  // First save also records when it was first posted; later saves leave that date alone.
  const entry={s:v.s,w,c,u,t:F.serverTimestamp()};
  if(!sv)entry.f=F.serverTimestamp();
  const doc={a:{[S.me]:entry}};
  if(moved){
    const id=newId();
    entry.h={[id]:{s:sv.s,n:v.s,x:v.x.trim().slice(0,1000),r:v.r||null,b:F.Timestamp.fromMillis(heldSince(sv)),t:F.serverTimestamp()}};
    doc.last=id;
  }
  try{
    await F.setDoc(qref(qid),doc,{merge:true});
    delete S.f[qid];
    if(S.sel===qid&&msg.isConnected)closeForm('Saved.');
  }catch(e){if(msg.isConnected)msg.textContent=errText(e);}
  finally{if(b.isConnected)b.disabled=!canPost();}
}
function arm(b){
  if(b.dataset.armed)return true;
  b.dataset.armed='1';b.textContent='Confirm remove';
  setTimeout(()=>{if(b.isConnected&&b.dataset.armed){delete b.dataset.armed;b.textContent='Remove';}},4000);
  return false;
}
async function clearPos(b){
  if(!canPost()||!arm(b))return;
  const qid=S.sel,msg=$('#fmsg'),{F}=S.fb;
  b.disabled=true;msg.textContent='Removing…';
  try{await F.updateDoc(qref(qid),new F.FieldPath('a',S.me),F.deleteField());delete S.f[qid];if(S.sel===qid&&msg.isConnected)closeForm('Removed.');}
  catch(e){if(msg.isConnected)msg.textContent=errText(e);}
  finally{if(b.isConnected){b.disabled=false;delete b.dataset.armed;b.textContent='Remove';}}
}
async function delMsg(b){
  if(!arm(b))return;
  const id=b.dataset.del,by=b.dataset.by,m=S.msgs.find(x=>x.id===id&&x.by===by),{F}=S.fb;
  if(!m)return;
  b.disabled=true;
  try{
    const path=new F.FieldPath('r',by,id);
    // The page owner removing someone else's reply names its author, so the rules can check it.
    if(by===S.me)await F.updateDoc(qref(m.q),path,F.deleteField());
    else await F.updateDoc(qref(m.q),path,F.deleteField(),'mod',by);
  }catch(e){if(b.isConnected){b.disabled=false;delete b.dataset.armed;b.textContent=errText(e);}}
}
async function post(b){
  const key=b.dataset.post,id=safe(key),x=(S.drafts[key]||'').trim(),cm=document.getElementById('cm-'+id);
  if(!x){const ta=document.getElementById('t-'+id);if(ta)ta.focus();if(cm)cm.textContent='Write something first.';return;}
  if(!canPost())return;
  const parts=key.split(':'),qid=parts[1],to=parts[0]==='r'?parts.slice(2).join(':'):null;
  if(S.msgs.filter(m=>m.q===qid&&m.by===S.me).length>=MAX_REPLIES){if(cm)cm.textContent=`You’ve reached the limit of ${MAX_REPLIES} replies on this question. You can remove an older one to post more.`;return;}
  const {F}=S.fb,rid=newId();
  b.disabled=true;if(cm)cm.textContent='Posting…';
  try{
    await F.setDoc(qref(qid),{r:{[S.me]:{[rid]:{to,x:x.slice(0,2000),k:!!S.cx[key],t:F.serverTimestamp()}}},last:rid},{merge:true});
    S.drafts[key]='';S.cx[key]=false;
    if(to!==null&&S.reply===to){S.reply=null;S.sug=false;}
    const a=document.activeElement;if(a&&a.closest&&a.closest('#talk,#mine'))a.blur();
    paintRegions();
  }catch(e){if(b.isConnected)b.disabled=false;if(cm&&cm.isConnected)cm.textContent=errText(e);}
}
async function saveName(){
  const v=(S.ad['nm-in']!=null?S.ad['nm-in']:(myName()||(S.authUser&&S.authUser.displayName)||'')).trim().replace(/\s+/g,' ').slice(0,60);
  if(!v){S.acctMsg='Enter a name first.';paintAcct('nm-in');return;}
  if(!S.live||!S.me||S.busy)return;
  if(v===myName()){S.editName=false;S.acctMsg='';delete S.ad['nm-in'];paintAcct();return;}
  const {F,fs}=S.fb;
  S.busy=true;
  try{await F.setDoc(F.doc(fs,'meta','names'),{[S.me]:v},{merge:true});S.editName=false;S.acctMsg='';delete S.ad['nm-in'];}
  catch(e){S.acctMsg=errText(e);}
  S.busy=false;
  paintAcct();refresh();
}
async function doImport(){
  let j;
  try{j=JSON.parse($('#imp-t').value);}catch(_){S.acctMsg='That isn’t valid exported data.';paintAcct();return;}
  const c=cleanAnswers(j&&j.a&&typeof j.a==='object'?j.a:j),ids=Object.keys(c);
  if(!ids.length){S.acctMsg='No answers found in that text.';paintAcct();return;}
  const {F,fs}=S.fb,batch=F.writeBatch(fs),p=S.people[S.me]||{a:{}};
  for(const k of ids){
    const v={s:c[k].s,w:c[k].w,c:c[k].u?'':c[k].c,u:c[k].u,t:F.serverTimestamp()};
    if(!p.a[k])v.f=F.serverTimestamp();
    batch.set(qref(k),{a:{[S.me]:v}},{merge:true});
  }
  try{await batch.commit();S.acctMsg=`Imported ${ids.length} answers.`;}
  catch(e){S.acctMsg=errText(e);}
  paintAcct();refresh();
}

// ---- Sign-in with Google ----
async function signIn(){
  if(!S.fb||S.me)return;
  const {A,auth}=S.fb;
  S.acctMsg='';
  const provider=new A.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  try{await A.signInWithPopup(auth,provider);}
  catch(e){
    const c=(e&&e.code)||'';
    S.acctMsg=c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request'?'':
      c==='auth/popup-blocked'?'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.':
      c==='auth/unauthorized-domain'?'Sign-in isn’t switched on for this site’s address yet.':
      c==='auth/operation-not-allowed'?'Google sign-in isn’t switched on yet.':
      c==='auth/network-request-failed'?'Sign-in couldn’t reach Google. Check your connection and try again.':
      'Sign-in didn’t work. Please try again.';
    paintAcct();
    if(S.acctMsg)$('#acct').scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});
  }
}
async function signOutNow(){if(S.fb){try{await S.fb.A.signOut(S.fb.auth);}catch(_){}}}

document.addEventListener('pointerdown',()=>{ptr=true;},true);
document.addEventListener('pointerup',()=>{setTimeout(()=>{ptr=false;flush();},60);},true);
document.addEventListener('pointercancel',()=>{ptr=false;},true);
document.addEventListener('focusout',()=>setTimeout(flush,0));
document.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  const d=t.dataset;
  if(d.signin){if(d.open)S.wantOpen=S.sel;S.sg.want=!!d.sg;signIn();}
  else if(d.sgopen)openSugg();
  else if(t.id==='sg-cancel')closeSugg();
  else if(d.sgdel)delSugg(t);
  else if(t.id==='addpos')openForm();
  else if(t.id==='fclose')closeForm();
  else if(t.id==='signout')signOutNow();
  else if(t.id==='nm-save')saveName();
  else if(t.id==='nm-edit'){S.editName=true;S.acctMsg='';delete S.ad['nm-in'];paintAcct('nm-in');}
  else if(t.id==='nm-cancel'){S.editName=false;S.acctMsg='';delete S.ad['nm-in'];paintAcct();}
  else if(t.id==='imp-go')doImport();
  else if(d.go!=null)jump('p-'+safe(d.go));
  else if(d.jump)jump(d.jump);
  else if(d.news)openNews(d);
  else if(t.id==='n-all')readAll();
  else if(d.reply!=null||d.suggest!=null){S.reply=d.reply!=null?d.reply:d.suggest;S.sug=d.suggest!=null;paintRegions();const ta=document.getElementById('t-'+safe('r:'+S.sel+':'+S.reply));if(ta)ta.focus();}
  else if(d.cancel){S.reply=null;S.sug=false;paintRegions();}
  else if(d.post)post(t);
  else if(d.del)delMsg(t);
  else if(d.hdel)delChange(t);
  else if(t.id==='clr')clearPos(t);
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='nm-in'){e.preventDefault();saveName();}});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.draft!=null)S.drafts[t.dataset.draft]=t.value;
  else if(t.id==='nm-in')S.ad['nm-in']=t.value;
  else if(t.closest&&t.closest('#you'))S.f[S.sel]=readForm();
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.cx!=null)S.cx[t.dataset.cx]=t.checked;
  else if(t.closest&&t.closest('#you')){S.f[S.sel]=readForm();if(t.id==='uns')$('#chg').hidden=t.checked;paintChange();}
});
document.addEventListener('submit',e=>{
  if(e.target.id==='you'){e.preventDefault();savePos();}
  else if(e.target.id==='sgf'){e.preventDefault();sendSugg();}
});
addEventListener('hashchange',()=>select(location.hash.slice(1),true));

async function connect(){
  if(!CFG.projectId||!CFG.apiKey){S.dbState='none';S.failed='This site isn’t connected to its database yet.';refresh();return;}
  timer=setTimeout(()=>{if(!S.got){S.failed='Positions haven’t loaded yet. They may still appear; if not, reload the page.';refresh();}},10000);
  let appM,A,F;
  try{[appM,A,F]=await Promise.all([import('./vendor/firebase-app.js'),import('./vendor/firebase-auth.js'),import('./vendor/firebase-firestore.js')]);}
  catch(_){clearTimeout(timer);S.dbState='none';S.failed='The page couldn’t load its sign-in and storage code. Check your connection and reload.';refresh();return;}
  const app=appM.initializeApp({apiKey:CFG.apiKey,authDomain:CFG.authDomain,projectId:CFG.projectId,appId:CFG.appId});
  const auth=A.getAuth(app),fs=F.getFirestore(app);
  if(CFG.emulators){// local testing only; the build refuses this setting on Vercel
    A.connectAuthEmulator(auth,CFG.emulators.auth,{disableWarnings:true});
    F.connectFirestoreEmulator(fs,CFG.emulators.firestoreHost,CFG.emulators.firestorePort);
    window.__test={A,auth};
  }
  S.fb={A,F,auth,fs};S.dbState='ok';
  A.onAuthStateChanged(auth,u=>{
    const id=u?u.uid:null;
    if(id!==S.me){S.me=id;S.editName=false;S.reply=null;S.f={};S.acctMsg='';S.ad={};S.open=id&&S.wantOpen===S.sel?S.sel:null;S.addMsg='';S.sg.open=!!(id&&S.sg.want);S.sg.msg='';S.drafts['sg:x']='';S.drafts['sg:w']='';}
    if(id){S.wantOpen=null;S.sg.want=false;}
    S.authUser=u;S.authReady=true;refresh();fillForm();
  });
  const fail=()=>{clearTimeout(timer);if(!S.got)S.failed='Positions couldn’t be loaded. Reload the page to try again.';refresh();};
  // One document per question plus two small ones: about 20 reads per visit, however many people take part.
  F.onSnapshot(F.collection(fs,'q'),snap=>{
    const next={};for(const d of snap.docs)next[d.id]=d.data({serverTimestamps:'estimate'});
    S.qdocs=next;S.gotQ=true;if(!snap.metadata.fromCache)S.liveQ=true;
    rebuild();refresh();
  },fail);
  F.onSnapshot(F.collection(fs,'meta'),snap=>{
    let names={},owner=null;
    for(const d of snap.docs){
      if(d.id==='names')names=d.data()||{};
      else if(d.id==='site'){const o=(d.data()||{}).owner;owner=typeof o==='string'?o:null;}
    }
    S.names=names;S.owner=owner;S.gotM=true;if(!snap.metadata.fromCache)S.liveM=true;
    rebuild();refresh();
  },fail);
  refresh();
}
const h=location.hash.slice(1);
if(has(h))S.sel=h;
paintList();buildDetail();paintRegion('#sugg');status();
if(has(h)&&innerWidth<900)$('#detail').scrollIntoView();
connect();
})();
