import assert from "node:assert/strict";
import {test} from "node:test";
import {canonicalMarketplaceProvider, filterMarketplaceModels, isMarketplaceModelInstallRouteAvailable, marketplaceModelFilterOptions} from "../apps/desktop/src/features/catalog/marketplaceModelFilters.ts";
const row = {repository:"example/model", source:"Hugging Face", downloads:0, sizeBytes:null, tags:[], installRoute:"ollama-pull", installable:true};
const filters={provider:"All providers",size:"Any size",task:"All tasks",library:"All libraries",app:"All install paths",context:"Any context",uncensored:false};
test("old optional-runtime search filters cannot revive the retired provider",()=>{
  assert.equal(canonicalMarketplaceProvider(" AirLLM "),"All providers");
  assert.deepEqual(marketplaceModelFilterOptions().apps,["All install paths","Ollama","LM Studio"]);
});
test("stale legacy catalog records cannot be offered or installed",()=>{
  for(const update of [{requiresAirLlm:true},{source:"AIRLLM"},{installRoute:"airllm-local"}]){
    const stale={...row,...update};
    assert.deepEqual(filterMarketplaceModels([stale,row], filters),[row]);
    assert.equal(isMarketplaceModelInstallRouteAvailable(stale,"Ollama"),false);
  }
  assert.equal(isMarketplaceModelInstallRouteAvailable(row,"Ollama"),true);
  const lm={...row,installRoute:"lm-studio"};
  assert.equal(isMarketplaceModelInstallRouteAvailable(lm,"LM Studio"),true);
  assert.equal(isMarketplaceModelInstallRouteAvailable(lm,"Ollama"),false);
});
