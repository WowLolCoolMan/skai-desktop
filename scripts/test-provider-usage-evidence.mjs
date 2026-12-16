import assert from "node:assert/strict";
import test from "node:test";
import {apiRateWindows, subscriptionWindows, appSessionUsage} from "../apps/desktop/src/features/usage/providerUsageEvidence.ts";

const now=Date.parse("2026-12-17T12:00:00Z"), clock={nowMs:now,freshForMs:60000};
const open={provider:"openai",accountKey:"synthetic-account",modelKey:"fixture-model",routeKey:"approved-direct-connection"};
const rate=(scope,headers,observedAtMs=now,kind="approved-direct-response")=>({kind,scope,headers,observedAtMs});
const codex={product:"codex",accountKey:"synthetic-account",meterKey:"codex"};
const claude={product:"claude-code",accountKey:"synthetic-account",meterKey:"subscription"};
const receipt=(kind,scope,payload,capturedAtMs=now)=>({kind,scope,payload,capturedAtMs});
const timeSec=Math.floor(now/1000)+60;
const apiHeaders={"x-ratelimit-limit-requests":"10","x-ratelimit-remaining-requests":"0","x-ratelimit-reset-requests":"6m0s"};

test("direct OpenAI route keeps API requests, tokens, project tokens independent and zero is real",()=>{
 const result=apiRateWindows(open,rate(open,{...apiHeaders,"x-ratelimit-remaining-tokens":"21","x-ratelimit-remaining-project-tokens":"2",authorization:"PRIVATE_TOKEN"}),clock);
 assert.deepEqual(result.requests.current,{limit:10,remaining:0,resetAtMs:now+360000});
 assert.equal(result.requests.state,"known");
 assert.deepEqual(result.tokens.current,{limit:null,remaining:21,resetAtMs:null});
 assert.equal(result.tokens.state,"partial");
 assert.equal(result["project-tokens"].current.remaining,2);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_TOKEN|synthetic-account|approved-direct-connection/);
});
test("exact provider/account/model/route and approved direct evidence required",()=>{
 for(const change of [{accountKey:"other"},{provider:"anthropic"},{modelKey:"other"},{routeKey:"other"}]){
  assert.equal(apiRateWindows(open,rate({...open,...change},apiHeaders),clock).requests.state,"unknown");
 }
 assert.equal(apiRateWindows(open,rate(open,apiHeaders,now,"reported-by-compatible-proxy"),clock).requests.state,"unknown");
 assert.equal(apiRateWindows(open,rate(open,apiHeaders,now+1),clock).requests.state,"unknown");
});
test("malformed/impossible header fields do not turn missing values into zero",()=>{
 const result=apiRateWindows(open,rate(open,{"x-ratelimit-limit-tokens":"10","x-ratelimit-remaining-tokens":"11","x-ratelimit-reset-tokens":"10s3m","x-ratelimit-remaining-requests":"0.0"}),clock);
 assert.deepEqual(result.tokens.current,{limit:10,remaining:null,resetAtMs:null});assert.equal(result.requests.state,"unknown");
});
test("Anthropic's documented RFC3339 input/output windows stay separate",()=>{
 const scope={...open,provider:"anthropic"};
 const result=apiRateWindows(scope,rate(scope,{"anthropic-ratelimit-input-tokens-remaining":"0","anthropic-ratelimit-input-tokens-reset":"2026-12-17T13:00:10+01:00","anthropic-ratelimit-output-tokens-limit":"9","anthropic-ratelimit-output-tokens-reset":"2026-02-30T00:00:00Z"}),clock);
 assert.deepEqual(result["input-tokens"].current,{limit:null,remaining:0,resetAtMs:now+10000});
 assert.deepEqual(result["output-tokens"].current,{limit:9,remaining:null,resetAtMs:null});
 assert.equal(result.tokens.state,"unknown");
});
test("reset or freshness expiry marks last observed stale, without inventing refill",()=>{
 const stale=apiRateWindows(open,rate(open,{...apiHeaders,"x-ratelimit-reset-requests":"1s"},now-1000),clock).requests;
 assert.equal(stale.state,"stale");assert.equal(stale.current,null);assert.equal(stale.lastObserved.remaining,0);
 const old=apiRateWindows(open,rate(open,apiHeaders,now-61000),clock).requests;
 assert.equal(old.state,"stale");assert.equal(old.current,null);
});
test("Codex keyed-meter preference uses only the selected complete snapshot, no alias or secondary merge",()=>{
 const p={rateLimitsByLimitId:{codex:{primary:{usedPercent:50,windowDurationMins:300,resetsAt:timeSec}},other:{secondary:{usedPercent:80,resetsAt:timeSec}}},rateLimits:{limitId:"codex",secondary:{usedPercent:10,resetsAt:timeSec}}};
 const result=subscriptionWindows(codex,receipt("approved-codex-app-server",codex,p),clock);
 assert.deepEqual(result.primary.current,{usedPercent:50,durationMins:300,resetAtMs:timeSec*1000});
 assert.equal(result.primary.state,"known");assert.equal(result.secondary.state,"unknown");
 assert.equal(subscriptionWindows(codex,receipt("cookie-scrape",codex,p),clock).primary.state,"unknown");
 const unkeyed=subscriptionWindows(codex,receipt("approved-codex-app-server",codex,{rateLimits:{primary:{usedPercent:55,resetsAt:timeSec}}}),clock);
 assert.equal(unkeyed.primary.state,"unknown");
});
test("Claude Code statusline independently projects known, stale and absent windows without spend leakage",()=>{
 const p={rate_limits:{five_hour:{used_percentage:0,resets_at:timeSec},seven_day:{used_percentage:42.5,resets_at:timeSec-61},spend_limit:{used_usd:12}},session_id:"PRIVATE_SESSION"};
 const result=subscriptionWindows(claude,receipt("approved-claude-code-statusline",claude,p),clock);
 assert.deepEqual(result.five_hour.current,{usedPercent:0,durationMins:null,resetAtMs:timeSec*1000});
 assert.equal(result.seven_day.state,"stale");assert.equal(result.seven_day.current,null);
 assert.equal(subscriptionWindows(claude,receipt("approved-claude-code-statusline",claude,{}),clock).five_hour.state,"unknown");
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_SESSION|spend_limit/);
});
test("manual snapshot is manual, partial on absent reset, and rejected for wrong account",()=>{
 const p={windows:{primary:{usedPercent:100,resetAtMs:null}}};
 const manual=subscriptionWindows(codex,receipt("explicit-manual-snapshot",codex,p),clock).primary;
 assert.equal(manual.source,"manual");assert.equal(manual.state,"partial");assert.equal(manual.current.resetAtMs,null);
 assert.equal(subscriptionWindows(codex,receipt("explicit-manual-snapshot",{...codex,accountKey:"other"},p),clock).primary.state,"unknown");
});
test("app usage reports only exact session actual counts, does not derive absent total, and deduplicates",()=>{
 const scope={providerKey:"ollama",accountKey:"local",modelKey:"fixture",sessionKey:"fixture-thread"};
 const row=(id,inputTokens,outputTokens,totalTokens,scopeOverride=scope)=>({kind:"app-observed-provider-response",scope:scopeOverride,observationKey:id,inputTokens,outputTokens,totalTokens,observedAtMs:now});
 const result=appSessionUsage(scope,[row("a",0,3,3),row("a",0,3,3),row("b",4,5,undefined),row("c",99,99,198,{...scope,sessionKey:"other"})],clock);
 assert.deepEqual(result.current,{observedResponses:2,inputTokens:4,outputTokens:8,totalTokens:null});
 assert.equal(result.state,"partial");
 const conflict=appSessionUsage(scope,[row("a",0,3,3),row("a",0,4,4),row("b",4,5,9)],clock);
 assert.deepEqual(conflict.current,{observedResponses:1,inputTokens:null,outputTokens:null,totalTokens:null});
 assert.equal(appSessionUsage(scope,[],clock).state,"unknown");
});
