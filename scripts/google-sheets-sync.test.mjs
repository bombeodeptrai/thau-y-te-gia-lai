import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
  new URL("../google-apps-script/RegionalSheets.gs", import.meta.url),
  "utf8",
);
const coreSource = await readFile(
  new URL("../google-apps-script/Code.gs", import.meta.url),
  "utf8",
);

test("DC2600016184: luồng Sheet Nhà thầu giữ số 0 đầu MST, không đổi kiểu giá", () => {
  const calls = [];
  const sheet = new Proxy({}, { get: (_, key) => (...args) => {
    calls.push([key, ...args]);
    if (key === "getFilter") return null;
    if (key === "getLastRow") return 0;
    return sheet;
  } });
  const ctx = {SpreadsheetApp:{getActive:()=>({getSheetByName:()=>sheet})}};
  vm.runInNewContext(coreSource, ctx);
  ctx.writeBidderSheet_([{notifyNo:"DC2600016184",taxCode:"0600206147",bidPrice:123}], "");
  const i = calls.findIndex(x => x[0] === "setNumberFormat" && x[1] === "@");
  assert.deepEqual(calls[i-1], ["getRange",2,5,1,1]);
  assert.ok(calls.slice(i+1).some(x => x[0] === "setValues" && x[1][0][4] === "0600206147" && x[1][0][7] === 123));
});

test("DC2600000882: giữ MST 0110122265 dưới dạng văn bản trước khi ghi Sheet", () => {
  const ctx = {};
  vm.runInNewContext(source, ctx);
  const calls = [];
  const sheet = new Proxy({}, { get: (_, key) => (...args) => {
    calls.push([key, ...args]);
    if (key === "getFilter") return null;
    return sheet;
  } });
  ctx.mtIsManagedSheet_ = () => true;
  ctx.mtMarkManagedSheet_ = ctx.mtEnsureSheetSize_ = () => {};
  ctx.mtManagedSheet_ = () => sheet;
  ctx.mtVerifyTaxBatch_ = (_range, expected) => assert.equal(expected[0], "0110122265");
  ctx.mtWriteBidderSheet_({}, {name:"Gia Lai"}, [{notifyNo:"DC2600000882", taxCode:"0110122265"}], "");
  const i = calls.findIndex(x => x[0] === "setNumberFormat" && x[1] === "@");
  assert.deepEqual(calls[i-1], ["getRange", 3, 5, 1, 1]);
  assert.ok(i > calls.findIndex(x => x[0] === "clear"));
  assert.ok(calls.slice(i+1).some(x => x[0] === "setValues" && x[1][0][4] === "0110122265"));
});

test("MST bị Sheets ép số: sửa từ chuỗi nguồn, không báo thành công nếu vẫn sai", () => {
  const ctx = { SpreadsheetApp: {newRichTextValue: () => ({setText: text => ({build: () => text})})} };
  vm.runInNewContext(source, ctx);
  const ids = ["0110122265", "", "0101234567-001"];
  let cells = [[110122265], [""], [ids[2]]];
  const range = {getValues: () => cells, setRichTextValues: values => {cells = values;}};
  ctx.mtVerifyTaxBatch_(range, ids);
  assert.deepEqual(Array.from(cells, row => row[0]), ids);
  range.setRichTextValues = () => assert.fail("không ghi lại khi MST đúng");
  ctx.mtVerifyTaxBatch_(range, ids);
  cells[0][0] = 110122265;
  range.setRichTextValues = () => {};
  assert.throws(() => ctx.mtVerifyTaxBatch_(range, ids), /MST không khớp/);
});

test("sửa cả lô MST bị ép số dù không mã nào bắt đầu bằng 0", () => {
  const ctx = { SpreadsheetApp: {newRichTextValue: () => ({setText: text => ({build: () => text})})} };
  vm.runInNewContext(source, ctx);
  let cells = [[4101432853]];
  ctx.mtVerifyTaxBatch_({getValues: () => cells, setRichTextValues: rows => { cells = rows; }}, ["4101432853"]);
  assert.equal(cells[0][0], "4101432853");
});

test("IB2600610823: không điền giá 0 hoặc ngày 1970 khi chưa có kết quả", () => {
  const ctx = {};
  vm.runInNewContext(source, ctx);
  let rows;
  ctx.mtWriteTable_ = (_sheet, _title, _headers, values) => { rows = values; };
  ctx.mtManagedSheet_ = () => ({ setColumnWidth() {}, setColumnWidths() {} });
  ctx.mtWriteTenderSheet_({}, {}, [
    { notifyNo: "IB2600610823", hasResult: false, winningPrice: 0, decisionDate: 0 },
    { hasResult: true, winningPrice: 125000, decisionDate: "2026-11-18T09:00:00+07:00" }
  ], "");
  assert.deepEqual(Array.from(rows[0].slice(15, 18)), ["", "", "Chưa"]);
  assert.equal(rows[1][15], 125000);
  assert.equal(rows[1][16].toISOString(), "2026-11-18T02:00:00.000Z");
});

test("bản xem Gói thầu không mất 10 gói khi tham chiếu bị dịch xuống A13", () => {
  let formula = '=FILTER(\'DBMT - Gia Lai\'!A13:T;\'DBMT - Gia Lai\'!A13:A<>"")';
  const context = {};
  vm.runInNewContext(source, context);
  const anchor = { getFormula: () => formula, setFormula: value => { formula = value; } };
  context.mtRepairGiaLaiLegacyView_({ getSheetByName: () => ({ getRange: () => anchor }) }, { slug: "gia-lai" });
  assert.equal(formula, '=FILTER(INDIRECT("\'DBMT - Gia Lai\'!A3:T");INDIRECT("\'DBMT - Gia Lai\'!A3:A")<>"")');
  assert.match(source, /mtRepairGiaLaiLegacyView_\(ss, region\);/);
});

test("sửa bản xem không ghi đè dữ liệu nhập tay hay công thức không liên quan", () => {
  const context = {};
  vm.runInNewContext(source, context);
  for (const formula of ["", "=SUM(A1:A2)", '=FILTER(Other!A3:T;Other!A3:A<>"")']) {
    const anchor = { getFormula: () => formula, setFormula: () => assert.fail("ghi đè ngoài phạm vi") };
    context.mtRepairGiaLaiLegacyView_({ getSheetByName: () => ({ getRange: () => anchor }) }, { slug: "gia-lai" });
  }
  context.mtRepairGiaLaiLegacyView_({ getSheetByName: () => assert.fail("sửa tỉnh khác") }, { slug: "hue" });
  context.mtRepairGiaLaiLegacyView_({ getSheetByName: () => null }, { slug: "gia-lai" });
});

for (const [name, code] of [["mtDate_", source], ["toDate_", coreSource]]) {
  test(`${name} đọc giờ nguồn Việt Nam độc lập múi giờ runtime`, () => {
    const context = {};
    vm.runInNewContext(code, context);
    for (const value of ["2026-10-15T16:21:12", "2026-10-15 16:21:12", "2026-10-15T16:21:12+07:00", "2026-10-15T09:21:12Z"]) {
      assert.equal(context[name](value).toISOString(), "2026-10-15T09:21:12.000Z");
    }
    for (const value of [null, undefined, "", "invalid"]) assert.equal(context[name](value), "");
  });
}

test("tổng hợp không báo Sheet khỏe chỉ vì dữ liệu nguồn đã khởi tạo", () => {
  let rows;
  const context = { PropertiesService: { getScriptProperties: () => ({ getProperty: () => "2026-07-29T07:24:00Z" }) } };
  vm.runInNewContext(source, context);
  context.mtManagedSheet_ = () => ({});
  context.mtWriteTable_ = (_sheet, _title, _headers, values) => { rows = values; };
  context.mtWriteSummary_({}, [{slug: "gia-lai", name: "Gia Lai"}], {regions: [{slug: "gia-lai", initialized: true}]}, "2026-10-16T00:00:00Z");
  assert.equal(rows[0][9], "Sheet chưa đồng bộ hoặc đã trễ");
});

test("không coi 1228 gói đã ghi là đồng bộ đủ khi nguồn tăng lên 1230", () => {
  const ctx = {};
  vm.runInNewContext(source, ctx);
  const coverage = { slug: "gia-lai", initialized: true, tenderCount: 1230 };
  for (const [count, pending] of [[null, true], ["1228", true], ["1230", false]]) {
    assert.equal(ctx.mtGiaLaiCountPending_({ getProperty: () => count }, coverage), pending);
  }
});

test("số gói không đổi nhưng thiếu thiết bị hoặc nhà thầu vẫn phải đồng bộ", () => {
  const ctx = {};
  vm.runInNewContext(source, ctx);
  const item = { slug: "gia-lai", initialized: true, tenderCount: 1235, bidderCount: 31396, equipmentCount: 23694 };
  const saved = { MT_GIA_LAI_WRITTEN_COUNT: "1235", MT_GIA_LAI_WRITTEN_BIDDERS: "31396" };
  const pending = () => ctx.mtGiaLaiCountPending_({getProperty: key => saved[key] ?? null}, item);
  assert.equal(pending(), true);
  saved.MT_GIA_LAI_WRITTEN_EQUIPMENT = "23681";
  assert.equal(pending(), true);
  saved.MT_GIA_LAI_WRITTEN_EQUIPMENT = "23694";
  assert.equal(pending(), false);
  saved.MT_GIA_LAI_WRITTEN_BIDDERS = "31395";
  assert.equal(pending(), true);
});

test("cài trigger riêng để Gia Lai tiếp tục tự đồng bộ sau lần khởi tạo", () => {
  assert.match(
    source,
    /newTrigger\("syncGiaLaiSheets"\)\.timeBased\(\)\.everyHours\(1\)\.create\(\)/,
  );
  assert.match(
    source,
    /newTrigger\("syncMienTrungSheets"\)\.timeBased\(\)\.everyMinutes\(15\)\.create\(\)/,
  );
});

test("cài đặt lại hoặc dừng đồng bộ xóa cả hai trigger cũ", () => {
  const cleanup = source.match(
    /function mtRemoveSyncTriggers_\(\) \{([\s\S]*?)\n\}/,
  );
  assert.ok(cleanup, "không tìm thấy hàm dọn trigger");
  assert.match(cleanup[1], /syncGiaLaiSheets/);
  assert.match(cleanup[1], /syncMienTrungSheets/);
});

test("trigger xoay vòng tự cứu Gia Lai khi trigger riêng bị thiếu", () => {
  const sync = source.match(
    /function syncMienTrungSheets\(\) \{([\s\S]*?)\n\}/,
  );
  assert.ok(sync, "không tìm thấy hàm đồng bộ xoay vòng");
  assert.match(sync[1], /mtRegionSyncIsStale_\(defaultLastSync, Date\.now\(\)\)/);
  assert.match(sync[1], /mtSyncRegion_\(ss, defaultRegion\)/);

  const context = {};
  vm.runInNewContext(
    `${source}\nglobalThis.__stale = mtRegionSyncIsStale_;`,
    context,
  );
  const now = Date.parse("2026-10-07T12:00:00.000Z");
  assert.equal(context.__stale("", now), true);
  assert.equal(
    context.__stale(new Date(now - 91 * 60 * 1000).toISOString(), now),
    true,
  );
  assert.equal(
    context.__stale(new Date(now - 89 * 60 * 1000).toISOString(), now),
    false,
  );
});

for (const handler of ["setupMienTrungSheets", "syncGiaLaiSheets", "syncMienTrungSheets"]) {
  test(`${handler} ghi mốc tổng hợp sau khi đồng bộ dữ liệu thành công`, () => {
    const events = [];
    const context = {
      SpreadsheetApp: { getActive: () => ({ toast() {} }) },
      ScriptApp: { newTrigger: () => ({ timeBased() { return this; }, everyHours() { return this; }, everyMinutes() { return this; }, create() {} }) },
      PropertiesService: { getScriptProperties: () => ({ getProperty: () => "2026-10-11T00:00:00Z", setProperty() {} }) },
    };
    vm.runInNewContext(source, context);
    context.mtWithLock_ = callback => callback();
    context.mtRemoveSyncTriggers_ = () => {};
    context.mtLoadMetadata_ = () => ({ regions: [{slug: "gia-lai"}, {slug: "hue"}], coverage: {} });
    context.mtSyncRegion_ = () => events.push("sync");
    context.mtWriteSummary_ = () => events.push("summary");
    context[handler]();
    assert.equal(events.at(-1), "summary");
    assert.ok(events.includes("sync"));
  });
}

test("mốc lần đồng bộ dùng thời điểm ghi Sheet, không dùng lại thời điểm nguồn", () => {
  const update = coreSource.match(
    /function updateLastSync_\(fetchedAt, total, newCount\) \{([\s\S]*?)\n\}/,
  );
  assert.ok(update, "không tìm thấy hàm cập nhật mốc đồng bộ");
  assert.match(update[1], /const syncedAt = new Date\(\)/);
  assert.match(update[1], /const sourceUpdatedAt = toDate_\(fetchedAt\)/);
  assert.doesNotMatch(update[1], /const syncedAt = toDate_\(fetchedAt\)/);
});
