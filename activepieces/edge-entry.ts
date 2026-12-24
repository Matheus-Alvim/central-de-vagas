// Candidate Supabase Edge Function entry, intentionally not deployed.
// Deploy with gateway verify_jwt=false ONLY if the custom webhook secret is securely configured;
// the handler independently authenticates every POST and fails closed without the secret.
import { createIngestHandler } from './ingest-handler.mjs';

const owner = Deno.env.get('CENTRAL_OWNER_ID') ?? '';
const baseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const secret = Deno.env.get('CENTRAL_INGEST_SECRET');
const configured = Boolean(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner) && baseUrl.startsWith('https://') && serviceKey);
const writeQueue = configured ? async (events: unknown[]) => {
  const endpoint = new URL('/rest/v1/rpc/central_ingest_enqueue_v1', baseUrl);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {'Content-Type':'application/json', apikey: serviceKey, Authorization: 'Bearer ' + serviceKey},
    body: JSON.stringify({p_owner:owner,p_events:events}),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Error('queue unavailable');
  return await response.json();
} : undefined;
Deno.serve(createIngestHandler({secret,writeQueue}));
