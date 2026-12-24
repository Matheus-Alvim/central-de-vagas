// Shared HTTP handler. No database connector or secret is accessible from the browser.
const MAX_BYTES=65536, MAX_EVENTS=100;
const allowedFields=new Set(['source','event_key','company','role','status','event_at']);
const statuses=new Set(['Enviada','Teste','Entrevista','Encerrada','Revisar']);
const sources=new Set(['Gmail','Outlook']);
const safeName=value=> typeof value==='string' && /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,&+()'’/\-]{0,199}$/u.test(value);
const secretFormat=value=>typeof value==='string' && /^[a-f0-9]{64}$/i.test(value);
const equalSecret=(a,b)=>{
  if(!secretFormat(a)||!secretFormat(b)) return false;
  let diff=0; for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
};
const respond=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const validEvent=(e,now)=>e && typeof e==='object' && !Array.isArray(e) &&
  Object.keys(e).length===allowedFields.size&&Object.keys(e).every(k=>allowedFields.has(k))&&
  sources.has(e.source)&&typeof e.event_key==='string'&&/^[a-f0-9]{64}$/.test(e.event_key)&&
  safeName(e.company)&&safeName(e.role)&&statuses.has(e.status)&&
  typeof e.event_at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(e.event_at)&&
  Number.isFinite(Date.parse(e.event_at))&&Date.parse(e.event_at)>=946684800000&&Date.parse(e.event_at)<=now+300000;
async function readText(request){
  if(!request.body)throw new Error('missing');
  const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0, text='';
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw new RangeError('too large')}text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
  finally{reader.releaseLock();}
}
export function createIngestHandler({secret,writeQueue,clock=Date.now}){
  return async request=>{
    if(request.method!=='POST')return respond(405,{ok:false,error:'method_not_allowed'});
    if(!secretFormat(secret)||typeof writeQueue!=='function')return respond(503,{ok:false,error:'unavailable'});
    if(!equalSecret(request.headers.get('x-central-ingest'),secret))return respond(401,{ok:false,error:'unauthorized'});
    if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return respond(415,{ok:false,error:'unsupported_media_type'});
    if(Number(request.headers.get('content-length')||0)>MAX_BYTES)return respond(413,{ok:false,error:'payload_too_large'});
    let payload;
    try{payload=JSON.parse(await readText(request));}catch(e){return respond(e instanceof RangeError?413:400,{ok:false,error:'invalid_payload'});}
    if(!payload||typeof payload!=='object'||Object.keys(payload).length!==1||!Array.isArray(payload.events)||payload.events.length>MAX_EVENTS||!payload.events.every(e=>validEvent(e,clock())))return respond(400,{ok:false,error:'invalid_payload'});
    const keys=new Set(payload.events.map(e=>e.source+'|'+e.event_key));
    if(keys.size!==payload.events.length)return respond(400,{ok:false,error:'duplicate_in_batch'});
    if(!payload.events.length)return respond(200,{ok:true,accepted:0});
    try{
      const accepted=await writeQueue(payload.events);
      if(!Number.isInteger(accepted)||accepted<0||accepted>payload.events.length)throw new Error('bad result');
      return respond(200,{ok:true,accepted});
    }catch{return respond(503,{ok:false,error:'queue_unavailable'});}
  };
}
