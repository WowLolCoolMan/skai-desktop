import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const moduleUrl = new URL("../apps/desktop/src/features/chat/scheduleLocalInput.ts", import.meta.url).href;
const scenarios = [
  { zone: "America/New_York", stamp: "2027-06-15T19:20", springGap: "2028-03-12T02:30" },
  { zone: "Asia/Kolkata", stamp: "2027-06-16T04:50" },
  { zone: "UTC", stamp: "2027-06-15T23:20" },
];

for (const scenario of scenarios) {
  test(`thread schedule local time: ${scenario.zone}`, () => {
    const result = spawnSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import {scheduleLocalInput,parseFutureScheduleLocalInput} from ${JSON.stringify(moduleUrl)};
      const now=Date.parse("2027-06-15T22:20:00Z");
      const nextHour=new Date(now+3_600_000);
      const input=scheduleLocalInput(nextHour);
      assert.equal(input,${JSON.stringify(scenario.stamp)});
      assert.equal(parseFutureScheduleLocalInput(input,now)?.toISOString(),nextHour.toISOString());
      assert.equal(parseFutureScheduleLocalInput(input,nextHour.getTime()),null);
      for(const bad of ["2028-02-30T09:15","2027-06-15T23:20Z","","2027-06-14T09:30","2028-03-08T24:01"]) {
        assert.equal(parseFutureScheduleLocalInput(bad,now),null,bad);
      }
      const springGap = ${JSON.stringify(scenario.springGap ?? "")};
      if(springGap) assert.equal(parseFutureScheduleLocalInput(springGap,now),null);
    `], { encoding: "utf8", env: { ...process.env, TZ: scenario.zone } });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
  });
}
