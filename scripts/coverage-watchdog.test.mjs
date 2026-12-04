import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const yaml = readFileSync(new URL("../.github/workflows/rapid-gia-lai-watchdog.yml", import.meta.url), "utf8");
test("rapid watchdog reserves the next 15-minute tick and scan time", async () => {
  const body = yaml.split("script: |")[1].split("- name:")[0];
  const run = new Function("github", "context", "core", "return (async()=>{" + body + "})()");
  for (const [age, active, expected] of [[10,false,0], [12,false,1], [23.8,false,1], [31,true,0]]) {
    let calls = 0;
    const stamp = new Date(Date.now() - age * 60000).toISOString();
    await run({rest:{actions:{
      listWorkflowRuns: async () => ({data:{workflow_runs:[{id:1,status:active?"queued":"completed",conclusion:active?null:"success",updated_at:stamp}]}}),
      listJobsForWorkflowRun: async () => ({data:{jobs:[{steps:[{name:"Quét toàn bộ gói 7 ngày gần nhất bằng nguồn thật",conclusion:"success",completed_at:stamp}]}]}}),
      createWorkflowDispatch: async ({workflow_id, ref}) => { assert.equal(workflow_id,"rapid-gia-lai-update.yml"); assert.equal(ref,"main"); calls++; }
    }}}, {repo:{owner:"owner",repo:"repo"}}, {info(){},notice(){}});
    assert.equal(calls,expected);
  }
});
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

test("detail watchdog follows published backfill marker, not skipped jobs or rapid refresh", async () => {
  const body = yaml.split("- name: Gọi bổ sung chi tiết Gia Lai")[1].split("- name:")[0].split("script: |")[1];
  const run = new Function("github", "context", "core", "Buffer", "return (async()=>{" + body + "})()");
  for (const [hours, runs, expected] of [
    [2, [], 0], [3, [], 1], [3, [{status:"queued"}], 0],
    [3, [{status:"completed", conclusion:"skipped", updated_at:new Date()}], 1],
    [3, [{status:"completed", conclusion:"failure", updated_at:new Date()}], 0],
  ]) {
    const calls = [];
    await run({ rest: { repos: {getContent: async ({path}) => {
      assert.equal(path, "data/regions/gia-lai/last-detail-backfill-at.txt");
      return {data:{content:Buffer.from(new Date(Date.now()-hours*3600000).toISOString()).toString("base64")}};
    }}, actions: {listWorkflowRuns: async () => ({data:{workflow_runs:runs}}),
      createWorkflowDispatch: async x => calls.push([x.workflow_id,x.ref])} } },
    {repo:{owner:"owner",repo:"repo"}}, {notice(){}}, Buffer);
    assert.deepEqual(calls, expected ? [["regional-detail-backfill.yml", "main"]] : []);
  }
});
