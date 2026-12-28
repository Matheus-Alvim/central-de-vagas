// Deploy with private configuration values, never commit real credentials or owner IDs.
// The deployment receives the SHA-256 digest of the dedicated trigger token, not the token.
import {makeHandler,scan} from './radar.mjs';
const owner = Deno.env.get('LUPINHA_OWNER_ID') || '';
const credentialDigest = Deno.env.get('LUPINHA_RADAR_DIGEST') || '';
const base = Deno.env.get('SUPABASE_URL') || '';
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
async function rpc(name:string,args:Record<string,unknown>) {
  if(!base || !service || !owner) throw new Error('missing_config');
  const res=await fetch(base+'/rest/v1/rpc/'+name,{
    method:'POST',
    headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Accept:'application/json'},
    body:JSON.stringify(args),signal:AbortSignal.timeout(8000),redirect:'error'
  });
  if(!res.ok) throw new Error('db_unavailable');
  return await res.json();
}
Deno.serve(makeHandler({
  credentialDigest,
  claim:async()=>await rpc('lupinha_radar_claim_v1',{p_owner:owner})===true,
  search:()=>scan(),
  insert:async (jobs:unknown[])=>await rpc('lupinha_radar_insert_v1',{p_owner:owner,p_jobs:jobs})
}));
