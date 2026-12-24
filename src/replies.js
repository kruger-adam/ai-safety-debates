// Reading replies out of the question documents, and deciding which are new to someone.
// Shared by the page and the daily email, so both always agree.
export const replyKey=m=>m.by+'/'+m.id;
const millis=v=>v&&typeof v.toMillis==='function'?v.toMillis():0;

export function repliesIn(qid,d){
  const out=[],r=d&&d.r&&typeof d.r==='object'?d.r:{};
  for(const by of Object.keys(r)){
    const mine=r[by];if(!mine||typeof mine!=='object')continue;
    for(const id of Object.keys(mine)){
      const m=mine[id];
      if(!m||typeof m!=='object'||typeof m.x!=='string'||!m.x)continue;
      out.push({id,by,q:qid,to:typeof m.to==='string'?m.to:null,x:m.x.slice(0,2000),t:millis(m.t)});
    }
  }
  return out;
}
// A reply is for someone if it's under their position, or if it's the position's author writing back in a thread
// they had already posted in. It stops being new once they open it (read.ids), mark everything up to then as read
// (read.all), or post in that thread after it. Newest first.
export function forYou(msgs,me,read){
  const first={},last={},th=m=>m.q+'/'+m.to;
  for(const m of msgs)if(m.by===me&&m.to){const k=th(m);first[k]=Math.min(first[k]||Infinity,m.t);last[k]=Math.max(last[k]||0,m.t);}
  return msgs.filter(m=>{
    if(!m.to||m.by===me||m.t<=read.all||read.ids.has(replyKey(m)))return false;
    const k=th(m);
    return (m.to===me||(m.by===m.to&&first[k]<m.t))&&!(last[k]>m.t);
  }).sort((a,b)=>b.t-a.t);
}
