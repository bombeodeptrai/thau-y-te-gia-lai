export const MEDICAL_SCOPE_VERSION = "unified-medical-scope-v29";

// The public search index omits the goods table. Keep only substantiated item
// names keyed by the official notice; never generate a tender from this table.
const publishedGoods = new Map([
  // Public reoffer HSMT b4848c20-dc4e-47d2-9367-1b7bbce6338f, item 8 (40 gowns).
  ["IB2600642218", ["Áo mổ Phẫu thuật viên số 5"]],
  // https://medtender.vn/tenders/IB2600631103/mua-sam-bo-sung-mot-so-hang-hoa-rot-thau-khong-co-nha-thau-tham-du-va-mot-so (lô 5)
  ["IB2600631103", ["Vật tư y tế"]],
  // https://dauthau.asia/en/notice/tender/purchase-medical-supplies-mattresses-and-bedding-at-the-an-nhon-hospital-center-1829029.html (items 13, 15)
  ["IB2600615954", ["Khăn trải bàn mổ", "Khăn gói đồ hấp"]],
  // https://dauthau.asia/thongbao/moithau/mua-sam-lap-dat-trang-thiet-bi-1828945.html (items 13, 17)
  ["IB2600616804", ["Hệ thống mô phỏng nghe tim phổi", "Hệ thống mô phỏng đỡ đẻ"]],
]);
const clinicalLinen = ["khăn trải bàn mổ", "khăn gói đồ hấp", "surgical drape", "sterilization wrap", "quần áo bệnh nhân", "patient gowns", "patient linen", "áo mổ", "áo phẫu thuật", "surgical gown", "surgical gowns"];
const clinicalModels = ["mô phỏng nghe tim phổi", "mô phỏng đỡ đẻ", "mô hình giải phẫu", "patient simulator", "birth simulator"];

export function normalizeMedicalText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9\s./+-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalNotifyNo(value) {
  return String(value ?? "").trim().replace(/-\d{2}$/, "");
}

const HARD_EXCLUDED_TITLE_TERMS = [
  "xay lap", "xay dung", "cai tao", "sua chua", "tu van", "tham dinh",
  "tham tra bao cao kinh te",
  "lap e hsmt", "danh gia e hsdt", "giam sat thi cong", "quan ly du an",
  "bao tri", "bao duong", "kiem dinh", "hieu chuan thiet bi dien",
  "suat an", "thuc pham", "bao ve", "ve sinh cong nghiep", "van phong pham",
  "xang dau", "cay xanh", "rac thai", "chat thai", "in an", "trang phuc",
  "bao ho lao dong", "bao hiem", "may tinh", "may in", "tin hoc",
  "cong nghe thong tin", "may chu", "thiet bi tuong lua", "bao mat du lieu",
  "thang may", "may phat dien", "dieu hoa khong khi", "vat tu dien luc",
  "thiet bi dien", "duong day", "tram bien ap", "cap dien", "tu dien",
  "phan bon", "bao ve thuc vat", "thu y", "thuoc la", "thuoc generic", "duoc pham",
  "hoa chat xu ly nuoc", "hoa chat xu ly nuoc thai", "hoa chat giat la",
  "hoa chat tay rua", "hoa chat ve sinh", "hoa chat ho boi",
  "hoa chat phong chay", "hoa chat cong nghiep", "may giat", "may say",
];

const ANESTHESIA_DEVICE_TERMS = [
  "may gay me", "he thong gay me", "anesthesia machine", "anaesthesia machine",
  "anesthesia workstation", "anaesthesia workstation",
];

const EXPLICIT_MEDICAL_TITLE_TERMS = [
  "thiết bị xét nghiệm huyết học", "thiết bị xét nghiệm nước tiểu",
  "hematology analyzer", "haematology analyser", "urinalysis analyzer",
  ...ANESTHESIA_DEVICE_TERMS,
  "thiet bi y te", "trang thiet bi y te", "vat tu y te", "vat tu tieu hao y te",
  "vat tu phau thuat", "vat tu xet nghiem", "hoa chat xet nghiem", "hoa chat y te",
  "hoa chat khu khuan", "sinh pham y te", "sinh pham xet nghiem",
  "sinh pham chan doan", "chan doan in vitro", "dung cu y te", "y cu",
  "khi y te", "khi dung trong y te", "oxy y te", "may xet nghiem", "may sieu am", "may tho",
  "may dien tim", "may theo doi benh nhan", "may loc mau", "may chay than",
  "giuong benh", "giuong y te", "giuong hoi suc", "giuong cap cuu",
  "may chup", "x quang", "noi soi", "phau thuat", "catheter", "stent",
  "implant", "bom tiem", "kim tiem", "gang tay y te", "bong y te",
  "gac y te", "khau trang y te", "kit test", "test nhanh", "test ma tuy",
  "que thu ma tuy", "tui mau", "thuoc bo", "xe lan", "xe lan co bo", "nha khoa",
  "loc mau", "chay than", "dien cuc tim", "may phan tich",
  "kham suc khoe", "giam dinh ma tuy", "phap y", "test xet nghiem",
  "may ct scanner", "xe bang ca", "xe tiem thuoc",
  // Dịch vụ đào tạo chuyên môn lâm sàng vẫn thuộc phạm vi y tế dù không mua
  // hàng hóa. Các cụm này mô tả trực tiếp nội dung/người học ngành y, tránh
  // mở rộng sang mọi gói đào tạo của cơ quan có tên chứa từ "y tế".
  "y hoc gia dinh", "dao tao bac sy", "dao tao bac si",
  "boi duong bac sy", "boi duong bac si", "dao tao nhan vien y te",
  "boi duong nhan vien y te", "dao tao can bo y te", "boi duong can bo y te",
];

const MEDICAL_EQUIPMENT_SERVICE_TERMS = [
  "sua chua", "bao tri", "bao duong", "kiem dinh", "hieu chuan",
];

// Dịch vụ chỉ được nhận khi tiêu đề nêu đúng đối tượng là thiết bị y tế.
// Điều kiện này ngăn tên bệnh viện kéo nhầm sửa chữa xây dựng, điện hoặc CNTT.
const MEDICAL_EQUIPMENT_OBJECT_TERMS = [
  "tu phan lap cach ly pha che thuoc", "tu cach ly pha che thuoc",
  "tu pha che thuoc vo trung", "pharmacy compounding isolator",
  "compounding aseptic isolator", "compounding aseptic containment isolator",
  ...ANESTHESIA_DEVICE_TERMS,
  "thiet bi y te", "trang thiet bi y te", "dung cu y te", "y cu",
  "may xet nghiem", "may sieu am", "may tho", "may dien tim",
  "may theo doi benh nhan", "may loc mau", "may chay than", "may chup",
  "x quang", "noi soi", "ghe nha khoa",
];

// Một số đơn vị kiểm nghiệm y tế gọi chung tài sản chuyên môn là "thiết bị,
// phương tiện đo". Chỉ nhận cụm này khi bên mua thuộc ngành y tế để tránh kéo
// nhầm dịch vụ hiệu chuẩn đo lường công nghiệp.
const MEDICAL_MEASUREMENT_SERVICE_OBJECT_TERMS = [
  "thiet bi phuong tien do",
  // CDC/cơ sở y tế có thể gọi thiết bị xét nghiệm chung là thiết bị chuyên
  // môn. Vẫn yêu cầu bên mua y tế và không có đối tượng điện/CNTT/xây dựng.
  "thiet bi phuc vu cong tac chuyen mon", "may moc thiet bi chuyen mon",
];

// Các gói bệnh viện thường chỉ ghi tên vật tư chuyên khoa hoặc "vật tư tiêu
// hao" mà không lặp lại hậu tố "y tế". Chỉ dùng nhóm này khi bên mua là cơ sở
// y tế để không kéo nhầm vật tư công nghiệp, hàng không hay giáo dục.
const MEDICAL_CONTEXT_SUPPLY_TERMS = [
  "o dau ra khi oxy", "o dau ra khi oxi", "o dau ra khi nen", "o dau ra khi hut",
  "oxygen outlet", "medical air outlet", "medical vacuum outlet", "medical gas terminal unit",
  "vat tu tieu hao", "vat tu than nieu", "vat tu tim mach",
  "vat tu chan thuong", "vat tu can thiep", "dinh nep vit",
  "nep chan thuong", "khop goi", "khop hang", "dao sieu am",
  "dau do sieu am", "truyen dich", "truyen mau", "dinh nhom mau",
  "ampu bop bong", "que de luoi", "day garo", "micropipet",
  "binh nito luu tru mau", "chung vi sinh", "y dung cu",
  // Hóa chất phòng dịch do CDC/cơ sở y tế mua và đồ vải dành trực tiếp cho
  // người bệnh đều là vật tư y tế; yêu cầu đồng thời tên bên mua thuộc ngành
  // y tế để không kéo nhầm thuốc diệt côn trùng hay quần áo thông thường.
  "hoa chat khu trung", "diet muoi", "diet con trung",
  "do vai nguoi benh", "quan ao nguoi benh",
  // Vật tư giảm hại/phòng lây nhiễm thường được Cục Phòng bệnh đặt tên rất
  // ngắn, không kèm các từ "y tế" hoặc "HIV/AIDS" trong tên gói.
  "chat boi tron", "bao cao su",
  // Một số bệnh viện đặt tên gói chung là tài sản/thiết bị phục vụ chuyên
  // môn. Chỉ nhận cụm này khi bên mua thuộc ngành y tế, tránh kéo nhầm thiết
  // bị chuyên môn của trường học, cơ quan hành chính hoặc doanh nghiệp.
  "tai san thiet bi phuc vu chuyen mon", "thiet bi phuc vu chuyen mon",
];

// Vật tư thu gom chất thải lây nhiễm/vật sắc nhọn là vật tư y tế, nhưng cần
// cụm từ chuyên biệt để không kéo nhầm mọi gói vệ sinh hoặc thu gom rác.
const MEDICAL_WASTE_TITLE_TERMS = [
  "rac thai y te", "chat thai y te", "thung rac y te",
  "hop dung vat sac nhon", "hop chua vat sac nhon",
];

const EXPLICIT_MEDICAL_WASTE_TERMS = [
  "rac thai y te", "chat thai y te", "thung rac y te",
];

const MEDICAL_INVESTOR_TERMS = [
  "so y te", "benh vien", "trung tam y te", "tram y te", "phong kham", "benh xa",
  "trung tam kiem soat benh tat", "cdc", "trung tam kiem nghiem",
  "trung tam phap y", "y khoa", "y duoc", "da khoa", "chuyen khoa",
  "vien sot ret", "ky sinh trung con trung",
  "cuc phong benh", "cuc phong chong hiv aids",
  // Các gói thuốc tập trung cấp quốc gia có thể áp dụng đồng thời cho nhiều
  // tỉnh nhưng tên chủ đầu tư không chứa "y tế" hay "bệnh viện".
  "trung tam mua sam tap trung thuoc",
];

// Tên thuốc/dược phẩm thường không kèm hậu tố "y tế". Chỉ nhận nhóm rộng
// này khi bên mua là cơ sở y tế; các cụm thuốc lá, thú y và bảo vệ thực vật
// vẫn bị chặn bởi danh sách loại trừ ở trên.
const MEDICAL_DRUG_TITLE_TERMS = [
  "thuoc", "duoc pham", "duoc lieu", "duoc chat",
];

const LAB_SUPPLY_TERMS = [
  "hoa chat", "sinh pham", "thuoc thu", "chat hieu chuan", "chat kiem soat",
  "calibrator", "control", "reagent", "vat tu xet nghiem", "dung dich",
];

const LAB_ANALYZER_TERMS = [
  "xet nghiem", "chan doan", "in vitro", "mien dich", "elisa", "hba1c",
  "sinh hoa", "huyet hoc", "dong mau", "dien giai", "vi sinh", "pcr",
  "real time", "hoa mo mien dich", "mien dich huynh quang", "may phan tich",
  "may mien dich", "may elisa", "may hba1c", "may huyet hoc", "may sinh hoa",
  "may dong mau", "may dien giai", "may vi sinh", "may realtime",
];

const MACHINE_USAGE_TERMS = [
  "su dung tren may", "su dung cho may", "dung tren may", "dung cho may",
  "chay tren may", "chay may", "phuc vu may", "cho he thong", "tren he thong",
];

const GENERIC_SUPPLY_TERMS = [
  "vat tu", "hoa chat", "sinh pham", "dung cu", "may", "thiet bi", "hang hoa",
];

// Một số TBMT tại cơ sở y tế chỉ liệt kê nhóm hàng hóa (ví dụ: “vật tư,
// hóa chất, sinh phẩm”) mà không ghi rõ “y tế” hoặc “xét nghiệm”. Chỉ coi đây
// là tín hiệu đủ mạnh khi tiêu đề thể hiện việc mua/cung cấp hàng hóa và có ít
// nhất hai nhóm vật tư chuyên môn, tránh dùng tên bệnh viện làm điều kiện duy nhất.
const MEDICAL_SUPPLY_BUNDLE_TERMS = [
  "vat tu", "hoa chat", "sinh pham", "thuoc thu",
];

const GOODS_PURCHASE_TERMS = [
  "mua", "mua sam", "cung cap", "cung ung",
];

const CLINICAL_TERMS = [
  "xet nghiem", "chan doan", "kham chua benh", "kham benh", "chua benh",
  "dieu tri", "xa tri", "benh nhan", "phong mo", "phau thuat", "cap cuu", "hoi suc",
];

function matchedTerms(text, terms) {
  const haystack = ` ${normalizeMedicalText(text).replace(/[^a-z0-9]+/g, " ").trim()} `;
  return terms.filter((term) => {
    const needle = normalizeMedicalText(term).replace(/[^a-z0-9]+/g, " ").trim();
    return needle && haystack.includes(` ${needle} `);
  });
}

export function classifyMedicalTender(item) {
  const rawTitle = item?.bidName?.join?.(" ") || item?.bidName || item?.name || item?.title || "";
  // Preserve the distinction between the preposition "thuộc" and the drug
  // noun "thuốc" before the accent-insensitive matching stage.
  const title = normalizeMedicalText(String(rawTitle).normalize("NFC").replace(/(?<!\p{L})thuộc(?!\p{L})/giu, "của"));
  const investor = normalizeMedicalText(
    item?.investorName || item?.procuringEntityName || item?.investor || "",
  );

  if (!title) {
    return { accepted: false, category: "", score: 0, reason: "empty-title", matched: [] };
  }

  const excluded = matchedTerms(title, HARD_EXCLUDED_TITLE_TERMS);
  const explicit = matchedTerms(title, EXPLICIT_MEDICAL_TITLE_TERMS);
  const goods = [...(publishedGoods.get(canonicalNotifyNo(item.notifyNo)) || []),
    ...(Array.isArray(item.goodsNames) ? item.goodsNames.filter(x => typeof x === "string") : [])];
  const clinicalGoods = goods.flatMap(name => matchedTerms(name, [...clinicalLinen, ...clinicalModels, "vật tư y tế", "thiết bị y tế", "hóa chất xét nghiệm"]));
  // A drug store or emergency department after “tại” is the installation
  // site, not an item being purchased. Keep clinical cameras and mixed lots.
  const securityOnly = /^(?:(?:mua sam|cung cap|lap dat|va|he thong) )*(?:camera an ninh|security cameras?|cctv)$/;
  if (securityOnly.test(title.split(/\s+(?:tai|at)\s+/)[0]) && !goods.length) {
    return { accepted: false, category: "", score: -100, reason: "excluded:security-camera-site", matched: [] };
  }
  explicit.push(...matchedTerms(title, [...clinicalLinen, ...clinicalModels, "đào tạo ngành điều dưỡng", "đồ vải phục vụ khám chữa bệnh"]), ...clinicalGoods);
  const medicalInvestor = matchedTerms(investor, MEDICAL_INVESTOR_TERMS);
  // Identify the clinical object directly, never via the preposition "thuộc".
  explicit.push(...matchedTerms(title, ["máy phá rung tim", "cardiac defibrillator",
    "dụng cụ đánh giá tình trạng dinh dưỡng", "trang thiết bị đánh giá tình trạng dinh dưỡng"]));
  if (medicalInvestor.length && (
    (matchedTerms(title, ["giường inox"]).length && matchedTerms(title, ["phục vụ bệnh nhân"]).length) ||
    (matchedTerms(title, ["thiết bị chuyên dùng"]).length && matchedTerms(title,
      ["lĩnh vực y tế", "nâng cao năng lực hoạt động hệ thống y tế cơ sở"]).length) ||
    matchedTerms(title, ["hệ thống điện cấp nguồn cho máy cộng hưởng từ"]).length
  )) explicit.push("clinical-equipment-context");
  const equipmentService = matchedTerms(title, MEDICAL_EQUIPMENT_SERVICE_TERMS);
  const equipmentObject = matchedTerms(title, MEDICAL_EQUIPMENT_OBJECT_TERMS);
  if (equipmentObject.length) equipmentService.push(...matchedTerms(title,
    ["repair", "maintenance", "inspection", "calibration"]));
  const measurementServiceObject = matchedTerms(title, MEDICAL_MEASUREMENT_SERVICE_OBJECT_TERMS);
  // Central gas utilities alone are ambiguous. Require a healthcare buyer
  // and keep industrial, refrigeration and fire suppression systems out.
  const hospitalGas = medicalInvestor.length && !matchedTerms(title,
    ["cong nghiep", "phong chay", "chua chay", "kho lanh", "fire suppression", "refrigeration"]).length
    ? matchedTerms(title, ["khi nen trung tam", "khi co2 trung tam", "khi oxy trung tam",
        "central medical air", "central medical gas", "medical gas pipeline"]) : [];
  const gasService = hospitalGas.length ? matchedTerms(title,
    ["repair", "maintenance", "inspection", "calibration", "lap dat", "installation"]) : [];
  equipmentService.push(...gasService);
  const contextualSupply = matchedTerms(title, MEDICAL_CONTEXT_SUPPLY_TERMS);
  const medicalWasteTitle = matchedTerms(title, MEDICAL_WASTE_TITLE_TERMS);
  const explicitMedicalWaste = matchedTerms(title, EXPLICIT_MEDICAL_WASTE_TERMS);
  // Collecting or disposing of waste is not a purchase of medical supplies.
  // Preserve tenders that actually name collection supplies or equipment.
  const wasteOperationsOnly = /\b(?:thu gom|van chuyen|xu ly) (?:rac|chat) thai y te\b/.test(title)
    && !matchedTerms(title, ["tui", "bao bi", "bi nhua", "thung", "hop", "xe day", "thiet bi", "he thong", "may", "lo dot", "vat tu", "hoa chat"]).length;
  if (wasteOperationsOnly) {
    return { accepted: false, category: "", score: -100, reason: "excluded:waste-operations", matched: explicitMedicalWaste };
  }
  const medicalDrugTitle = matchedTerms(title, MEDICAL_DRUG_TITLE_TERMS);
  const medicalDrugSupply = medicalInvestor.length > 0 && medicalDrugTitle.length > 0;
  const medicalWaste = medicalWasteTitle.length > 0
    && (explicitMedicalWaste.length > 0 || medicalInvestor.length > 0);
  const clinicalTextileBundle = medicalInvestor.length > 0 && (
    goods.some(name => matchedTerms(name, clinicalLinen).length > 0) ||
    matchedTerms(title, clinicalLinen).length > 0 ||
    // A plain linen purchase named after the care facility itself. Strip
    // only the exact buyer name: laundry services and staff uniforms differ.
    /^(?:mua(?: sam)?|cung cap) do vai(?: nam 20\d{2})?$/.test(
      investor && title.endsWith(" cua " + investor) ? title.slice(0, -(5 + investor.length)) : title
    ) && /\b(?:benh vien|trung tam y te)\b/.test(investor) ||
    matchedTerms(title, ["đồ vải chuyên môn", "đồ vải phục vụ chuyên môn"]).length > 0 ||
    (matchedTerms(title, ["trang phục y tế"]).length > 0 && matchedTerms(title, ["đồ vải"]).length > 0)
  );
  const contextualMedicalSupplies = medicalInvestor.length > 0
    && (contextualSupply.length > 0 || clinicalTextileBundle);
  const nonServiceExcluded = excluded.filter((term) => !equipmentService.includes(term));
  const medicalEquipmentService = equipmentService.length > 0
    && (equipmentObject.length > 0 || hospitalGas.length > 0
      || (medicalInvestor.length > 0 && measurementServiceObject.length > 0))
    && nonServiceExcluded.length === 0;
  const contextualAllowedExcluded = contextualMedicalSupplies
    && excluded.every((term) => term === "hoa chat tay rua" ||
      (clinicalTextileBundle && ["trang phuc", "bao ho lao dong"].includes(term)));
  const medicalWasteAllowedExcluded = medicalWaste
    && excluded.every((term) => term === "rac thai" || term === "chat thai");
  const medicalDrugAllowedExcluded = medicalDrugSupply
    && excluded.every((term) => term === "thuoc generic" || term === "duoc pham"
      || (term === "bao hiem" && /\bmua(?: sam)? thuoc\b/.test(title) && /\bdanh muc bao hiem\b/.test(title)));

  if (excluded.length
    && !medicalEquipmentService
    && !contextualAllowedExcluded
    && !medicalWasteAllowedExcluded
    && !medicalDrugAllowedExcluded) {
    return {
      accepted: false,
      category: "",
      score: -100,
      reason: `excluded:${excluded[0]}`,
      matched: excluded,
    };
  }

  const labSupply = matchedTerms(title, LAB_SUPPLY_TERMS);
  const labAnalyzer = matchedTerms(title, LAB_ANALYZER_TERMS);
  const machineUsage = matchedTerms(title, MACHINE_USAGE_TERMS);
  const genericSupply = matchedTerms(title, GENERIC_SUPPLY_TERMS);
  const medicalSupplyBundle = matchedTerms(title, MEDICAL_SUPPLY_BUNDLE_TERMS);
  const goodsPurchase = matchedTerms(title, GOODS_PURCHASE_TERMS);
  const clinical = matchedTerms(title, CLINICAL_TERMS);
  const bundledMedicalSupplies = medicalInvestor.length > 0
    && goodsPurchase.length > 0
    && medicalSupplyBundle.length >= 2;
  // Một số viện chuyên ngành đặt tên gói ngắn theo số thứ tự, ví dụ
  // "Hóa chất, sinh phẩm dùng cho hoạt động labo/đề tài", nên tiêu đề không
  // luôn lặp lại động từ mua sắm hoặc từ "xét nghiệm". Chỉ nhận trường hợp
  // này khi bên mua là cơ sở y tế và tiêu đề có ít nhất hai nhóm vật tư labo
  // độc lập, tránh kéo nhầm hóa chất/sinh phẩm của đơn vị ngoài ngành y tế.
  const bundledMedicalLabSupplies = medicalInvestor.length > 0
    && labSupply.length >= 2;

  let score = 0;
  const reasons = [];

  if (explicit.length) {
    score += 100;
    reasons.push("explicit-medical-title");
  }
  if (medicalEquipmentService) {
    score += 80;
    reasons.push("medical-equipment-service");
  }
  if (medicalInvestor.length) {
    score += 35;
    reasons.push("medical-investor");
  }
  if (labSupply.length) {
    score += 30;
    reasons.push("laboratory-supply");
  }
  if (labAnalyzer.length) {
    score += 35;
    reasons.push("laboratory-analyzer-context");
  }
  if (machineUsage.length) {
    score += 25;
    reasons.push("machine-usage-context");
  }
  if (bundledMedicalSupplies) {
    score += 25;
    reasons.push("medical-supply-bundle");
  }
  if (bundledMedicalLabSupplies) {
    score += 25;
    reasons.push("medical-laboratory-supply-bundle");
  }
  if (contextualMedicalSupplies) {
    score += 60;
    reasons.push("medical-context-supply");
  }
  if (medicalWaste) {
    score += 90;
    reasons.push("medical-waste-supply");
  }
  if (medicalDrugSupply) {
    score += 90;
    reasons.push("medical-drug-supply");
  }
  if (genericSupply.length) score += 10;
  if (clinical.length) score += 20;

  const accepted = medicalEquipmentService
    || explicit.length > 0
    || (labSupply.length > 0 && labAnalyzer.length > 0)
    || (medicalInvestor.length > 0 && labSupply.length > 0 && machineUsage.length > 0)
    || (medicalInvestor.length > 0 && genericSupply.length > 0 && machineUsage.length > 0)
    || (medicalInvestor.length > 0 && genericSupply.length > 0 && clinical.length > 0)
    || bundledMedicalSupplies
    || bundledMedicalLabSupplies
    || contextualMedicalSupplies
    || medicalWaste
    || medicalDrugSupply;

  return {
    accepted,
    category: accepted ? medicalCategory([title, ...goods].join(" ")) : "",
    score,
    reason: accepted ? reasons.join("+") : "insufficient-medical-context",
    matched: [...new Set([
      ...explicit,
      ...medicalInvestor,
      ...equipmentService,
      ...equipmentObject,
      ...measurementServiceObject,
      ...hospitalGas,
      ...contextualSupply,
      ...medicalWasteTitle,
      ...medicalDrugTitle,
      ...labSupply,
      ...labAnalyzer,
      ...machineUsage,
      ...medicalSupplyBundle,
      ...goodsPurchase,
      ...clinical,
    ])],
  };
}

export function isMedicalTender(item) {
  return classifyMedicalTender(item).accepted;
}

export function medicalCategory(name) {
  const text = normalizeMedicalText(name);
  // Nhận nhóm hàng được mua, không dùng từ "thuộc" sau khi bỏ dấu hay
  // các cụm thiết bị như tủ thuốc, bơm tiêm thuốc, stent phủ thuốc.
  // Thuốc thử là hóa chất xét nghiệm, không phải dược phẩm điều trị.
  const drugTitle = text.replace(/\bthuoc thu\b/g, "hoa chat xet nghiem");
  if (/^(?:thuoc|vi thuoc|duoc pham|duoc lieu|duoc chat)\b/.test(drugTitle)
      || /\b(?:mua(?: sam)?|cung cap|cung ung|goi thau|dau thau)(?: (?:so|cac|mot|loai|mat hang|[0-9]+))* (?:thuoc|vi thuoc|duoc pham|duoc lieu|duoc chat)\b/.test(drugTitle)) {
    return "Dược phẩm";
  }
  return matchedTerms(text, [
    "vat tu", "hoa chat", "sinh pham", "dung cu", "kit", "test", "gac", "gang",
    "kim", "stent", "catheter", "reagent", "thuoc thu", "dung dich", "gioang", "dem",
    "tui mau", "thuoc bo",
    "khi y te", "khi dung trong y te", "oxy y te",
    "thuoc", "duoc pham", "duoc lieu", "duoc chat",
    "chat boi tron", "bao cao su",
    "hoa chat khu trung", "diet muoi", "diet con trung",
    "do vai nguoi benh", "quan ao nguoi benh", "đồ vải", ...clinicalLinen,
    ...MEDICAL_WASTE_TITLE_TERMS,
  ]).length
    ? "Vật tư & hóa chất"
    : "Thiết bị y tế";
}
