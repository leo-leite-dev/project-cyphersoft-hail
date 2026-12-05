'use strict';
function advance(old,id,state,now,ack=false){
  if (state==='busy') return undefined;
  if (state!=='idle'||!id) return old;
  if (ack) return old?.id===id&&old.acked?old:{id,attempt:old?.id===id?old.attempt:1,at:now,acked:true};
  if (old?.id!==id) return {id,attempt:1,at:now,acked:false};
  return old.acked||now-old.at<120000?old:{...old,attempt:old.attempt+1,at:now};
}
module.exports={advance};