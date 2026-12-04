import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const yaml = readFileSync(new URL("../.github/workflows/rapid-gia-lai-watchdog.yml", import.meta.url), "utf8");
const step = yaml.split("- name: Gọi đối chiếu 30 ngày")[1].split("- name:")[0].split("script: |")[1];
const execute = new Function("github", "context", "core", "Buffer", "return (async()=>{" + step + "})()");
async function check(hours, runs, days = 30) {
  const report = { rescuedAt: new Date(Date.now() - hours * 3600000), rescueDays: days, successfulStrategyCount: 45, candidateCount: 100 };
  const calls = [];
  await execute({ rest: {
    repos: { getContent: async () => ({ data: { content: Buffer.from(JSON.stringify(report)).toString("base64") } }) },
    actions: { listWorkflowRuns: async () => ({ data: { workflow_runs: runs } }),
      createWorkflowDispatch: async args => calls.push(args) }
  } }, { repo: { owner: "owner", repo: "repo" } }, { notice() {} }, Buffer);
  return calls.map(x => [x.workflow_id, x.ref]);
}
test("watchdog uses 30-day source evidence and avoids overlapping or repeated dispatch", async () => {
  const dispatch = [["regional-coverage-audit.yml", "main"]];
  assert.deepEqual(await check(4, []), []);
  assert.deepEqual(await check(5, []), dispatch);
  assert.deepEqual(await check(1, [], 7), dispatch);
  assert.deepEqual(await check(5, [{status:"queued"}]), []);
  assert.deepEqual(await check(5, [{status:"completed", event:"workflow_dispatch", updated_at:new Date()}]), []);
  assert.deepEqual(await check(5, [{status:"completed", event:"push", updated_at:new Date()}]), dispatch);
});
