import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canonicalNotifyNo,
  classifyMedicalTender,
  MEDICAL_SCOPE_VERSION,
  medicalCategory,
  normalizeMedicalText,
} from "./medical-scope.mjs";
import { extractOnlineReofferTechnicalRequirements } from "./technical-requirements.mjs";
import { buildOfficialSourceUrl } from "./official-source.mjs";
import { preserveTenderBidderCount, normalizeTenderDisclosedNames, uniqueDisclosedNames } from "./official-detail-preservation.mjs";
import { createRescueRuntime } from "./rescue-runtime.mjs";
import { shouldReplaceRescueCollectionMetadata } from "./scan-baseline.mjs";
import { muasamcongDateRange } from "./source-time.mjs";

const SEARCH_URL = "https://muasamcong.mof.gov.vn/o/egp-portal-home/services/smart/search";
const RESCUE_DAYS = Math.max(7, Number(process.env.RESCUE_DAYS) || 21);
// API tìm kiếm công khai chỉ ổn định với 10 bản ghi/trang. Giá trị 50/100 gây HTTP 400.
const PAGE_SIZE = Math.max(1, Math.min(10, Number(process.env.PAGE_SIZE) || 10));
const rescueRuntime = createRescueRuntime(process.env);
const MAX_ATTEMPTS = rescueRuntime.maxAttempts;
const PAGE_CONCURRENCY = 2;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const regionsPath = resolve(root, "data/regions.json");
const slug = String(process.argv[2] || process.env.REGION_SLUG || "").trim();
if (!slug) throw new Error("Thiếu REGION_SLUG hoặc đối số tên tỉnh/thành");
const summaryFileName = String(process.env.RESCUE_SUMMARY_FILE || "medical-rescue-summary.json").trim();
if (!/^[a-z0-9][a-z0-9.-]*\.json$/i.test(summaryFileName)) {
  throw new Error(`Tên tệp báo cáo quét bù không hợp lệ: ${summaryFileName}`);
}

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return fallback;
  }
}

function compact(value, maxLength = 1500) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

function unique(values) {
  return uniqueDisclosedNames(values || []);
}

function isManualTender(item) {
  return Boolean(
    item?.manualTenderOverride
    || String(item?.id || "").startsWith("manual-")
    || String(item?.sourceStage || "").startsWith("manual"),
  );
}

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

async function mapLimited(values, concurrency, mapper) {
  const output = new Array(values.length);
  let cursor = 0;
  async function worker() {
    while (cursor < values.length) {
      const index = cursor;
      cursor += 1;
      output[index] = await mapper(values[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, values.length) }, worker));
  return output;
}

async function postJson(body, timeoutMs = rescueRuntime.nextRequestTimeoutMs(), url = SEARCH_URL) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const effectiveTimeoutMs = Math.min(
        timeoutMs,
        rescueRuntime.nextRequestTimeoutMs(`gọi nguồn công khai lần ${attempt}/${MAX_ATTEMPTS}`),
      );
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Language": "vi-VN,vi;q=0.9",
          "Content-Type": "application/json",
          Origin: "https://muasamcong.mof.gov.vn",
          Referer: "https://muasamcong.mof.gov.vn/",
          "User-Agent": `thau-y-te-medical-rescue-${slug}/4.0`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(effectiveTimeoutMs),
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${compact(text, 300)}`);
      }
      if (!text.trim().startsWith("{") && !text.trim().startsWith("[")) {
        throw new Error(`Nguồn không trả JSON: ${compact(text, 200)}`);
      }
      return JSON.parse(text);
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        const waitMs = attempt * 2_000;
        rescueRuntime.assertCanWait(waitMs, `chờ thử lại nguồn công khai lần ${attempt + 1}`);
        await delay(waitMs);
      }
    }
  }
  throw lastError;
}

function extractSearchPage(payload) {
  const pages = [];
  const visited = new Set();

  const visit = (value) => {
    if (!value || typeof value !== "object" || visited.has(value)) return;
    visited.add(value);

    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }

    if (Array.isArray(value.content)) {
      pages.push({
        content: value.content,
        totalPages: Number(value.totalPages) || 1,
        totalElements: Number(value.totalElements) || value.content.length,
      });
    }

    if (value.page) visit(value.page);
    for (const key of ["data", "result", "results", "responses", "body"]) {
      if (value[key] !== undefined) visit(value[key]);
    }
  };

  visit(payload);
  return {
    content: pages.flatMap((page) => page.content),
    totalPages: Math.max(1, ...pages.map((page) => page.totalPages)),
    totalElements: Math.max(0, ...pages.map((page) => page.totalElements)),
  };
}

function provincePayload(pageNumber, from, to, provinceCodes) {
  return [{
    pageSize: PAGE_SIZE,
    pageNumber,
    sortBy: "publicDate",
    sortType: "DESC",
    query: [{
      index: "es-contractor-selection",
      keyWord: "",
      matchType: "exact",
      matchFields: ["notifyNo", "bidName", "investorName"],
      filters: [
        { fieldName: "type", searchType: "in", fieldValues: ["es-notify-contractor"] },
        { fieldName: "locations.provCode", searchType: "in", fieldValues: provinceCodes },
        { fieldName: "publicDate", searchType: "range", from, to },
      ],
    }],
  }];
}

function locationPayload(pageNumber, from, to, locationTerm) {
  return [{
    pageSize: PAGE_SIZE,
    pageNumber,
    sortBy: "publicDate",
    sortType: "DESC",
    query: [{
      index: "es-contractor-selection",
      keyWord: locationTerm,
      matchType: "exact",
      matchFields: ["investorName", "procuringEntityName", "bidName"],
      filters: [
        { fieldName: "type", searchType: "in", fieldValues: ["es-notify-contractor"] },
        { fieldName: "publicDate", searchType: "range", from, to },
      ],
    }],
  }];
}

async function fetchAllPages(payloadFactory, label) {
  const firstPayload = await postJson(payloadFactory(0));
  const first = extractSearchPage(firstPayload);
  const pages = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => index + 1);
  const remainingPayloads = await mapLimited(pages, PAGE_CONCURRENCY, (pageNumber) =>
    postJson(payloadFactory(pageNumber)));
  const remaining = remainingPayloads.map(extractSearchPage);
  const items = [first, ...remaining].flatMap((page) => page.content);
  process.stdout.write(`${label}: ${items.length} bản ghi/${first.totalPages} trang\n`);
  return items;
}

async function runStrategy(name, task, strategyResults) {
  try {
    const items = await task();
    strategyResults.push({ name, success: true, count: items.length, error: "" });
    return items;
  } catch (error) {
    strategyResults.push({ name, success: false, count: 0, error: compact(error.message, 500) });
    process.stderr.write(`${name} thất bại: ${error.message}\n`);
    return [];
  }
}

function statusOf(item) {
  const sourceStatus = String(item.statusForNotify || item.status || "").toUpperCase();
  const bidStatus = String(item.status || "").toUpperCase();
  if (sourceStatus.includes("HUY") || ["CANCELLED", "DHT", "DHTBMT"].includes(sourceStatus) || bidStatus === "CANCEL_BID") return "cancelled";
  if (item.inputResultId || item.contractorName?.length || sourceStatus === "CNTTT") return "awarded";
  if (sourceStatus === "DXT" || String(item.status || "").toUpperCase() === "OPEN_BID") return "evaluating";
  const closeTime = new Date(item.bidCloseDate || item.closeDate || 0).getTime();
  const remaining = closeTime - Date.now();
  if (remaining > 0 && remaining <= 3 * 86_400_000) return "urgent";
  if (remaining > 0) return "open";
  if (item.numBidderJoin != null && Number(item.numBidderJoin) === 0) return "no_bidder";
  return "closed";
}

function normalizeItem(item, region) {
  const notifyNo = canonicalNotifyNo(item.notifyNo || item.notifyId || item.id);
  const name = compact(item.bidName?.join?.(" ") || item.bidName || item.name || "Gói thầu chưa có tên");
  const locations = (item.locations || [])
    .map((location) => location.districtName || location.provName)
    .filter(Boolean);
  const winnerNames = unique(item.contractorName || []);
  const winningPrice = (item.bidWinningPrice || []).reduce((sum, value) => sum + (Number(value) || 0), 0);
  return {
    id: compact(item.notifyId || item.id || notifyNo, 180),
    notifyId: compact(item.notifyId || item.id, 180),
    bidId: compact(item.bidId, 180),
    bidOpenId: compact(item.bidOpenId, 180),
    inputResultId: compact(item.inputResultId, 180),
    bidForm: compact(item.bidForm, 80),
    processApply: compact(item.processApply || "LDT", 80),
    stepCode: compact(item.stepCode, 120),
    notifyNo,
    ...(item.goodsNames?.length ? {goodsNames: item.goodsNames} : {}),
    name,
    regionSlug: region.slug,
    region: region.name,
    provinceCodes: region.provinceCodes,
    investor: compact(item.investorName || item.procuringEntityName, 600),
    location: compact(locations.join(", ") || region.name, 300),
    closeDate: compact(item.bidCloseDate || item.closeDate, 80),
    publicDate: compact(item.publicDate, 80),
    price: (item.bidPrice || []).reduce((sum, value) => sum + (Number(value) || 0), 0),
    category: medicalCategory(name),
    status: statusOf(item),
    sourceStatus: compact(item.status || "", 80),
    statusForNotify: compact(item.statusForNotify, 80),
    bidderCount: item.numBidderJoin == null ? null : Number(item.numBidderJoin),
    sourceBidderCount: item.numBidderJoin == null ? null : Number(item.numBidderJoin),
    sourceUrl: buildOfficialSourceUrl(item),
    winnerNames,
    winningPrice,
    decisionDate: compact(item.decisionDate || item.publicDateKqlcnt, 80),
    resultPublishedDate: compact(item.publicDateKqlcnt, 80),
    hasResult: Boolean(item.inputResultId || winnerNames.length || winningPrice),
    participantNames: [],
    loserNames: [],
    loserDetails: [],
    winningModels: [],
    losingModels: [],
    losingModelDisclosure: "",
    sourceStage: "official-public-search",
  };
}

function mergeTender(previous, current) {
  if (!previous) return current;
  const merged = {
    ...previous,
    ...current,
    loserDetails: previous.loserDetails || current.loserDetails,
    losingModelDisclosure: previous.losingModelDisclosure || current.losingModelDisclosure,
    notifyNo: canonicalNotifyNo(current.notifyNo || previous.notifyNo),
    winnerNames: unique([...(previous.winnerNames || []), ...(current.winnerNames || [])]),
    participantNames: unique([...(previous.participantNames || []), ...(current.participantNames || [])]),
    loserNames: unique([...(previous.loserNames || []), ...(current.loserNames || [])]),
    winningModels: unique([...(previous.winningModels || []), ...(current.winningModels || [])]),
    losingModels: unique([...(previous.losingModels || []), ...(current.losingModels || [])]),
    winningPrice: Number(current.winningPrice) || Number(previous.winningPrice) || 0,
    price: Number(current.price) || Number(previous.price) || 0,
  };
  merged.bidderCount = preserveTenderBidderCount(previous, current, merged);
  delete merged.manualTenderOverride;
  delete merged.manualTenderVerifiedAt;
  delete merged.sourceNotifyNo;
  return merged;
}

const config = await readJson(regionsPath, { regions: [] });
const region = (config.regions || []).find((item) => item.slug === slug);
if (!region) throw new Error(`Không có cấu hình khu vực: ${slug}`);

const regionDir = resolve(root, "data/regions", slug);
const outputPath = resolve(regionDir, "tenders.json");
let previous = await readJson(outputPath, { tenders: [] });
if ((!previous.tenders || !previous.tenders.length) && slug === "gia-lai") {
  previous = await readJson(resolve(root, "data/tenders.json"), { tenders: [] });
}

const now = new Date();
const { from, to } = muasamcongDateRange(now, RESCUE_DAYS * 86_400_000);
const strategyResults = [];
const sourceGroups = [];

const provinceCodes = unique(region.provinceCodes || []);
if (provinceCodes.length) {
  rescueRuntime.assertRemaining("bắt đầu quét theo mã tỉnh");
  sourceGroups.push(await runStrategy(
    `Mã tỉnh ${provinceCodes.join(",")}`,
    () => fetchAllPages(
      (pageNumber) => provincePayload(pageNumber, from, to, provinceCodes),
      `Quét mã tỉnh ${slug}`,
    ),
    strategyResults,
  ));

  // Nếu nguồn không chấp nhận nhiều mã trong một điều kiện, quét riêng từng mã.
  if (!sourceGroups.at(-1)?.length && provinceCodes.length > 1) {
    for (const code of provinceCodes) {
      rescueRuntime.assertRemaining(`bắt đầu quét riêng mã tỉnh ${code}`);
      sourceGroups.push(await runStrategy(
        `Mã tỉnh riêng ${code}`,
        () => fetchAllPages(
          (pageNumber) => provincePayload(pageNumber, from, to, [code]),
          `Quét mã ${code}`,
        ),
        strategyResults,
      ));
    }
  }
}

const locationTerms = unique([
  region.name,
  region.shortName,
  ...(region.locationTerms || []),
]);
for (const term of locationTerms) {
  rescueRuntime.assertRemaining(`bắt đầu quét địa danh ${term}`);
  sourceGroups.push(await runStrategy(
    `Địa danh ${term}`,
    () => fetchAllPages(
      (pageNumber) => locationPayload(pageNumber, from, to, term),
      `Quét địa danh ${term}`,
    ),
    strategyResults,
  ));
}

const successfulStrategyCount = strategyResults.filter((item) => item.success).length;
if (!successfulStrategyCount) {
  throw new Error(`Mọi đường lấy dữ liệu ${region.name} đều thất bại; không thay đổi dữ liệu đang lưu`);
}

const sourceUnique = new Map();
for (const item of sourceGroups.flat()) {
  const key = canonicalNotifyNo(item.notifyNo || item.notifyId || item.id);
  if (key) sourceUnique.set(key, item);
}
if (!sourceUnique.size) {
  throw new Error(`Nguồn trả 0 ứng viên cho ${region.name}; giữ nguyên dữ liệu gần nhất`);
}

// One bounded, paginated migration for both historical province codes. Only
// verified positive rows may supplement the normal scan; a historical search
// never removes stored rows or replaces the 30-day audit.
const historyVersion = "clinical-goods-3";
const runClinicalHistory = slug === "gia-lai" && summaryFileName === "rapid-medical-rescue-summary.json"
  && previous.collection?.clinicalGoodsHistoryVersion !== historyVersion;
if (runClinicalHistory) {
  const dates = muasamcongDateRange(now, 1095 * 86400000);
  for (const term of ["đồ vải", "khăn mổ", "khăn trải bàn mổ", "gói đồ hấp", "thiết bị đào tạo",
    "mô hình giải phẫu", "mô phỏng đỡ đẻ", "mô phỏng nghe tim phổi", "surgical drape", "patient simulator",
    "Trường Cao đẳng Y tế Gia Lai", "Trường Cao đẳng Y tế Bình Định",
    "quần áo bệnh nhân", "patient gowns", "patient linen", "trang phục y tế", "áo mổ", "áo phẫu thuật", "surgical gown", "surgical gowns"]) {
    const rows = await fetchAllPages(page => {
      const payload = provincePayload(page, dates.from, dates.to, provinceCodes);
      Object.assign(payload[0].query[0], {keyWord: term, matchFields: ["bidName", "investorName"]});
      return payload;
    }, `Đối chiếu lịch sử lâm sàng: ${term}`);
    for (const row of rows) {
      const key = canonicalNotifyNo(row.notifyNo);
      if (key && !sourceUnique.has(key)) {
        await enrichClinicalUniform(row);
        if (classifyMedicalTender(row).accepted) sourceUnique.set(key, row);
      }
    }
  }
}

const accepted = new Map();
// Some historical results have no province code. Search each specific gas
// system nationwide, then require official geography or a named local buyer.
const gasHistoryVersion = "central-clinical-gas-1";
const runGasHistory = slug === "gia-lai" && summaryFileName === "rapid-medical-rescue-summary.json"
  && previous.collection?.gasHistoryVersion !== gasHistoryVersion;
if (runGasHistory) {
  const dates = muasamcongDateRange(now, 1095 * 86400000);
  for (const term of ["khí nén trung tâm", "khí CO2 trung tâm", "khí oxy trung tâm",
    "central medical air", "central medical gas", "medical gas pipeline"]) {
    const rows = await fetchAllPages(page => locationPayload(page, dates.from, dates.to, term), term);
    for (const row of rows) {
      const local = (row.locations || []).some(loc => provinceCodes.includes(String(loc.provCode)))
        || /\bGia Lai\b|Bình Định/iu.test(row.investorName || "");
      const key = canonicalNotifyNo(row.notifyNo);
      if (local && key && !sourceUnique.has(key) && classifyMedicalTender(row).accepted) sourceUnique.set(key, row);
    }
  }
}
const acceptedDiagnostics = [];
// One positive-only migration. Search both historical provinces and allow
// official buyer geography when the source omits its location code.
const scanIsolators = slug === "gia-lai" && summaryFileName === "rapid-medical-rescue-summary.json"
  && previous.collection?.pharmacyIsolatorHistoryVersion !== 1;
if (scanIsolators) {
  const dates = muasamcongDateRange(now, 1095 * 86400000);
  for (const term of ["pha chế thuốc", "pharmacy compounding isolator", "compounding aseptic isolator", "compounding aseptic containment isolator"]) {
    const rows = await fetchAllPages(page => locationPayload(page, dates.from, dates.to, term), term);
    for (const row of rows) {
      const key = canonicalNotifyNo(row.notifyNo);
      const local = (row.locations || []).some(loc => provinceCodes.includes(String(loc.provCode)))
        || /Gia Lai|Bình Định/iu.test(row.investorName || "");
      if (local && key && !sourceUnique.has(key) && classifyMedicalTender(row).accepted) sourceUnique.set(key, row);
    }
  }
}
const rejectedDiagnostics = [];
const rejectedReasons = new Map();
// Never infer clinical use from ordinary uniforms. Inspect only the public
// online reoffer goods table; propagate fetch failures rather than dropping rows.
async function enrichClinicalUniform(row) {
  if (row.bidForm !== "CGTTRG" || !row.id || classifyMedicalTender(row).accepted
    || !/trang phuc|do vai|uniform|linen/.test(normalizeMedicalText(row.bidName || row.name))) return;
  const payload = await postJson({id:row.notifyId || row.id, processApply:row.processApply || "LDT"}, undefined,
    "https://muasamcong.mof.gov.vn/o/egp-portal-contractor-selection-v2/services/lcnt_tbmcgtt_hsmt");
  const evidence = extractOnlineReofferTechnicalRequirements(payload).items.map(x => x.name)
    .filter(name => classifyMedicalTender({...row,goodsNames:[name]}).accepted);
  if (evidence.length) row.goodsNames = [...new Set(evidence)];
}
for (const [key, item] of sourceUnique) {
  await enrichClinicalUniform(item);
  const result = classifyMedicalTender(item);
  const diagnostic = {
    notifyNo: key,
    name: compact(item.bidName?.join?.(" ") || item.bidName || item.name, 500),
    investor: compact(item.investorName || item.procuringEntityName, 300),
    accepted: result.accepted,
    score: result.score,
    reason: result.reason,
    matched: result.matched,
  };
  if (result.accepted) {
    accepted.set(key, normalizeItem(item, region));
    if (acceptedDiagnostics.length < 40) acceptedDiagnostics.push(diagnostic);
  } else {
    rejectedReasons.set(result.reason, (rejectedReasons.get(result.reason) || 0) + 1);
    if (rejectedDiagnostics.length < 40) rejectedDiagnostics.push(diagnostic);
  }
}

const bidderPayload = await readJson(resolve(regionDir, "bidders.json"), { bidders: [] });
const biddersByNotice = new Map();
for (const bidder of bidderPayload.bidders || []) {
  const rows = biddersByNotice.get(bidder.notifyNo) || [];
  rows.push(bidder);
  biddersByNotice.set(bidder.notifyNo, rows);
}
const previousRows = (previous.tenders || []).map(tender =>
  normalizeTenderDisclosedNames(tender, biddersByNotice.get(tender.notifyNo) || []));
const officialPreviousRows = previousRows.filter((item) => !isManualTender(item));
const removedManualCount = previousRows.length - officialPreviousRows.length;
const previousKeys = new Set(officialPreviousRows
  .map((item) => canonicalNotifyNo(item.notifyNo || item.id))
  .filter(Boolean));
const rejectedSourceKeys = new Set(
  [...sourceUnique.keys()].filter((key) => !accepted.has(key)),
);
const revalidatedPreviousRows = officialPreviousRows.filter((item) => {
  const key = canonicalNotifyNo(item.notifyNo || item.id);
  return key && !rejectedSourceKeys.has(key);
});
const removedRejectedStoredCount = officialPreviousRows.length - revalidatedPreviousRows.length;
const merged = new Map();
for (const item of revalidatedPreviousRows) {
  const key = canonicalNotifyNo(item.notifyNo || item.id);
  if (key) merged.set(key, { ...item, notifyNo: key });
}
const beforeCount = previousKeys.size;
const newCount = [...accepted.keys()].filter((key) => !previousKeys.has(key)).length;
for (const [key, item] of accepted) merged.set(key, mergeTender(merged.get(key), item));
// Chuẩn hóa cả phần lịch sử còn lưu, không chỉ các gói trong cửa sổ quét nhanh.
const tenders = [...merged.values()].map(tender =>
  normalizeTenderDisclosedNames(tender, biddersByNotice.get(tender.notifyNo) || [])).sort(
  (left, right) => new Date(right.publicDate || 0) - new Date(left.publicDate || 0),
);
const fetchedAt = new Date().toISOString();

const collection = { ...(previous.collection || {}) };
if (scanIsolators) collection.pharmacyIsolatorHistoryVersion = 1;
if (runGasHistory) collection.gasHistoryVersion = gasHistoryVersion;
if (runClinicalHistory) collection.clinicalGoodsHistoryVersion = historyVersion;
delete collection.manualTenderOverrideCount;
delete collection.lastManualTenderOverrideAt;
if (shouldReplaceRescueCollectionMetadata(collection, RESCUE_DAYS)) {
  Object.assign(collection, {
    filterStrategy: MEDICAL_SCOPE_VERSION,
    rescueStrategy: `province-codes-plus-all-location-terms-${MEDICAL_SCOPE_VERSION}`,
    lastMedicalRescueAt: fetchedAt,
    lastMedicalRescueDays: RESCUE_DAYS,
    lastMedicalRescueCandidateCount: sourceUnique.size,
    lastMedicalRescueMedicalCount: accepted.size,
    lastMedicalRescueNewCount: newCount,
    lastRemovedManualTenderCount: removedManualCount,
    lastRemovedRejectedStoredCount: removedRejectedStoredCount,
  });
}

const payload = {
  ...previous,
  tenders,
  fetchedAt,
  collection,
};

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`);
await writeFile(resolve(regionDir, summaryFileName), `${JSON.stringify({
  schemaVersion: 5,
  regionSlug: slug,
  region: region.name,
  rescuedAt: fetchedAt,
  rescueDays: RESCUE_DAYS,
  pageSize: PAGE_SIZE,
  maxAttempts: rescueRuntime.maxAttempts,
  requestTimeoutMs: rescueRuntime.requestTimeoutMs,
  maxRuntimeMs: rescueRuntime.maxRuntimeMs,
  strategyResults,
  successfulStrategyCount,
  candidateCount: sourceUnique.size,
  acceptedCount: accepted.size,
  rejectedCount: sourceUnique.size - accepted.size,
  rejectedReasons: Object.fromEntries([...rejectedReasons].sort((a, b) => b[1] - a[1])),
  acceptedDiagnostics,
  rejectedDiagnostics,
  removedManualCount,
  removedRejectedStoredCount,
  beforeCount,
  afterCount: tenders.length,
  newCount,
  filterStrategy: MEDICAL_SCOPE_VERSION,
}, null, 2)}\n`);

process.stdout.write(
  `Quét bù thật ${region.name}: ${sourceUnique.size} ứng viên, nhận ${accepted.size}, `
  + `bỏ ${removedManualCount} bản ghi thủ công và ${removedRejectedStoredCount} bản ghi sai phạm vi, `
  + `tổng ${tenders.length}.\n`,
);
