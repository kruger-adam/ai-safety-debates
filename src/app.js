// AI safety debates: page logic.
// Positions and replies are stored in Cloud Firestore and people sign in with Google (Firebase).
// config.js (written by build.mjs) holds the Firebase web settings. They are public by design:
// firestore.rules controls who can change what.
import {Q} from './questions.js';
import {FIGURES} from './figures.js';
import {repliesIn,forYou,replyKey as mkey} from './replies.js';
const CFG=window.SITE_CONFIG||{};
const QI=Object.fromEntries(Q.map(q=>[q.id,q]));
const has=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(QI,id);
const S={fb:null,dbState:'wait',me:null,authUser:null,authReady:false,owner:null,qdocs:{},names:{},gotQ:false,gotM:false,liveQ:false,liveM:false,people:Object.create(null),msgs:[],got:false,live:false,failed:'',sel:Q[0].id,f:{},drafts:{},reply:null,sug:false,askName:false,acctMsg:'',open:null,addMsg:'',addH:null,wantOpen:null,goto:null,hl:'',acc:{u:null,ready:false,saved:false,all:0,ids:new Set(),off:false,unsub:null},sg:{key:'',unsub:null,mine:[],all:[],got:false,err:'',open:false,want:false,busy:false,msg:''},gifts:0,picks:[],gf:{key:'',unsub:null,ready:false,pick:'',all:[],err:'',busy:false,msg:''}};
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
const MAX_GIFTS=50;// also in firestore.rules, which enforces it, and in the line in index.html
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
// Which replies count is decided in replies.js, which the daily email uses too. What you've read, and whether you
// want emails, is kept in u/{uid}, which only you (and the email job) can read. If that can't be loaded, what
// you've read is kept in this browser instead.
function localRead(){
  let v=null;
  try{v=JSON.parse(localStorage.getItem('seen:'+S.me));}catch(_){}
  return v?{all:num(v.all),ids:Array.isArray(v.ids)?v.ids:[]}:null;
}
function syncAcc(){
  const g=S.acc,want=S.fb?S.me:null;
  if(g.u===want)return;
  if(g.unsub)g.unsub();
  const a=S.acc={u:want,ready:false,saved:false,all:0,ids:new Set(),off:false,unsub:null};
  if(!want)return;
  const {F,fs}=S.fb;
  a.unsub=F.onSnapshot(F.doc(fs,'u',want),d=>{
    if(S.acc!==a||(!d.exists()&&d.metadata.fromCache))return;
    const v=d.data()||{},first=!a.saved;
    a.all=num(v.all);a.ids=new Set(Array.isArray(v.ids)?v.ids:[]);a.off=v.off===true;
    a.ready=a.saved=true;
    // Bring over what this browser remembered before read replies were saved to the account.
    const old=first&&localRead();
    if(old){a.all=Math.max(a.all,old.all);for(const k of old.ids)a.ids.add(k);saveRead(true);}
    refresh();
  },()=>{
    if(S.acc!==a)return;
    const old=localRead()||{all:0,ids:[]};
    a.all=old.all;a.ids=new Set(old.ids);a.ready=true;a.saved=false;refresh();
  });
}
function saveRead(moving){
  const a=S.acc,{F,fs}=S.fb;
  // Forget replies that "mark all as read" already covers or that are gone, so the list stays short.
  if(S.live){const t={};for(const m of S.msgs)t[mkey(m)]=m.t;a.ids=new Set([...a.ids].filter(k=>t[k]>a.all).sort((x,y)=>t[y]-t[x]).slice(0,400));}
  const v={all:a.all,ids:[...a.ids].slice(0,400)};
  const local=()=>{try{localStorage.setItem('seen:'+a.u,JSON.stringify(v));}catch(_){}};// storage off: lasts until reload
  if(!a.saved){local();return;}
  F.setDoc(F.doc(fs,'u',a.u),v,{merge:true}).then(()=>{if(moving)try{localStorage.removeItem('seen:'+a.u);}catch(_){}},()=>{if(!moving)local();});
}
async function setMail(on){
  const a=S.acc,{F,fs}=S.fb;
  S.acctMsg='';
  try{await F.setDoc(F.doc(fs,'u',a.u),{off:!on},{merge:true});S.acctMsg=on?'Reply emails are on.':'Reply emails are off.';}
  catch(e){S.acctMsg=errText(e);}
  paintAcct('mailon');
}
function news(){return S.me&&S.got&&S.acc.ready?forYou(S.msgs,S.me,S.acc):[];}
function newsHTML(){
  const n=news();if(!n.length)return '';
  return `<div class="news"><h2>${n.length} new ${n.length===1?'reply':'replies'} to you</h2><ul>${n.slice(0,5).map(m=>`<li><button type="button" class="linkbtn sm" id="n-${safe(m.by)}-${safe(m.id)}" data-news="${esc(m.id)}" data-by="${esc(m.by)}">${esc(nm(m.by))} on “${QI[m.q].t}”</button><span class="small">${esc(clip(m.x,90))}</span></li>`).join('')}</ul>${n.length>5?`<p class="small">And ${n.length-5} more</p>`:''}<button type="button" class="linkbtn sm" id="n-all">Mark all as read</button></div>`;
}
function openReply(m){
  if(news().includes(m)){S.acc.ids.add(mkey(m));saveRead();}
  const a=document.activeElement;if(a)a.blur();
  if(m.q!==S.sel){select(m.q);location.hash=m.q;}
  refresh();
  const id='m-'+safe(m.by)+'-'+safe(m.id),el=document.getElementById(id);
  if(el)el.focus({preventScroll:true});
  jump(id);
}
function readAll(){
  const a=S.acc;
  for(const m of news())a.all=Math.max(a.all,m.t);
  saveRead();refresh();
}
// Links in emails look like #question/author/reply. They open that reply once everything needed has loaded.
function readHash(){
  const [q,by,id]=location.hash.slice(1).split('/');
  S.goto=has(q)&&by&&id?{q,by,id}:null;
  return q;
}
function followLink(){
  const g=S.goto;
  if(!g||!S.live||!S.authReady||(S.me&&!S.acc.ready))return;
  S.goto=null;
  const m=S.msgs.find(x=>x.q===g.q&&x.by===g.by&&x.id===g.id);
  if(m)openReply(m);
}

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
  const who=u===S.me?'your':'their';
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
  const nw=news();
  for(const q of Q){
    if(q.g!==g){if(g)h+='</ul>';g=q.g;h+=`<h2 class="gh">${g}</h2><ul>`;}
    const ys=stance(S.me,q.id);
    const c=[0,0,0,0,0];let tot=0;
    for(const u of Object.keys(S.people)){const a=S.people[u].a[q.id];if(a){c[a.s]++;tot++;}}
    const fg=figs(q.id),nf=fg.length,all=c.slice();for(const f of fg)all[f.s]++;tot+=nf;
    const mx=Math.max(1,...all),nr=S.msgs.filter(m=>m.q===q.id).length;
    let rm=S.dbState==='wait'&&!S.failed?'Loading…':'';
    if(S.got){
      const parts=[];
      if(ys!=null)parts.push('You: '+q.o[ys]);
      parts.push(tot?`${tot} ${tot===1?'position':'positions'}${nf?` (${nf} inferred)`:''}`:'No positions yet');
      if(nr)parts.push(`${nr} ${nr===1?'reply':'replies'}`);
      rm=parts.join(' · ');
    }
    const nn=nw.filter(m=>m.q===q.id).length;if(nn)rm+=` <span class="new">${nn} new</span>`;
    const on=q.id===S.sel;
    h+=`<li><a class="row${on?' on':''}" id="r-${q.id}" href="#${q.id}"${on?' aria-current="true"':''}><span class="rt">${q.t}</span><span class="rm">${rm}</span><span class="hist" aria-hidden="true">${all.map((n,i)=>`<i${i===ys?' class="m"':''}><b style="--p:${n?Math.round(c[i]/n*100):0}%;height:${n?Math.max(14,Math.round(n/mx*100)):0}%"></b></i>`).join('')}</span></a></li>`;
  }
  const ns=isOwner()&&S.sg.got?S.sg.all.length:0;
  const cta=isOwner()?`<button type="button" class="linkbtn" id="sg-cta" data-sgopen="1">Suggested questions${S.sg.got?` (${ns})`:''}</button>`:`Missing a question? <button type="button" class="linkbtn" id="sg-cta" data-sgopen="1">Suggest one</button>`;
  $('#list').innerHTML=`<div>${h}</ul><p class="sgcta">${cta}</p></div>`;
  if(aid){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}
}

function buildDetail(){
  const q=QI[S.sel],i=Q.indexOf(q),pv=Q[(i+Q.length-1)%Q.length],nx=Q[(i+1)%Q.length];
  $('#detail').innerHTML=`<div>
<nav class="nav" aria-label="Question navigation"><a href="#${pv.id}">← Previous</a><span>${i+1} of ${Q.length}</span><a href="#${nx.id}">Next →</a></nav>
<p class="tags"><span>${q.g}</span><span>${q.k}</span></p>
<h2 id="dq">${q.s}</h2>
${q.n?`<p class="ctx">${q.n}${q.l?` <a href="${q.l[1]}" target="_blank" rel="noopener">${q.l[0]}</a>`:''}</p>`:''}
${q.r?`<p class="ctx">Related: <a href="#${q.r}">${QI[q.r].t}</a></p>`:''}
<h3 class="sh">Where people stand</h3>
<div class="spec" id="spec"></div>
<div id="figs" class="figs"></div>
<div class="addbar" id="addbar" hidden></div>
<div id="gift"></div>
<form class="you" id="you" novalidate hidden>
<h3 id="yh">Where do you stand?</h3>
<p class="small">Your display name and answer are public. If someone replies, you’ll get an email unless you turn that off at the top of the page.</p>
<div class="opts" role="radiogroup" aria-labelledby="yh">${q.o.map((x,j)=>`<input type="radio" name="st" id="st${j}" value="${j}"><label for="st${j}">${x}</label>`).join('')}</div>
<div id="cbox" class="cbox" hidden><label class="fl" for="cw">What changed your mind? (optional)</label>
<textarea id="cw" rows="2" maxlength="1000"></textarea>
<div id="crw"><label class="fl" for="cr">Credit a reply (optional)</label><select id="cr"></select></div>
<p class="small">The earlier position and both dates will show publicly under the new one.</p></div>
<label class="fl" for="why">Your main reason</label>
<textarea id="why" rows="4" maxlength="1500"></textarea>
<label class="fl" for="chg">What would change your mind?</label>
<textarea id="chg" rows="2" maxlength="1000"></textarea>
<label class="ck"><input type="checkbox" id="uns"> <span>I’m not sure what would change my mind, but I’m open to hearing arguments.</span></label>
<div class="act"><button class="btn" id="save" type="submit">Save</button><button class="btn alt" id="clr" type="button" hidden>Remove</button><button class="linkbtn" id="fclose" type="button">Cancel</button><span id="fmsg" role="status"></span></div>
<p class="small" id="fnote" hidden></p>
</form>
<section id="talk" aria-label="Discussion"></section></div>`;
  S.addH=null;S.fig=null;S.fx=null;delete S.drafts['fx:x'];fillForm();paintSpec();paintFigs();paintRegions();paintAdd();paintRegion('#gift');
}

function paintSpec(){
  const el=$('#spec');if(!el)return;
  const ae=document.activeElement,aid=ae&&el.contains(ae)?ae.id:'';
  const q=QI[S.sel],ys=stance(S.me,q.id),g=[[],[],[],[],[]];
  for(const u of Object.keys(S.people)){const a=S.people[u].a[q.id];if(a)g[a.s].push(u);}
  if(ys!=null)g[ys].sort((a,b)=>(b===S.me)-(a===S.me));
  const fg=figs(q.id),cnt=g.map((x,i)=>x.length+fg.filter(f=>f.s===i).length),mx=Math.max(1,...cnt);
  el.innerHTML=q.o.map((o,i)=>`<div class="col${i===ys?' m':''}"><h4>${o}</h4><div class="n">${cnt[i]}</div><div class="bar" style="--p:${cnt[i]?Math.round(g[i].length/cnt[i]*100):0}%;width:${Math.round(cnt[i]/mx*100)}%"></div><div class="chips">${g[i].slice(0,8).map(u=>`<button type="button" class="chip" id="ch-${safe(u)}" data-go="${esc(u)}">${esc(nm(u))}</button>`).join('')}${g[i].length>8?`<span class="more">+${g[i].length-8} more</span>`:''}</div>${figCol(q,i)}</div>`).join('');
  if(aid){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}
}

// ---- Public figures ----
// From figures.js, not the database: these people didn't post here. They sit under their own label in each column, dashed.
// They count towards the totals; the lighter part of each bar is theirs.
const INFERRED=new Set(Object.values(FIGURES).flat().map(f=>f.p)).size;
function figs(id){return FIGURES[id]||[];}
function figDate(d){const [y,m]=d.split('-');return m?new Date(+y,m-1,1).toLocaleDateString(undefined,{month:'short',year:'numeric'}):y;}
function figCard(f,q){
  return `<article class="card fig"><div class="who"><b>${esc(f.p)}</b><span class="pill">${q.o[f.s]}</span><span class="dist">Inferred from a public statement</span></div><blockquote>“${esc(f.x)}”</blockquote><p class="small"><a href="${esc(f.u)}" target="_blank" rel="noopener">View source</a> ${esc(f.o)}, ${figDate(f.d)}</p>${f.n?`<p class="small">${esc(f.n)}</p>`:''}</article>`;
}
function figCol(q,i){
  const v=figs(q.id);if(!v.some(f=>f.s===i))return '';
  return `<div class="inf"><p>Inferred</p><div class="chips">${v.map((f,j)=>f.s===i?`<button type="button" class="chip" id="fg-${j}" data-fig="${j}" aria-expanded="${S.fig==='all'||S.fig===j}">${esc(f.p)}</button>`:'').join('')}</div></div>`;
}
const FIX=['This is me, and it’s right','This is me, but it’s wrong','I’m someone else, and something’s wrong'];
function fixHTML(v){
  const f=S.fx,k=f.k;
  if(f.done)return `<p class="you" role="status" tabindex="-1" id="fx-ok">Thanks. Adam will take a look.${f.k<2?' You can also sign in and add your own position and reasoning.':''}</p>`;
  return `<form class="you" id="fxf" novalidate><h3>Confirm or correct a position</h3><p class="small">No account needed. Only Adam Kruger, who runs this site, will see this.</p><label class="fl" for="fx-p">Whose position?</label><select id="fx-p">${v.map((g,n)=>`<option value="${n}"${f.p===n?' selected':''}>${esc(g.p)}: ${QI[S.sel].o[g.s]}</option>`).join('')}</select><fieldset class="fxk"><legend class="fl">Which is it?</legend>${FIX.map((t,n)=>`<label class="ck"><input type="radio" name="fxk" id="fx-k${n}" value="${n}"${k===n?' checked':''}> <span>${t}</span></label>`).join('')}</fieldset>${k==null?'':`<label class="fl" for="fx-x">${k?'What should change?':'Anything to add? (optional)'}</label><textarea id="fx-x" data-draft="fx:x" rows="3" maxlength="1000">${esc(S.drafts['fx:x']||'')}</textarea><label class="fl" for="fx-e">${k<2?'Your email':'Your email, if you’d like a reply (optional)'}</label><input type="email" id="fx-e" data-draft="fx:e" maxlength="200" autocomplete="email" value="${esc(S.drafts['fx:e']||'')}">${k<2?'<p class="small" style="margin:6px 0 0">So I can check it’s really you before changing anything. It won’t be shown on the site.</p>':''}`}<input type="text" id="fx-h" hidden tabindex="-1" autocomplete="off" aria-hidden="true"><div class="act"><button class="btn" type="submit" id="fx-send"${f.busy?' disabled':''}>${f.busy?'Sending…':'Send'}</button><button class="linkbtn" type="button" id="fx-cancel" data-fix="0">Cancel</button><span class="small" role="status" id="fx-msg" style="margin:0">${esc(f.msg||'')}</span></div></form>`;
}
async function sendFix(){
  const f=S.fx,k=f.k,no=(t,id)=>{$('#fx-msg').textContent=t;$(id).focus();};
  if(f.busy)return;
  if(k==null)return no('Choose which it is first.','#fx-k0');
  const x=$('#fx-x').value.trim(),e=$('#fx-e').value.trim();
  if(k&&!x)return no('Add what should change first.','#fx-x');
  if(e?!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e):k<2)return no(e?'That email doesn’t look right.':'Add your email first.','#fx-e');
  const body=JSON.stringify({q:S.sel,p:figs(S.sel)[f.p].p,k,x,e,h:$('#fx-h').value});
  f.busy=true;f.msg='';paintFigs();
  let ok=false;
  try{ok=(await fetch('/api/correction',{method:'POST',headers:{'Content-Type':'application/json'},body})).ok;}catch(_){}
  f.busy=false;
  if(S.fx!==f)return;// they moved to another question or closed the form
  if(ok){delete S.drafts['fx:x'];f.done=true;}else f.msg='That didn’t send. Please try again in a few minutes.';
  paintFigs();$(ok?'#fx-ok':'#fx-send').focus();
}
function paintFigs(){
  const el=$('#figs');if(!el)return;
  const q=QI[S.sel],v=figs(q.id);
  el.hidden=!v.length;if(!v.length){el.innerHTML='';return;}
  const ae=document.activeElement,aid=ae&&el.contains(ae)?ae.id:'',all=S.fig==='all',one=v[S.fig];
  el.innerHTML=`<p class="small"><span class="key">Dashed</span> names: their positions were inferred from their linked public statements. They’re the lighter part of each bar. Select a name to see the quote and source.</p>
<div id="fgc" aria-live="polite">${all?v.map(f=>figCard(f,q)).join(''):one?figCard(one,q):''}</div>
<div class="arow"><button type="button" class="linkbtn" id="fg-all" data-fig="all">${all?'Hide quotes':v.length===1?'Show the quote':`Show all ${v.length} quotes`}</button><span class="small" style="margin:0">Is this you, or is something wrong? <button type="button" class="linkbtn sm" id="fg-fix" data-fix="1" aria-expanded="${!!S.fx}">Confirm or correct it</button></span></div>${S.fx?fixHTML(v):''}`;
  if(aid){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}
}

function msgHTML(m){
  const q=QI[m.q],s=stance(m.by,m.q);
  const del=S.live&&S.me&&(m.by===S.me||isOwner());
  const id=`m-${safe(m.by)}-${safe(m.id)}`;
  return `<div class="msg${S.hl===id?' hl':''}" id="${id}" tabindex="-1"><p class="meta"><b>${esc(nm(m.by))}</b>${s!=null?`<span class="pill">${q.o[s]}</span>`:''}<span>${when(m.t)}</span>${news().includes(m)?'<span class="new">New</span>':''}</p><p class="tx">${esc(m.x)}</p>${del?`<button type="button" class="linkbtn sm" id="d-${safe(m.by)}-${safe(m.id)}" data-del="${esc(m.id)}" data-by="${esc(m.by)}">Remove</button>`:''}</div>`;
}
function composer(key,label,ph){
  const id=safe(key);
  return `<div class="comp"><label class="fl" for="t-${id}">${label}</label><textarea id="t-${id}" data-draft="${esc(key)}" rows="3" maxlength="2000" placeholder="${esc(ph)}">${esc(S.drafts[key]||'')}</textarea><div class="act"><button class="btn" type="button" id="pb-${id}" data-post="${esc(key)}">Post</button>${key[0]==='r'?`<button class="btn alt" type="button" id="x-${id}" data-cancel="1">Cancel</button>`:''}<span class="cmsg" role="status" id="cm-${id}"></span></div></div>`;
}
const OPEN='Not sure, but open to hearing arguments.';
function sugBtn(u){return canPost()&&u!==S.me&&S.reply!==u?`<button type="button" class="linkbtn" id="sg-${safe(u)}" data-suggest="${esc(u)}">Suggest something</button>`:'';}
function threadHTML(u,q){
  const ms=S.msgs.filter(m=>m.q===q.id&&m.to===u).sort((a,b)=>a.t-b.t);
  let h=ms.length?`<div class="thread">${ms.map(msgHTML).join('')}</div>`:'';
  if(canPost()){
    const sg=S.sug&&S.reply===u;
    const label=sg?`Suggest what might change ${esc(nm(u))}’s mind`:u===S.me?'Add to your thread':`Reply to ${esc(nm(u))}`;
    h+=S.reply===u?`<div class="thread">${composer('r:'+q.id+':'+u,label,sg?'A fact, event or argument that might move them':'What do you see differently, and why?')}</div>`:`<button type="button" class="linkbtn" id="rb-${safe(u)}" data-reply="${esc(u)}">${label}</button>`;
  }
  return h;
}
function cardHTML(u,q){
  const a=S.people[u].a[q.id],ys=stance(S.me,q.id),dt=dated(a);
  let dist='';
  if(ys!=null&&u!==S.me){const d=Math.abs(a.s-ys);dist=d===0?'Same as your view':d===4?'Opposite of your view':`${d} ${d===1?'step':'steps'} from your view`;}
  return `<article class="card" id="p-${safe(u)}"><div class="who"><b>${esc(nm(u))}</b><span class="pill">${q.o[a.s]}</span>${dist?`<span class="dist">${dist}</span>`:''}${dt?`<span class="dist">${dt}</span>`:''}</div>${a.w?`<h4>Main reason</h4><p class="tx">${esc(a.w)}</p>`:'<p class="tx mut">No reasoning added.</p>'}${a.u?`<h4>What would change ${u===S.me?'your':'their'} mind</h4><p class="tx">${OPEN}</p>${sugBtn(u)}`:a.c?`<h4>What would change ${u===S.me?'your':'their'} mind</h4><p class="tx">${esc(a.c)}</p>`:''}${changesHTML(u,q)}${threadHTML(u,q)}</article>`;
}
function talkHTML(){
  if(!S.got)return `<p class="mut">${S.dbState==='none'||S.failed?'':'Loading discussion…'}</p>`;
  const q=QI[S.sel],qm=S.msgs.filter(m=>m.q===q.id);
  const holders=Object.keys(S.people).filter(u=>S.people[u].a[q.id]);
  const shown=[...holders].sort((a,b)=>act(b,q.id)-act(a,q.id));
  let h='<h3>Everyone’s reasoning</h3>';
  h+=shown.length?shown.map(u=>cardHTML(u,q)).join(''):'<p class="mut">No one has added a position here yet.</p>';
  const gen=qm.filter(m=>!m.to||!holders.includes(m.to)).sort((a,b)=>a.t-b.t);
  h+='<h3>General discussion</h3>'+gen.map(msgHTML).join('');
  if(canPost())h+=composer('g:'+q.id,'Add to the general discussion','A question, a consideration, or a point that cuts across positions');
  else{
    if(!gen.length)h+='<p class="mut">Nothing here yet.</p>';
    if(S.fb&&S.authReady&&!S.me)h+='<p class="small">Sign in to reply or add to the discussion. <button class="linkbtn" type="button" data-signin="1">Sign in with Google</button></p>';
    else if(S.me&&S.live)h+=`<p class="small">Choose how your name appears to reply or add to the discussion. ${nameBtn('talk','linkbtn')}</p>`;
  }
  return h;
}
// Shown in place of the controls that need a name, to anyone signed in who hasn't chosen one.
function nameBtn(k,cls='btn'){return `<button class="${cls}" type="button" id="nmb-${k}" data-name="${k}">Choose your name</button>`;}
function acctHTML(){
  if(S.dbState!=='ok'||!S.authReady)return '';
  const msg=S.acctMsg?`<p class="small" role="status">${esc(S.acctMsg)}</p>`:'';
  if(!S.me)return `<div class="arow"><button class="btn" type="button" id="signin" data-signin="1">Sign in with Google</button><span class="small" style="margin:0">to add your position or reply. Reading doesn’t need an account.</span></div>${msg}`;
  if(!S.live)return '<p class="small">Loading your account…</p>';
  const n=myName();
  if(!n)return `<div class="arow">${nameBtn('acct')}<button class="linkbtn" type="button" id="signout">Sign out</button></div>${msg}`;
  return `<div class="arow"><span>Signed in as <b>${esc(n)}</b></span><button class="linkbtn" type="button" id="nm-edit">Change name</button><button class="linkbtn" type="button" id="signout">Sign out</button></div>${S.acc.saved?`<label class="ck"><input type="checkbox" id="mailon"${S.acc.off?'':' checked'}> <span>Email me when someone replies to me (once a day at most)</span></label>`:''}${msg}${importHTML()}`;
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

// ---- Donation picks ----
// The first 50 people to give reasoning on a question can each name an org for the page owner to donate $50 to.
// Picks are public, in meta/gifts. Any made before that changed are only in d/, which just that person and the owner can read.
// The question that qualifies someone: this one if they gave a reason here, otherwise any other.
function reasonedOn(){
  const p=S.me&&S.people[S.me];if(!p)return null;
  return [S.sel,...Q.map(q=>q.id)].find(id=>p.a[id]&&p.a[id].w.trim())||null;
}
function skipped(){try{return localStorage.getItem('giftskip:'+S.me)==='1';}catch(_){return !!S.gf.skip;}}
function setSkip(on){S.gf.skip=on;try{if(on)localStorage.setItem('giftskip:'+S.me,'1');else localStorage.removeItem('giftskip:'+S.me);}catch(_){}}
// Orgs others have picked, each listed once.
function ideas(){
  const o=new Map();for(const p of S.picks){const k=p.o.trim().toLowerCase();if(!o.has(k))o.set(k,p.o.trim());}
  const v=[...o.values()];
  return v.length?`<p class="tx">Chosen so far: ${esc(v.slice(0,8).join(', '))}${v.length>8?` and ${v.length-8} more`:''}</p>`:'';
}
function giftHTML(){
  const g=S.gf;
  if(!canPost()||isOwner()||!g.ready)return '';
  if(g.pick)return g.msg?`<div class="gift"><p role="status">${esc(g.msg)}</p></div>`:'';
  if(S.gifts>=MAX_GIFTS)return g.msg?`<div class="gift"><p role="status">${esc(g.msg)}</p></div>`:'';
  if(!reasonedOn())return Object.keys(S.people[S.me].a).length?'<div class="gift"><p>Add your main reason to a position, and you can choose an AI safety org for me to donate $50 to.</p></div>':'';
  if(skipped())return '<button type="button" class="linkbtn" id="gf-open">Choose an AI safety org for my $50 donation</button>';
  return `<form class="gift" id="gff" novalidate><h3>Where should I donate $50?</h3><p>Thanks for adding your reasoning. Name an AI safety org and I, Adam Kruger, will personally donate $50 to it on your behalf.</p><p>Your donation choice will be public on this site, for others to get inspiration on where to donate to.</p>${ideas()}<label class="fl" for="gf-o">AI safety org</label><input type="text" id="gf-o" data-draft="gift" maxlength="200" autocomplete="off" value="${esc(S.drafts.gift||'')}"><p class="small">It will show with your display name, and you can’t change it after sending. If I can’t donate to your pick, I’ll ask you for another.</p><div class="act"><button class="btn" type="submit" id="gf-send"${g.busy?' disabled':''}>Send</button><button class="linkbtn" type="button" id="gf-skip">Skip</button>${g.msg?`<span class="small" role="status">${esc(g.msg)}</span>`:''}</div></form>`;
}
function picksHTML(){
  const g=S.gf;
  if(!isOwner())return S.picks.length?`<h2 id="pkh">Where people chose to donate</h2><p class="small">I’m personally donating $50 to an AI safety org on behalf of each person here.</p><ul class="sgl">${S.picks.map(m=>`<li><p class="meta"><b>${esc(nm(m.by))}</b><span>${when(m.t)}</span></p><p class="tx">${esc(m.o)}</p></li>`).join('')}</ul>`:'';
  const h=`<h2 id="pkh">Donation picks (${S.gifts} of ${MAX_GIFTS})</h2><p class="small">Orgs people chose for your $50 donations. Visitors see the names and orgs here too. “Remove” takes a pick off the public list, but you’ll still see it.</p>`;
  if(g.err)return h+`<p class="mut">${esc(g.err)}</p>`;
  if(!g.ready)return h+'<p class="mut">Loading picks…</p>';
  return h+(g.all.length?`<ul class="sgl">${g.all.map(m=>`<li><p class="meta"><b>${esc(nm(m.by))}</b><span>${when(m.t)}</span></p><p class="tx">${esc(m.o)}</p>${has(m.q)?`<p class="small">Gave reasoning on <a href="#${m.q}">${QI[m.q].t}</a></p>`:''}${S.picks.some(p=>p.by===m.by)?`<button type="button" class="linkbtn sm" id="pk-${safe(m.by)}" data-pkdel="${esc(m.by)}">Remove</button>`:'<p class="small">Not on the public list</p>'}</li>`).join('')}</ul>`:'<p class="mut">No picks yet.</p>');
}
// Owner: every pick. Anyone else signed in: only their own. If theirs can't be loaded, they aren't prompted.
function syncGift(){
  const g=S.gf,mode=!S.fb||!S.me||!S.gotM?'':isOwner()?'all':'mine',key=mode&&mode+':'+S.me;
  if(key===g.key)return;
  if(g.unsub)g.unsub();
  Object.assign(g,{key,unsub:null,ready:false,pick:'',all:[],err:'',busy:false,msg:'',skip:false});S.drafts.gift='';
  if(!key)return;
  const {F,fs}=S.fb;
  const read=d=>{const v=d.data({serverTimestamps:'estimate'})||{};return {by:d.id,o:str(v.o,200),q:str(v.q,40),t:millis(v.t)};};
  if(mode==='all')g.unsub=F.onSnapshot(F.collection(fs,'d'),snap=>{
    if(g.key!==key)return;
    g.all=snap.docs.map(read).sort((a,b)=>b.t-a.t);g.ready=true;paintRegion('#picks');
  },()=>{if(g.key!==key)return;g.err='Picks couldn’t be loaded. Reload the page to try again.';paintRegion('#picks');});
  else g.unsub=F.onSnapshot(F.doc(fs,'d',S.me),d=>{
    if(g.key!==key||(!d.exists()&&d.metadata.fromCache))return;
    g.pick=d.exists()?read(d).o:'';g.ready=true;paintRegion('#gift');paintAdd();
  },()=>{});
}
// Repaints the prompt even while its field has focus, then focuses an element.
function paintGift(focusId){
  const a=document.activeElement;if(a&&$('#gift').contains(a))a.blur();
  paintRegion('#gift');
  if(focusId){const n=document.getElementById(focusId);if(n)n.focus({preventScroll:true});}
}
async function hidePick(b){
  if(!isOwner()||!arm(b))return;
  const {F,fs}=S.fb;
  b.disabled=true;
  try{await F.updateDoc(F.doc(fs,'meta','gifts'),new F.FieldPath('p',b.dataset.pkdel),F.deleteField());}
  catch(e){if(b.isConnected){b.disabled=false;delete b.dataset.armed;b.textContent=errText(e);}}
}
async function sendGift(){
  const g=S.gf,key=g.key,q=reasonedOn(),o=(S.drafts.gift||'').trim().slice(0,200);
  if(!canPost()||!q||g.busy)return;
  if(o.length<2){g.msg='Name an org first.';paintGift('gf-o');return;}
  const {F,fs}=S.fb,count=F.doc(fs,'meta','gifts'),mine=F.doc(fs,'d',S.me);
  g.busy=true;g.msg='Sending…';paintGift();
  let msg='';
  try{
    const claim=()=>F.runTransaction(fs,async t=>{
      const n=num((await t.get(count)).get('n'));
      if(n>=MAX_GIFTS)return false;
      t.set(count,{n:n+1,p:{[S.me]:{o,t:F.serverTimestamp()}}},{merge:true});t.set(mine,{o,q,t:F.serverTimestamp()});
      return true;
    });
    // If someone else's pick lands first, the rules refuse this one for its out-of-date count, so try again.
    let ok;
    for(let i=0;ok===undefined;i++){
      try{ok=await claim();}
      catch(e){if(i>=4||e.code!=='permission-denied')throw e;await new Promise(r=>setTimeout(r,200+Math.random()*400));}
    }
    if(g.key!==key)return;
    if(ok){g.pick=o;S.drafts.gift='';msg=`Thanks! I’ll donate $50 to ${o} on your behalf.`;}
    else{S.gifts=MAX_GIFTS;msg=`Sorry, all ${MAX_GIFTS} donations were claimed before yours was sent.`;}
  }catch(e){if(g.key!==key)return;msg=errText(e);}
  g.busy=false;g.msg=msg;paintGift(g.pick?'addpos':'gf-send');
}

const REG={'#talk':talkHTML,'#acct':acctHTML,'#news':newsHTML,'#sugg':suggHTML,'#gift':giftHTML,'#picks':picksHTML};
function paintRegion(sel){
  const el=$(sel);if(!el)return;
  const ae=document.activeElement;
  if(ae&&el.contains(ae)&&ae.matches('textarea,input')){pend.add(sel);return;}
  pend.delete(sel);
  const aid=ae&&el.contains(ae)?ae.id:'';
  el.innerHTML=REG[sel]();
  if(aid){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}
}
function paintRegions(){paintRegion('#talk');}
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
    else note='Choose how your name appears to add your position. '+nameBtn('form');
  }
  n.innerHTML=note;n.hidden=ok;
}
// The form stays folded behind one button until someone opens it, so readers go straight to everyone's reasoning.
function formOpen(){return S.open===S.sel||!!S.f[S.sel];}
// Reminds people of the donation offer until they've added a position. After that, giftHTML takes over.
function giftNote(){
  if(S.gifts>=MAX_GIFTS||(S.me&&(isOwner()||!S.gf.ready||S.gf.pick||(S.people[S.me]&&Object.keys(S.people[S.me].a).length))))return '';
  return '<p class="gn">Add your reasoning and I’ll donate $50 to an AI safety org you choose.</p>';
}
function addHTML(){
  if(S.dbState!=='ok'||!S.got||!S.authReady)return '';
  const q=QI[S.sel],sv=saved();
  if(!S.me)return '<div class="arow"><button class="btn" type="button" data-signin="1" data-open="1">Add your position</button><span class="small">Sign in with Google to add yours. Reading doesn’t need an account.</span></div>'+giftNote();
  if(S.live&&!myName())return `<div class="arow">${nameBtn('add')}<span class="small">to add your position.</span></div>`+giftNote();
  const label=sv?'Edit your position':'Add your position';
  const cur=sv?`<span>Your position: <b>${q.o[sv.s]}</b></span>`:'';
  const msg=S.addMsg?`<span class="small" role="status">${esc(S.addMsg)}</span>`:'';
  return `<div class="arow">${cur}<button class="btn${sv?' alt':''}" type="button" id="addpos">${label}</button>${msg}</div>${giftNote()}`;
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
    t=n?`${n} ${n===1?'person has':'people have'} added positions so far.`:'No one has added a position yet.';
    if(S.me){const k=Q.filter(q=>stance(S.me,q.id)!=null).length;t+=` You’ve added yours on ${k} of ${Q.length} questions.`;}
    if(INFERRED)t+=` Positions for ${INFERRED}${n?' others':' people'} have been inferred based on their public statements.`;
    if(S.failed)t+=' '+S.failed;
  }
  $('#status').textContent=t;
}
function refresh(){
  syncSugg();syncAcc();syncGift();
  $('#pickbox').hidden=!isOwner()&&!S.picks.length;
  if(S.gifts>=MAX_GIFTS)$('#giftline').textContent=`All ${MAX_GIFTS} of my $50 donations to AI safety orgs have been claimed. Thank you to everyone who took part!`;
  paintRegion('#acct');paintRegion('#news');paintList();syncForm();paintAdd();paintSpec();paintRegions();paintRegion('#sugg');paintRegion('#gift');paintRegion('#picks');status();followLink();syncName();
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
  // Kept in S.hl too, so a repaint in the meantime doesn't lose it.
  S.hl=id;el.classList.add('hl');
  setTimeout(()=>{if(S.hl===id)S.hl='';const n=document.getElementById(id);if(n&&S.hl!==id)n.classList.remove('hl');},1600);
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
    for(const m of repliesIn(qid,d)){P(m.by);msgs.push(m);}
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
    if(S.sel===qid&&msg.isConnected){closeForm('Saved.');paintRegion('#gift');if($('#gff'))$('#gff').scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});}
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
  // k marked a “possible root of disagreement”, since removed. The rules still require it, so it's always false.
  b.disabled=true;if(cm)cm.textContent='Posting…';
  try{
    await F.setDoc(qref(qid),{r:{[S.me]:{[rid]:{to,x:x.slice(0,2000),k:false,t:F.serverTimestamp()}}},last:rid},{merge:true});
    S.drafts[key]='';
    if(to!==null&&S.reply===to){S.reply=null;S.sug=false;}
    const a=document.activeElement;if(a&&a.closest&&a.closest('#talk'))a.blur();
    paintRegions();
  }catch(e){if(b.isConnected)b.disabled=false;if(cm&&cm.isConnected)cm.textContent=errText(e);}
}
// ---- Display name ----
// A pop-up over the page, so people see it wherever they've scrolled to. It opens by itself after a sign-in with no name yet.
function openName(from){
  const d=$('#nmd');if(!S.live||!S.me||d.open)return;
  const n=myName();
  d.dataset.from=from||'';
  $('#nm-in').value=(n||(S.authUser&&S.authUser.displayName)||'').slice(0,60);
  $('#nm-msg').textContent='';$('#nm-save').disabled=false;
  $('#nm-cancel').textContent=n?'Cancel':'Not now';
  d.showModal();$('#nm-in').select();
}
function syncName(){
  if(!S.askName||!S.me||!S.live)return;
  S.askName=false;
  if(!myName())openName();
}
async function saveName(){
  const d=$('#nmd'),msg=$('#nm-msg'),b=$('#nm-save'),me=S.me,from=d.dataset.from;
  const v=$('#nm-in').value.trim().replace(/\s+/g,' ').slice(0,60);
  if(!v){msg.textContent='Enter a name first.';$('#nm-in').focus();return;}
  if(!S.live||!me||b.disabled)return;
  if(v!==myName()){
    const {F,fs}=S.fb;
    b.disabled=true;msg.textContent='Saving…';
    try{await F.setDoc(F.doc(fs,'meta','names'),{[me]:v},{merge:true});}
    catch(e){if(S.me===me){msg.textContent=errText(e);b.disabled=false;}return;}
    b.disabled=false;
    if(S.me!==me)return;
  }
  if(!d.open)return;
  d.close();refresh();
  // Put people back at what they were about to do.
  if(from==='add')openForm();
  else if(from==='talk'){const t=document.getElementById('t-'+safe('g:'+S.sel));if(t)t.focus();}
  else if(from==='acct'||from==='edit'){const t=$('#nm-edit');if(t)t.focus({preventScroll:true});}
  else if(formOpen()){const t=document.querySelector('#you input[name=st]:checked')||$('#st0');if(t)t.focus();}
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
  S.acctMsg='';S.askName=true;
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
  else if(d.pkdel)hidePick(t);
  else if(t.id==='gf-skip'){setSkip(true);S.gf.msg='';paintGift('gf-open');}
  else if(t.id==='gf-open'){setSkip(false);paintGift('gf-o');}
  else if(t.id==='addpos')openForm();
  else if(t.id==='fclose')closeForm();
  else if(t.id==='signout'||d.signout)signOutNow();
  else if(d.name)openName(d.name);
  else if(t.id==='nm-edit')openName('edit');
  else if(t.id==='nm-cancel')$('#nmd').close();
  else if(t.id==='imp-go')doImport();
  else if(d.fix!=null){
    const open=d.fix==='1'&&!(S.fx&&!S.fx.done);S.fx=open?{p:typeof S.fig==='number'?S.fig:0,k:null}:null;paintFigs();$(open?'#fx-p':'#fg-fix').focus();
  }
  else if(d.fig!=null){const k=d.fig==='all'?'all':+d.fig;S.fig=S.fig===k?null:k;paintSpec();paintFigs();}
  else if(d.go!=null)jump('p-'+safe(d.go));
  else if(d.jump)jump(d.jump);
  else if(d.news){const m=S.msgs.find(x=>x.id===d.news&&x.by===d.by);if(m)openReply(m);}
  else if(t.id==='n-all')readAll();
  else if(d.reply!=null||d.suggest!=null){S.reply=d.reply!=null?d.reply:d.suggest;S.sug=d.suggest!=null;paintRegions();const ta=document.getElementById('t-'+safe('r:'+S.sel+':'+S.reply));if(ta)ta.focus();}
  else if(d.cancel){S.reply=null;S.sug=false;paintRegions();}
  else if(d.post)post(t);
  else if(d.del)delMsg(t);
  else if(d.hdel)delChange(t);
  else if(t.id==='clr')clearPos(t);
});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.draft!=null)S.drafts[t.dataset.draft]=t.value;
  else if(t.closest&&t.closest('#you'))S.f[S.sel]=readForm();
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='mailon')setMail(t.checked);
  else if(t.closest&&t.closest('#you')){S.f[S.sel]=readForm();if(t.id==='uns')$('#chg').hidden=t.checked;paintChange();}
});
document.addEventListener('submit',e=>{
  if(e.target.id==='you'){e.preventDefault();savePos();}
  else if(e.target.id==='nmf'){e.preventDefault();saveName();}
  else if(e.target.id==='sgf'){e.preventDefault();sendSugg();}
  else if(e.target.id==='fxf'){e.preventDefault();sendFix();}
  else if(e.target.id==='gff'){e.preventDefault();sendGift();}
});
document.addEventListener('change',e=>{if(!S.fx||S.fx.done)return;if(e.target.id==='fx-p')S.fx.p=+e.target.value;else if(e.target.name==='fxk'){S.fx.k=+e.target.value;paintFigs();}});
addEventListener('hashchange',()=>{select(readHash(),true);followLink();});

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
    if(id!==S.me){S.me=id;if($('#nmd').open)$('#nmd').close();S.reply=null;S.f={};S.acctMsg='';S.open=id&&S.wantOpen===S.sel?S.sel:null;S.addMsg='';S.sg.open=!!(id&&S.sg.want);S.sg.msg='';S.drafts['sg:x']='';S.drafts['sg:w']='';}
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
    let names={},owner=null,gifts=0,picks=[];
    for(const d of snap.docs){
      if(d.id==='names')names=d.data()||{};
      else if(d.id==='site'){const o=(d.data()||{}).owner;owner=typeof o==='string'?o:null;}
      else if(d.id==='gifts'){
        const v=d.data({serverTimestamps:'estimate'})||{},p=v.p&&typeof v.p==='object'?v.p:{};
        gifts=num(v.n);
        picks=Object.keys(p).map(u=>({by:u,o:str(p[u]&&p[u].o,200),t:millis(p[u]&&p[u].t)})).filter(x=>x.o).sort((a,b)=>b.t-a.t);
      }
    }
    S.names=names;S.owner=owner;S.gifts=gifts;S.picks=picks;S.gotM=true;if(!snap.metadata.fromCache)S.liveM=true;
    rebuild();refresh();
  },fail);
  refresh();
}
const h=readHash();
if(has(h))S.sel=h;
paintList();buildDetail();paintRegion('#sugg');status();
if(has(h)&&innerWidth<900)$('#detail').scrollIntoView();
connect();
