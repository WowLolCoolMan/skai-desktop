// No networking, credential access, persistence, or background polling.
// These inputs are local adapter receipts, not renderer-asserted auth grants.
export type EvidenceState = "known" | "partial" | "unknown" | "stale";
type Source = "api-response" | "observed-app-response" | "codex-app-server" | "claude-code-statusline" | "manual";
export type ApiScope = Readonly<{ provider:"openai"|"anthropic"; accountKey:string; modelKey:string; routeKey:string }>;
export type SubscriptionScope = Readonly<{ product:"codex"|"claude-code"|"other"; accountKey:string; meterKey:string }>;
type Clock = Readonly<{ nowMs:number; freshForMs:number }>;
type Evidence<T> = Readonly<{
  schemaVersion:1; source:Source; state:EvidenceState;
  observedAtMs:number|null; current:T|null; lastObserved:T|null;
}>;
type Window = Readonly<{ limit:number|null; remaining:number|null; resetAtMs:number|null }>;
type SubscriptionWindow = Readonly<{ usedPercent:number|null; durationMins:number|null; resetAtMs:number|null }>;
const count = (value:unknown):number|null => typeof value==="number" && Number.isSafeInteger(value) && value>=0 ? value : null;
const pct = (value:unknown):number|null => typeof value==="number" && Number.isFinite(value) && value>=0 && value<=100 ? value : null;
const textCount = (value:unknown):number|null => typeof value==="string" && /^\d{1,16}$/.test(value) ? count(Number(value)) : null;
const seconds = (value:unknown):number|null => { const n=count(value); return n!==null&&n>0 ? count(n*1_000) : null; };
const key = (value:unknown):value is string => typeof value==="string" && value.length>0 && value.length<=128;
const scopeKeys = (left:unknown[], right:unknown[]) => left.every((v,i)=>key(v)&&v===right[i]);
const obj = (v:unknown):Record<string,unknown> => v!==null && typeof v==="object" && Object.getPrototypeOf(v)===Object.prototype ? v as Record<string,unknown> : {};
const fields = (v:object) => Object.values(v).filter(x=>x!==null).length;
const noEvidence = <T>(source:Source):Evidence<T> => ({schemaVersion:1,source,state:"unknown",observedAtMs:null,current:null,lastObserved:null});
function evidence<T>(source:Source, data:T, supplied:number, supported:number, captured:number, clock:Clock, resetAt?:number|null):Evidence<T> {
  const {nowMs,freshForMs}=clock;
  if (!supplied || count(nowMs)===null || count(freshForMs)===null || count(captured)===null || captured>nowMs) return noEvidence(source);
  const stale=nowMs-captured>freshForMs || (resetAt!=null && nowMs>=resetAt);
  return {schemaVersion:1,source,state:stale?"stale":supplied===supported?"known":"partial",
    observedAtMs:captured,current:stale?null:data,lastObserved:stale?data:null};
}

// OpenAI API reset headers are relative duration strings (e.g. 1s, 6m0s).
function durationMs(value:unknown):number|null {
  if(typeof value!=="string"||!value||value.length>30)return null;
  const chunks=[...value.matchAll(/(\d+)(ms|d|h|m|s)/g)];
  if(chunks.map(m=>m[0]).join("")!==value)return null;
  const unit={d:86400000,h:3600000,m:60000,s:1000,ms:1};
  let last=Infinity, ms=0;
  for(const [,n,u] of chunks){
    const factor=unit[u as keyof typeof unit];
    if(factor>=last)return null; last=factor; ms+=Number(n)*factor;
  }
  return count(ms);
}
function strictTimestamp(v:unknown):number|null {
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v))return null;
  const y=Number(v.slice(0,4)), month=Number(v.slice(5,7)), day=Number(v.slice(8,10));
  if(y<2000||month<1||month>12||day<1||day>new Date(Date.UTC(y,month,0)).getUTCDate()||Number(v.slice(11,13))>23)return null;
  return count(Date.parse(v));
}
type HeaderReceipt = Readonly<{ kind:"approved-direct-response"; scope:ApiScope; observedAtMs:number; headers:Readonly<Record<string,string|undefined>> }>;
export function apiRateWindows(expected:ApiScope, receipt:HeaderReceipt, clock:Clock):Readonly<Record<string,Evidence<Window>>> {
  const exact=receipt.kind==="approved-direct-response"&&scopeKeys(
    [expected.provider,expected.accountKey,expected.modelKey,expected.routeKey],
    [receipt.scope?.provider,receipt.scope?.accountKey,receipt.scope?.modelKey,receipt.scope?.routeKey]);
  const openai=expected.provider==="openai";
  const buckets=openai?["requests","tokens","project-tokens"]:["requests","tokens","input-tokens","output-tokens"];
  return Object.fromEntries(buckets.map(bucket=>{
    if(!exact)return [bucket,noEvidence("api-response")];
    // Headers must already be an allowlisted lower-case projection of the direct response.
    const prefix=openai?"x-ratelimit":"anthropic-ratelimit";
    const hd=(field:string)=>receipt.headers[openai?`${prefix}-${field}-${bucket}`:`${prefix}-${bucket}-${field}`];
    const limit=textCount(hd("limit"));
    let remaining=textCount(hd("remaining"));
    if(limit!==null&&remaining!==null&&remaining>limit)remaining=null;
    const duration=openai?durationMs(hd("reset")):null;
    const resetAtMs=openai?(duration===null?null:count(receipt.observedAtMs+duration)):strictTimestamp(hd("reset"));
    const data={limit,remaining,resetAtMs};
    return [bucket,evidence("api-response",data,fields(data),3,receipt.observedAtMs,clock,resetAtMs)];
  }));
}

type SubscriptionReceipt = Readonly<{
  scope:SubscriptionScope; capturedAtMs:number; payload:unknown;
}> & ({ kind:"approved-codex-app-server" }|{ kind:"approved-claude-code-statusline" }|{ kind:"explicit-manual-snapshot" });
export function subscriptionWindows(expected:SubscriptionScope, receipt:SubscriptionReceipt, clock:Clock):Readonly<Record<string,Evidence<SubscriptionWindow>>> {
  const codex=expected.product==="codex", claude=expected.product==="claude-code";
  const slots=codex?["primary","secondary"]:claude?["five_hour","seven_day"]:["primary","secondary"];
  const manual=receipt.kind==="explicit-manual-snapshot";
  const source:Source=manual?"manual":codex?"codex-app-server":claude?"claude-code-statusline":"manual";
  const exact=scopeKeys([expected.product,expected.accountKey,expected.meterKey],[receipt.scope?.product,receipt.scope?.accountKey,receipt.scope?.meterKey]);
  const approved=manual || (codex&&receipt.kind==="approved-codex-app-server") || (claude&&receipt.kind==="approved-claude-code-statusline");
  const payload=obj(receipt.payload);
  // Codex keyed meters are independent. Legacy unkeyed snapshot is admitted
  // only if its explicit limitId matches; never mix in a missing keyed window.
  const haveCodexMap=payload.rateLimitsByLimitId!=null;
  const legacy=obj(payload.rateLimits);
  const codexMeter=haveCodexMap?obj(obj(payload.rateLimitsByLimitId)[expected.meterKey]):legacy.limitId===expected.meterKey?legacy:{};
  const windows=manual?obj(payload.windows):codex?codexMeter:obj(payload.rate_limits);
  return Object.fromEntries(slots.map(slot=>{
    if(!approved||!exact||(!manual&&claude&&expected.meterKey!=="subscription"))return [slot,noEvidence(source)];
    const row=obj(windows[slot]);
    const usedPercent=pct(manual||codex?row.usedPercent:row.used_percentage);
    const reportedDuration=count(row.windowDurationMins);
    const durationMins=manual||codex?(reportedDuration===0?null:reportedDuration):null;
    const resetAtMs=manual?count(row.resetAtMs):seconds(codex?row.resetsAt:row.resets_at);
    // Claude's documented window names are exact identities; this adapter
    // does not turn them into a synthetic observed duration or poll gateway spend.
    const value={usedPercent,durationMins,resetAtMs};
    const essential=Number(usedPercent!==null)+Number(resetAtMs!==null);
    return [slot,evidence(source,value,essential||fields(value),2,receipt.capturedAtMs,clock,resetAtMs)];
  }));
}

type AppScope = Readonly<{ providerKey:string; accountKey:string; modelKey:string; sessionKey:string }>;
type AppReceipt = Readonly<{
  kind:"app-observed-provider-response"; scope:AppScope; observationKey:string; observedAtMs:number;
  inputTokens?:unknown; outputTokens?:unknown; totalTokens?:unknown;
}>;
type Counts = Readonly<{ observedResponses:number; inputTokens:number|null; outputTokens:number|null; totalTokens:number|null }>;
export function appSessionUsage(expected:AppScope, receipts:readonly AppReceipt[], clock:Clock):Evidence<Counts> {
  const source="observed-app-response";
  if(receipts.length>4096)return noEvidence(source);
  const rows=new Map<string,{ observed:number; values:[number|null,number|null,number|null] }>();
  const rejected=new Set<string>();
  for(const row of receipts){
    if(row.kind!=="app-observed-provider-response" || !key(row.observationKey) || count(row.observedAtMs)===null || row.observedAtMs>clock.nowMs ||
       !scopeKeys([expected.providerKey,expected.accountKey,expected.modelKey,expected.sessionKey],[row.scope?.providerKey,row.scope?.accountKey,row.scope?.modelKey,row.scope?.sessionKey])) continue;
    const item={observed:row.observedAtMs,values:[count(row.inputTokens),count(row.outputTokens),count(row.totalTokens)] as [number|null,number|null,number|null]};
    const prev=rows.get(row.observationKey);
    if(prev && prev.values.some((v,i)=>v!==item.values[i]))rejected.add(row.observationKey);
    if(!prev||item.observed<prev.observed)rows.set(row.observationKey,item);
  }
  const unique=[...rows].filter(([id])=>!rejected.has(id)).map(([,item])=>item);
  if(!unique.length)return noEvidence(source);
  // No derived totals. Missing, conflicting duplicates or integer overflow
  // invalidate the session aggregate for that field, not the other fields.
  const sum=(index:0|1|2)=>(rejected.size||unique.some(item=>item.values[index]===null))?null:count(unique.reduce((n,item)=>n+item.values[index]!,0));
  const data={ observedResponses:unique.length,inputTokens:sum(0),outputTokens:sum(1),totalTokens:sum(2) };
  return evidence(source,data,fields(data),4,Math.max(...unique.map(item=>item.observed)),clock);
}
