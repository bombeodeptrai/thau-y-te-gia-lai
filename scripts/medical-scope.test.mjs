import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalNotifyNo,
  classifyMedicalTender,
  isMedicalTender,
  medicalCategory,
} from "./medical-scope.mjs";

const hospital = "Bệnh viện Đa khoa tỉnh";

test("IB2600620342: kho thuốc là địa điểm lắp camera, không phải hàng hóa", () => {
  const item = { notifyNo: "IB2600620342", investor: hospital,
    name: "Mua sắm và lắp đặt Camera an ninh tại khu vực cấp cứu, các kho thuốc và quầy thuốc khoa Dược, khu vực thu chi viện phí Bệnh viện Hữu Nghị Việt Đức cơ sở Ninh Bình" };
  assert.equal(classifyMedicalTender(item).reason, "excluded:security-camera-site");
  assert.equal(isMedicalTender({ ...item, goodsNames: ["Thiết bị y tế"] }), true);
  assert.equal(isMedicalTender({ ...item, name: "Mua sắm camera an ninh và máy phá rung tim tại bệnh viện" }), true);
});

test("thiết bị lâm sàng không phụ thuộc vào chữ thuộc", () => {
  for (const [notifyNo,name] of [
    ["IB2500307892","Mua sắm máy phá rung tim cho Trung tâm Y tế An Nhơn"],
    ["IB2500518443","Mua sắm dụng cụ đánh giá tình trạng dinh dưỡng của trẻ em"],
    ["DC2600090627","Cung cấp giường inox phục vụ bệnh nhân khoa Nhi"],
    ["DC2600016442","Lắp đặt hệ thống điện cấp nguồn cho Máy Cộng hưởng từ (MRI)"],
    ["IB2500254454","Mua sắm máy móc, thiết bị chuyên dùng thuộc Đề án nâng cao năng lực hoạt động hệ thống y tế cơ sở"],
  ]) assert.ok(isMedicalTender({notifyNo,name,investor:hospital}),notifyNo);
  assert.equal(isMedicalTender({name:"Thiết bị chuyên dùng phục vụ nhà ăn thuộc bệnh viện",investor:hospital}),false);
});

test("DC2600211084: thuộc bệnh viện không có nghĩa là thuốc", () => {
  assert.equal(isMedicalTender({notifyNo:"DC2600211084",name:"Nạo vét hệ thống thu gom nước thải thuộc Bệnh viện Đa khoa Trung tâm tỉnh Gia Lai",investor:hospital}),false);
  assert.ok(isMedicalTender({name:"Mua thuốc thuộc danh mục bảo hiểm",investor:hospital}));
});

test("IB2600642218: may đo có áo mổ trong bảng hàng hóa công khai", () => {
  const row = {name: "May đo trang phục y tế", investor: hospital};
  assert.ok(isMedicalTender({...row, notifyNo: "IB2600642218"}));
  assert.ok(isMedicalTender({...row, goodsNames: ["Sterile surgical gowns"]}));
  assert.equal(isMedicalTender({...row, goodsNames: ["Áo blouse bác sĩ"]}), false);
});

test("IB2600642404: dịch vụ tủ cách ly pha chế thuốc", () => {
  assert.ok(isMedicalTender({notifyNo: "IB2600642404", name: "Sửa chữa tủ phân lập cách ly pha chế thuốc của Bệnh viện Đa khoa Gia Lai", investor: hospital}));
  assert.ok(isMedicalTender({name: "Calibration of a compounding aseptic isolator", investor: hospital}));
  assert.equal(isMedicalTender({name: "Sửa chữa tủ cách ly công nghiệp", investor: hospital}), false);
});

test("DC2600111801: lắp đặt khí oxy trung tâm bệnh viện", () => {
  const name = "Lắp đặt, kết nối hệ thống khí oxy trung tâm phục vụ công tác khám, chữa bệnh";
  assert.ok(isMedicalTender({notifyNo: "DC2600111801", name, investor: "Bệnh viện Đa khoa Gia Lai"}));
  assert.equal(isMedicalTender({name: "Lắp đặt hệ thống khí oxy trung tâm công nghiệp", investor: hospital}), false);
});

test("IB2600629651: sửa hệ thống khí trung tâm bệnh viện, không nhận khí công nghiệp/PCCC", () => {
  const name = "Dịch vụ sửa chữa Hệ thống khí nén trung tâm và Hệ thống khí CO2 trung tâm";
  assert.ok(isMedicalTender({notifyNo: "IB2600629651", name, investor: hospital}));
  assert.ok(isMedicalTender({name: "Maintenance of central medical gas pipeline", investor: hospital}));
  assert.equal(isMedicalTender({name, investor: "Nhà máy cơ khí"}), false);
  assert.equal(isMedicalTender({name: name + " cho hệ thống chữa cháy", investor: hospital}), false);
});

test("Nhận thiết bị xét nghiệm và lô vật tư có chứng cứ", () => {
  for (const [notifyNo, name] of [
    ["IB2600607296", "Mua sắm thiết bị xét nghiệm huyết học và nước tiểu"],
    ["IB2600631103", "Mua sắm bổ sung một số hàng hóa rớt thầu"],
  ]) assert.equal(isMedicalTender({notifyNo, name}), true, notifyNo);
  const generic = {name: "Mua sắm bổ sung một số hàng hóa", investor: hospital};
  assert.equal(isMedicalTender({...generic, goodsNames: ["Vật tư y tế"]}), true);
  assert.equal(isMedicalTender({...generic, goodsNames: ["Giấy A4"]}), false);
  assert.equal(isMedicalTender({name: "Thuê phần mềm kế toán", investor: hospital}), false);
});

test("IB2500277675: phân biệt thẩm tra báo cáo với mua thiết bị trong dự án", () => {
  const project = "mua sắm trang thiết bị đào tạo ngành Điều dưỡng, Dược và Kỹ thuật Xét nghiệm Y học năm 2025";
  const investor = "Trường Cao đẳng Y tế Bình Định";
  assert.equal(isMedicalTender({ notifyNo: "IB2500277675", investor,
    name: "Thẩm tra Báo cáo kinh tế - kỹ thuật thuộc công trình " + project }), false);
  assert.equal(isMedicalTender({ investor, name: project }), true);
});

test("IB2600621134: accept patient linen purchases, not staff uniforms or laundry services", () => {
  const investorName = "Trung Tâm Y Tế Ayun Pa";
  const name = "Mua sắm đồ vải năm 2026 của Trung tâm Y tế Ayun Pa";
  assert.ok(isMedicalTender({notifyNo:"IB2600621134", name, investorName}));
  for (const other of ["Thuê dịch vụ giặt đồ vải", "Mua sắm đồ vải cho nhân viên hành chính"])
    assert.equal(isMedicalTender({name:other, investorName}),false);
  assert.equal(isMedicalTender({name:"Mua sắm đồ vải năm 2026", investorName:"Trường tiểu học"}),false);
});

test("IB2600616318: ổ khí chuyên dụng tại bệnh viện, không phải thiết bị khí công nghiệp", () => {
  const name = "Lắp đặt Ổ đầu ra khí oxy (chuẩn BS), Ổ đầu ra khí nén 4 bar (chuẩn BS), Ổ đầu ra khí hút (chuẩn BS) cho khoa Sơ sinh và khoa Phụ của Bệnh viện Sản - Nhi tỉnh Gia Lai năm 2026";
  for (const title of [name, "Thay ổ đầu ra khí hút", "Supply medical gas terminal unit", "Install medical vacuum outlet"]) {
    assert.equal(isMedicalTender({ name: title, investorName: hospital }), true);
  }
  assert.equal(isMedicalTender({ name: "Lắp ổ đầu ra khí nén 4 bar", investorName: "Nhà máy cơ khí" }), false);
});

for (const [notifyNo, name, investor] of [
  ["IB2600031965", "Sửa chữa và kiểm định máy gây mê kèm thở + máy nén khí năm 2026", "Trung Tâm Y Tế Ayun Pa"],
  ["IB2400262248", "Sửa chữa máy gây mê kèm thở Maquet”", "TRUNG TÂM Y TẾ HUYỆN PHÚ THIỆN"],
]) {
  test(`${notifyNo}: giữ dịch vụ máy gây mê khi quét lại lịch sử`, () => {
    assert.equal(classifyMedicalTender({ notifyNo, name, investor }).accepted, true);
  });
}

test("IB2600611995: phụ tùng và bảo trì máy gây mê, không nhận phụ tùng chung", () => {
  for (const name of ["Mua sắm phụ tùng thay thế cho máy gây mê của Bệnh viện Đa khoa Gia Lai",
    "Bảo trì hệ thống gây mê", "Replacement parts for anaesthesia workstation"]) {
    assert.equal(classifyMedicalTender({ name, investor: hospital }).accepted, true, name);
  }
  assert.equal(classifyMedicalTender({ name: "Mua sắm phụ tùng thay thế", investor: hospital }).accepted, false);
});

test("DC2600063405 xuất hiện dưới bộ lọc Dược phẩm", () => {
  const result = classifyMedicalTender({
    notifyNo: "DC2600063405",
    bidName: ["Lựa chọn nhà thầu, dự toán mua sắm: Gói thầu thuốc Generic phục vụ cấp cứu, điều trị bệnh nhân năm 2026 (đợt 4) của Bệnh viện Sản - Nhi tỉnh Gia Lai"],
    investorName: "BỆNH VIỆN SẢN - NHI TỈNH GIA LAI",
  });
  assert.equal(result.accepted, true);
  assert.equal(result.category, "Dược phẩm");
});

for (const title of ["Mua sắm 05 mặt hàng thuốc Generic", "Gói thầu vị thuốc cổ truyền", "Mua dược liệu phục vụ điều trị"]) {
  test(`phân nhóm dược phẩm: ${title}`, () => assert.equal(medicalCategory(title), "Dược phẩm"));
}
for (const title of [
  "Cung cấp thuốc thử, chất hiệu chuẩn và vật tư xét nghiệm",
  "Mua sắm thuốc thử sử dụng trên máy xét nghiệm",
  "Mua sắm stent mạch vành phủ thuốc", "Mua bì đựng thuốc",
  "Mua tủ bảo quản thuốc", "Mua bơm tiêm thuốc", "Sửa chữa máy CT thuộc Bệnh viện",
  "IB2400369017: Mua sắm vật tư sử dụng cho máy đóng gói thuốc nước đông y",
]) {
  test(`không nhầm thuốc thử/thiết bị thành dược phẩm: ${title}`, () => assert.notEqual(medicalCategory(title), "Dược phẩm"));
}

for (const title of [
  "Hóa chất sử dụng trên máy miễn dịch huỳnh quang gồm 02 mặt hàng",
  "Hóa chất sử dụng cho máy ELISA miễn dịch bán tự động",
  "Hóa chất sử dụng trên máy xét nghiệm HbA1C",
  "Hóa chất sử dụng trên máy miễn dịch tự động",
  "Cung cấp thuốc thử, chất hiệu chuẩn và vật tư cho hệ thống xét nghiệm miễn dịch",
  "Mua hóa chất chạy trên máy phân tích huyết học",
  "Sinh phẩm chẩn đoán in vitro phục vụ xét nghiệm",
]) {
  test(`nhận đúng gói xét nghiệm theo ngữ cảnh: ${title}`, () => {
    const result = classifyMedicalTender({ bidName: [title], investorName: hospital });
    assert.equal(result.accepted, true, result.reason);
    assert.equal(result.category, "Vật tư & hóa chất");
  });
}

test("nhận hóa chất dùng cho máy có tên thương mại tại cơ sở y tế", () => {
  assert.equal(isMedicalTender({
    bidName: ["Mua hóa chất sử dụng cho máy ARCHITECT i2000SR"],
    investorName: hospital,
  }), true);
});

test("nhận gói liệt kê nhiều nhóm vật tư chuyên môn tại cơ sở y tế", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600482835-00",
    bidName: ["Mua sắm vật tư, hóa chất, sinh phẩm bổ sung năm 2026 (Lần 2)"],
    investorName: "Trung tâm Y tế An Nhơn",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Vật tư & hóa chất");
  assert.ok(result.reason.includes("medical-supply-bundle"));
  assert.ok(result.matched.includes("vat tu"));
  assert.ok(result.matched.includes("hoa chat"));
  assert.ok(result.matched.includes("sinh pham"));
});

test("không nhận gói nhiều nhóm vật tư nếu chủ đầu tư không thuộc ngành y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Mua sắm vật tư, hóa chất, sinh phẩm bổ sung năm 2026"],
    investorName: "Công ty sản xuất công nghiệp",
  });
  assert.equal(result.accepted, false, result.reason);
});

for (const [notifyNo, title] of [
  ["IB2600550501-00", "Gói 1: Hóa chất, sinh phẩm dùng cho hoạt động labo"],
  ["IB2600550514-00", "Gói 2: Hóa chất, sinh phẩm dùng cho đề tài"],
]) {
  test(`nhận bộ hóa chất sinh phẩm labo tại viện y tế: ${notifyNo}`, () => {
    const result = classifyMedicalTender({
      notifyNo,
      bidName: [title],
      investorName: "Viện Sốt rét - Ký sinh trùng - Côn trùng Quy Nhơn",
    });

    assert.equal(result.accepted, true, result.reason);
    assert.equal(result.category, "Vật tư & hóa chất");
    assert.ok(result.reason.includes("medical-laboratory-supply-bundle"));
    assert.ok(result.matched.includes("hoa chat"));
    assert.ok(result.matched.includes("sinh pham"));
  });
}

test("không nhận bộ hóa chất sinh phẩm nghiên cứu của đơn vị ngoài y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Hóa chất, sinh phẩm phục vụ đề tài xử lý môi trường"],
    investorName: "Viện Nghiên cứu Tài nguyên và Môi trường",
  });

  assert.equal(result.accepted, false, result.reason);
});

test("không dùng một nhóm hóa chất chung tại viện y tế làm điều kiện đủ", () => {
  const result = classifyMedicalTender({
    bidName: ["Hóa chất dùng cho đề tài"],
    investorName: "Viện Sốt rét - Ký sinh trùng - Côn trùng Quy Nhơn",
  });

  assert.equal(result.accepted, false, result.reason);
});

for (const [notifyNo, title, investor] of [
  [
    "IB2600568548-00",
    "Gói thầu số 2: Mua sắm hóa chất khử trùng, diệt muỗi, côn trùng năm 2026",
    "Trung tâm Kiểm soát bệnh tật tỉnh Gia Lai",
  ],
  [
    "IB2600566906-00",
    "Cung cấp đồ vải, quần áo người bệnh tại Trung tâm Y tế Phù Cát năm 2026",
    "Trung tâm Y tế Phù Cát",
  ],
  [
    "IB2500589526",
    "Mua sắm hóa chất diệt muỗi trưởng thành phòng, chống dịch bệnh sốt xuất huyết năm 2025 của Trung tâm Y tế Ia Pa",
    "Trung tâm Y tế Ia Pa",
  ],
  [
    "IB2500264045",
    "Mua sắm hóa chất diệt muỗi và máy phun hóa chất (máy phun ULV) phục vụ chương trình Sốt xuất huyết năm 2025 của Trung tâm Y tế huyện Chư Păh",
    "Trung tâm Y tế huyện Chư Păh",
  ],
  [
    "IB2500216704",
    "Gói thầu số 3: Mua sắm hóa chất khử trùng, diệt muỗi, côn trùng năm 2025",
    "Trung tâm Kiểm soát bệnh tật tỉnh Bình Định",
  ],
  [
    "IB2400292987",
    "Gói thầu số 3: Mua sắm hóa chất diệt muỗi, côn trùng năm 2024",
    "Trung tâm Kiểm soát bệnh tật tỉnh Bình Định",
  ],
]) {
  test(`nhận vật tư phòng dịch hoặc dùng trực tiếp cho người bệnh: ${notifyNo}`, () => {
    const result = classifyMedicalTender({ notifyNo, bidName: [title], investorName: investor });
    assert.equal(result.accepted, true, result.reason);
    assert.equal(result.category, "Vật tư & hóa chất");
    assert.ok(result.reason.includes("medical-context-supply"), result.reason);
  });
}

test("nhận gói thuốc đa tỉnh đã khôi phục: IB2500539164", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2500539164",
    bidName: ["Cung cấp thuốc cho các cơ sở y tế giai đoạn 2024-2026 đợt 3"],
    investorName: "Trung tâm Mua sắm tập trung thuốc Quốc gia",
  });
  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Dược phẩm");
});

test("không mở rộng vật tư phòng dịch hoặc đồ vải sang đơn vị ngoài y tế", () => {
  for (const [title, investor] of [
    ["Mua hóa chất diệt muỗi phục vụ vườn ươm", "Trung tâm dịch vụ nông nghiệp"],
    ["Cung cấp đồ vải, quần áo cho khu nghỉ dưỡng", "Công ty du lịch"],
  ]) {
    const result = classifyMedicalTender({ bidName: [title], investorName: investor });
    assert.equal(result.accepted, false, result.reason);
  }
});

test("nhận gói vật tư giảm hại HIV/AIDS của Cục Phòng bệnh", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600527982-00",
    bidName: ["Gói thầu số 04: Cung cấp và phân phối Chất bôi trơn cho 17 tỉnh/thành phố"],
    investorName: "Cục Phòng bệnh",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Vật tư & hóa chất");
  assert.ok(result.reason.includes("medical-context-supply"));
  assert.ok(result.matched.includes("chat boi tron"));
  assert.ok(result.matched.includes("cuc phong benh"));
});

test("nhận tài sản thiết bị phục vụ chuyên môn của bệnh viện: IB2600577852", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600577852-00",
    bidName: ["Mua sắm tài sản thiết bị phục vụ chuyên môn năm 2026"],
    investorName: "Bệnh viện Sản - Nhi tỉnh Gia Lai",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Thiết bị y tế");
  assert.ok(result.reason.includes("medical-context-supply"), result.reason);
  assert.ok(result.matched.includes("thiet bi phuc vu chuyen mon"));
});

test("không nhận thiết bị phục vụ chuyên môn của đơn vị ngoài ngành y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Mua sắm tài sản thiết bị phục vụ chuyên môn năm 2026"],
    investorName: "Trường Đại học Quy Nhơn",
  });

  assert.equal(result.accepted, false, result.reason);
});

test("không nhận chất bôi trơn công nghiệp của đơn vị ngoài ngành y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Cung cấp chất bôi trơn cho tua-bin và máy phát điện"],
    investorName: "Công ty Điện lực Gia Lai",
  });

  assert.equal(result.accepted, false, result.reason);
});

test("nhận gói test ma túy tại trung tâm y tế", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600503446-00",
    bidName: ["Mua sắm test ma túy 05 thành phần (Mã 17.2026)"],
    investorName: "Trung tâm Y tế Phù Mỹ",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Vật tư & hóa chất");
  assert.ok(result.reason.includes("explicit-medical-title"));
  assert.ok(result.matched.includes("test ma tuy"));
});

test("nhận khí dùng trong y tế: IB2600597692", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600597692-00",
    bidName: ["Mua sắm khí dùng trong y tế"],
    investorName: "Bệnh viện Đa khoa Trung tâm tỉnh Gia Lai",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Vật tư & hóa chất");
  assert.ok(result.reason.includes("explicit-medical-title"), result.reason);
  assert.ok(result.matched.includes("khi dung trong y te"));
});

test("nhận gói túi máu của bệnh viện", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600463157-00",
    bidName: ["Gói 4. Túi máu các loại phục vụ hoạt động chuyên môn năm 2026"],
    investorName: "Bệnh viện Đa khoa Gia Lai",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Vật tư & hóa chất");
  assert.ok(result.matched.includes("tui mau"));
});

test("nhận vật tư phục vụ bệnh nhân khu xạ trị của bệnh viện", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600558343-00",
    bidName: ["Mua sắm một số vật tư phục vụ bệnh nhân Khu xạ trị của Bệnh viện Đa khoa Gia Lai"],
    investorName: "Bệnh viện Đa khoa Gia Lai",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Vật tư & hóa chất");
  assert.ok(result.matched.includes("benh nhan"));
  assert.ok(result.matched.includes("xa tri"));
});

test("không nhận vật tư có từ bệnh nhân nếu bên mua không thuộc ngành y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Mua sắm vật tư phục vụ chương trình hỗ trợ bệnh nhân"],
    investorName: "Công ty sản xuất công nghiệp",
  });

  assert.equal(result.accepted, false, result.reason);
});

test("nhận gói đào tạo Y học gia đình cho bác sĩ tại trạm y tế", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600558508-00",
    bidName: ["Lựa chọn đơn vị cung cấp dịch vụ tổ chức các khóa đào tạo Bồi dưỡng về Y học gia đình cho bác sỹ tại các TYT xã/phường trọng điểm thuộc 02 tỉnh Gia Lai và Lâm Đồng"],
    investorName: "Ban quản lý chương trình đầu tư phát triển mạng lưới y tế cơ sở vùng khó khăn",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.ok(result.reason.includes("explicit-medical-title"));
  assert.ok(result.matched.includes("y hoc gia dinh"));
});

test("không nhận mọi gói bồi dưỡng chỉ vì có từ gia đình", () => {
  const result = classifyMedicalTender({
    bidName: ["Tổ chức bồi dưỡng kỹ năng xây dựng gia đình văn hóa cho cán bộ phường"],
    investorName: "Trung tâm Văn hóa tỉnh Gia Lai",
  });

  assert.equal(result.accepted, false, result.reason);
});

test("nhận gói xe lăn hỗ trợ nạn nhân chất độc da cam thực hiện tại Gia Lai", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600518070-00",
    bidName: ["Mua sắm xe lăn hỗ trợ cho nạn nhân chất độc da cam/dioxin Việt Nam"],
    investorName: "Quỹ nạn nhân chất độc da cam/dioxin Việt Nam",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Thiết bị y tế");
  assert.ok(result.reason.includes("explicit-medical-title"));
  assert.ok(result.matched.includes("xe lan"));
});

test("nhận gói thuốc bó dược liệu của bệnh viện y dược cổ truyền", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600535702-00",
    bidName: ["Thuốc bó dược liệu của Bệnh viện Y dược cổ truyền và Phục hồi chức năng Pleiku năm 2026"],
    investorName: "Bệnh viện Y dược cổ truyền và Phục hồi chức năng Pleiku",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Dược phẩm");
  assert.ok(result.reason.includes("explicit-medical-title"));
  assert.ok(result.matched.includes("thuoc bo"));
});

for (const [notifyNo, title, investor] of [
  [
    "IB2600563361-00",
    "Mua sắm thuốc Morphin hydroclorid 10mg/ml năm 2026",
    "Trung Tâm Y Tế Ayun Pa",
  ],
  [
    "IB2600563075-00",
    "Mua sắm thuốc Lao hàng 1 bổ sung phục vụ khám bệnh, chữa bệnh năm 2026",
    "Bệnh viện Lao và Bệnh phổi Pleiku",
  ],
]) {
  test(`nhận thuốc điều trị do cơ sở y tế mua: ${notifyNo}`, () => {
    const result = classifyMedicalTender({ notifyNo, bidName: [title], investorName: investor });
    assert.equal(result.accepted, true, result.reason);
    assert.equal(result.category, "Dược phẩm");
    assert.ok(result.reason.includes("medical-drug-supply"), result.reason);
    assert.ok(result.matched.includes("thuoc"));
  });
}

test("nhận gói thuốc tập trung quốc gia áp dụng cho nhiều tỉnh", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600567368-00",
    bidName: [
      "Gói thầu số 04: Cung cấp thuốc điều trị ung thư và điều hòa miễn dịch cho các cơ sở y tế giai đoạn 2026-2028",
    ],
    investorName: "Trung tâm Mua sắm tập trung thuốc Quốc gia",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Dược phẩm");
  assert.ok(result.reason.includes("medical-investor"), result.reason);
  assert.ok(result.reason.includes("medical-drug-supply"), result.reason);
  assert.ok(result.matched.includes("thuoc"));
});

for (const [title, investor] of [
  ["Mua thuốc bảo vệ thực vật phục vụ khuôn viên", "Bệnh viện Đa khoa tỉnh"],
  ["Mua thuốc lá phục vụ cửa hàng", "Trung tâm Y tế huyện"],
  ["Cung cấp cây giống và dược liệu phục vụ mô hình nông nghiệp", "Trung tâm dịch vụ nông nghiệp"],
]) {
  test(`không mở rộng quy tắc thuốc sang hàng hóa ngoài y tế: ${title}`, () => {
    const result = classifyMedicalTender({ bidName: [title], investorName: investor });
    assert.equal(result.accepted, false, result.reason);
  });
}

test("nhận vật tư thu gom rác thải y tế và vật sắc nhọn", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600561886-00",
    bidName: ["Mua túi nhựa đựng rác thải y tế, hộp đựng vật sắc nhọn, thùng rác y tế phục vụ công tác vệ sinh của Bệnh viện Lao và Bệnh phổi Quy Nhơn năm 2026"],
    investorName: "Bệnh viện Lao và Bệnh phổi Quy Nhơn",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Vật tư & hóa chất");
  assert.ok(result.reason.includes("medical-waste-supply"), result.reason);
});

test("không nhận thùng rác sinh hoạt nếu không có ngữ cảnh y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Mua thùng rác sinh hoạt và dịch vụ thu gom rác thải"],
    investorName: "Ban quản lý dịch vụ công",
  });
  assert.equal(result.accepted, false, result.reason);
});

test("IB2600625212: phân biệt dịch vụ xử lý chất thải và vật tư thu gom", () => {
  const classify = name => classifyMedicalTender({ name, investor: "Trung tâm Y tế Quy Nhơn" });
  assert.equal(classify("Cung cấp dịch vụ thu gom, vận chuyển và xử lý chất thải y tế nguy hại").accepted, false);
  assert.equal(classify("Mua túi thu gom chất thải y tế").accepted, true);
});

test("không nhận hộp chứa vật sắc nhọn của đơn vị ngoài y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Mua hộp chứa vật sắc nhọn cho xưởng cơ khí"],
    investorName: "Công ty cơ khí công nghiệp",
  });
  assert.equal(result.accepted, false, result.reason);
});

test("không mở rộng từ thuốc bó sang mọi gói dược liệu", () => {
  const result = classifyMedicalTender({
    bidName: ["Cung cấp cây giống và dược liệu phục vụ mô hình nông nghiệp"],
    investorName: "Trung tâm dịch vụ nông nghiệp",
  });

  assert.equal(result.accepted, false, result.reason);
});

test("nhận dịch vụ hiệu chuẩn, bảo trì thiết bị đo của trung tâm kiểm nghiệm y tế: IB2600572488", () => {
  const result = classifyMedicalTender({
    notifyNo: "IB2600572488",
    bidName: ["Gói thầu Dịch vụ hiệu chuẩn, bảo trì thiết bị, phương tiện đo năm 2026"],
    investorName: "Trung tâm Kiểm nghiệm thuốc, mỹ phẩm, thực phẩm tỉnh Gia Lai",
  });

  assert.equal(result.accepted, true, result.reason);
  assert.equal(result.category, "Thiết bị y tế");
  assert.ok(result.reason.includes("medical-equipment-service"), result.reason);
  assert.ok(result.matched.includes("thiet bi phuong tien do"));
});

test("nhận dịch vụ thiết bị chuyên môn của CDC: IB2600573048", () => {
  const name = "Bảo trì, bảo dưỡng, hiệu chuẩn, hiệu chỉnh máy móc, thiết bị phục vụ công tác chuyên môn của các khoa phòng năm 2026";
  const result = classifyMedicalTender({ notifyNo: "IB2600573048", name, investor: "Trung tâm Kiểm soát bệnh tật tỉnh Gia Lai" });
  assert.equal(result.accepted, true, result.reason);
  assert.ok(result.reason.includes("medical-equipment-service"));
  assert.equal(classifyMedicalTender({ name, investor: "Trường Đại học Quy Nhơn" }).accepted, false);
  assert.equal(classifyMedicalTender({ name: `${name}, máy tính và máy phát điện`, investor: "Trung tâm Kiểm soát bệnh tật tỉnh Gia Lai" }).accepted, false);
});

test("không mở rộng thiết bị, phương tiện đo sang đơn vị ngoài y tế", () => {
  const result = classifyMedicalTender({
    bidName: ["Dịch vụ hiệu chuẩn, bảo trì thiết bị, phương tiện đo năm 2026"],
    investorName: "Công ty đo lường công nghiệp",
  });
  assert.equal(result.accepted, false, result.reason);
});

for (const [notifyNo, title, investor] of [
  [
    "IB2600520648-00",
    "Cung cấp dịch vụ kiểm định, hiệu chuẩn thiết bị y tế của Trung tâm Y tế An Nhơn năm 2026 (Lần 2)",
    "Trung tâm Y tế An Nhơn",
  ],
  [
    "IB2600517233-00",
    "Gói thầu số 1: Sửa chữa Ghế nha khoa, Máy Xquang C-Arm, Hệ thống rửa tay tự động và Tủ sấy năm 2026",
    "Trung tâm Y tế Pleiku",
  ],
  [
    "IB2500463852-00",
    "Bảo trì bảo dưỡng trang thiết bị y tế",
    "Công an tỉnh Gia Lai",
  ],
]) {
  test(`nhận dịch vụ dành riêng cho thiết bị y tế: ${notifyNo}`, () => {
    const result = classifyMedicalTender({ notifyNo, bidName: [title], investorName: investor });
    assert.equal(result.accepted, true, result.reason);
    assert.equal(result.category, "Thiết bị y tế");
    assert.ok(result.reason.includes("medical-equipment-service"));
  });
}

for (const [notifyNo, title, investor] of [
  ["IB2600311793-00", "Gói 25. Vật tư thận niệu gồm 08 mặt hàng 08 phần (lô)", "Bệnh viện Đa khoa Gia Lai"],
  ["IB2600313785-00", "Gói 22. Tay dao, dây dao siêu âm gồm 05 mặt hàng", "Bệnh viện Đa khoa Gia Lai"],
  ["IB2600313356-00", "Gói 21. Khớp gối, khớp háng bán phần, toàn phần", "Bệnh viện Đa khoa Gia Lai"],
  ["IB2600312004-00", "Gói 19. Đinh, nẹp, vít, khóa gồm 46 mặt hàng", "Bệnh viện Đa khoa Gia Lai"],
  ["IB2600300426-00", "Mua sắm 12 Micropipet", "Bệnh viện Đa khoa Trung tâm tỉnh Gia Lai"],
  ["IB2600264745-00", "Bộ dây truyền dịch, truyền máu", "Bệnh viện Đa khoa Gia Lai"],
  ["IB2600239471-00", "Mua sắm 01 bình nitơ lưu trữ mẫu", "Bệnh viện Đa khoa Trung tâm tỉnh Gia Lai"],
  ["IB2300372771-00", "Vật tư tiêu hao phục vụ nghiên cứu khoa học", "Viện Sốt rét Ký sinh trùng Côn trùng Quy Nhơn"],
  ["IB2400210144-00", "Mua sắm vật tư tiêu hao và hoá chất tẩy rửa", "Bệnh viện Đa khoa tỉnh Gia Lai"],
]) {
  test(`giữ gói vật tư chuyên khoa khi quét lại: ${notifyNo}`, () => {
    const result = classifyMedicalTender({ notifyNo, bidName: [title], investorName: investor });
    assert.equal(result.accepted, true, result.reason);
    assert.ok(result.reason.includes("medical-context-supply"), result.reason);
  });
}

for (const [notifyNo, title, investor] of [
  ["IB2600165590-00", "Vật tư tiêu hao phục vụ công tác khám sức khỏe", "Công an tỉnh Gia Lai"],
  ["IB2500443781-00", "Mua sắm 01 Máy CT Scanner mô phỏng dùng trong xạ trị ung thư", "Bệnh viện Đa khoa Trung tâm tỉnh Gia Lai"],
  ["IB2500326674-00", "Cung cấp bánh xe và phụ kiện Xe băng ca; Xe tiêm thuốc", "Bệnh viện Đa khoa Trung tâm tỉnh Gia Lai"],
  ["IB2500021922-00", "Mua sắm hóa chất, vật tư tiêu hao phục vụ công tác giám định ma túy, sinh học, pháp y", "Công an tỉnh Gia Lai"],
]) {
  test(`nhận đúng ngữ cảnh y tế rõ ràng ngoài tên cơ sở: ${notifyNo}`, () => {
    const result = classifyMedicalTender({ notifyNo, bidName: [title], investorName: investor });
    assert.equal(result.accepted, true, result.reason);
    assert.ok(result.reason.includes("explicit-medical-title"), result.reason);
  });
}

test("không mở rộng từ test ma túy sang mọi gói có từ test", () => {
  const result = classifyMedicalTender({
    bidName: ["Thuê dịch vụ test tải hệ thống phần mềm"],
    investorName: "Trung tâm công nghệ thông tin",
  });
  assert.equal(result.accepted, false, result.reason);
});

test("nhận giường bệnh chuyên dụng nhưng không mở rộng sang nội thất hành chính", () => {
  const medicalBed = classifyMedicalTender({
    bidName: ["Mua sắm giường bệnh, ghế đa năng và tủ đầu giường cho các phòng bệnh dịch vụ theo yêu cầu của Bệnh viện Sản - Nhi tỉnh Gia Lai năm 2026"],
    investorName: "Bệnh viện Sản - Nhi tỉnh Gia Lai",
  });
  assert.equal(medicalBed.accepted, true, medicalBed.reason);
  assert.equal(medicalBed.category, "Thiết bị y tế");
  assert.ok(medicalBed.matched.includes("giuong benh"));

  const officeFurniture = classifyMedicalTender({
    bidName: ["Mua sắm bàn ghế, giường tủ nội thất phục vụ khối hành chính"],
    investorName: hospital,
  });
  assert.equal(officeFurniture.accepted, false, officeFurniture.reason);
});

for (const title of [
  "Mua sắm vật tư sử dụng cho máy thận 4008S",
  "Mua đệm (gioăng) cửa dùng cho máy hấp tiệt trùng hơi nước dòng máy Lumo, trang bị cho khoa Kiểm soát nhiễm khuẩn",
]) {
  test(`nhận vật tư gắn với máy y tế tại bệnh viện: ${title}`, () => {
    const result = classifyMedicalTender({ bidName: [title], investorName: hospital });
    assert.equal(result.accepted, true, result.reason);
    assert.equal(result.category, "Vật tư & hóa chất");
  });
}

for (const [title, investor] of [
  ["Cung cấp vật tư thiết bị và dịch vụ thay thế hệ thống điều tốc các tổ máy", "Công ty Điện lực"],
  ["Mua hóa chất xử lý nước thải năm 2026", hospital],
  ["Mua máy chủ và thiết bị công nghệ thông tin", hospital],
  ["Cải tạo, sửa chữa khu xét nghiệm", hospital],
  ["Kiểm định hệ thống điện bệnh viện", hospital],
  ["Sửa chữa máy tính tại bệnh viện", hospital],
  ["Bảo trì máy phát điện của bệnh viện", hospital],
  ["Mua văn phòng phẩm phục vụ bệnh viện", hospital],
  ["Mua hóa chất giặt là cho máy giặt công nghiệp", hospital],
  ["Chỉnh lý, số hóa hồ sơ lưu trữ của Đảng ủy 03 xã trước sáp nhập (xã An Nhơn Tây (cũ), xã An Phú, xã Phú Mỹ Hưng)", "Văn phòng Đảng ủy xã An Nhơn Tây"],
  ["Thuê phần mềm quản lý bệnh viện, phần mềm quản lý bệnh án điện tử, phần mềm quản lý chẩn đoán hình ảnh năm 2026-2029", "Trung tâm Y tế Phù Cát"],
  ["Mua nguyên vật liệu, vật tư tiêu hao phục vụ giảng dạy ngành Công nghệ Kỹ thuật ô tô", "Trường Đại học Quy Nhơn"],
  ["Mua sắm vật tư tiêu hao, hoá chất vận hành 06 trạm quan trắc", "Trung tâm Quan trắc tài nguyên và môi trường"],
  ["Mua sắm vật tư tiêu hao để bảo dưỡng hệ thống thiết bị CNS", "Cảng hàng không Phù Cát"],
  ["Mua hoá chất và vật tư tiêu hao thực hiện nhiệm vụ", "Trung tâm Thông tin Ứng dụng Khoa học và Công nghệ"],
]) {
  test(`loại đúng gói ngoài phạm vi: ${title}`, () => {
    const result = classifyMedicalTender({ bidName: [title], investorName: investor });
    assert.equal(result.accepted, false);
    assert.match(result.reason, /excluded|insufficient/);
  });
}

test("không dùng tên bệnh viện làm điều kiện duy nhất", () => {
  assert.equal(isMedicalTender({
    bidName: ["Mua sắm hàng hóa phục vụ hoạt động năm 2026"],
    investorName: hospital,
  }), false);
});

test("chuẩn hóa mã TBMT có hậu tố -00", () => {
  assert.equal(canonicalNotifyNo("IB2600349751-00"), "IB2600349751");
});

for (const [notifyNo, name, category] of [
  ["IB2600615954","Mua sắm chiếu, nệm, đồ vải tại Trung tâm Y tế An Nhơn","Vật tư & hóa chất"],
  ["IB2600616804","Mua sắm, lắp đặt trang thiết bị","Thiết bị y tế"],
  ["IB2600394945","Mua sắm chiếu, nệm, đồ vải phục vụ khám chữa bệnh","Vật tư & hóa chất"],
  ...["IB2500358338","IB2600022902"].map(id => [id,"Mua sắm trang thiết bị đào tạo ngành Điều dưỡng, Dược và Kỹ thuật Xét nghiệm Y học","Thiết bị y tế"]),
]) test(`phạm vi hàng hóa lâm sàng công khai: ${notifyNo}`, () => {
  assert.equal(classifyMedicalTender({notifyNo: notifyNo + "-00", name}).category, category);
});
test("chỉ nhận gói tên chung nếu có hàng hóa lâm sàng", () => {
  const item = { name: "Mua sắm lắp đặt trang thiết bị", investorName: hospital };
  assert.equal(classifyMedicalTender({...item, goodsNames:["Máy in", "Bàn ghế"]}).accepted, false);
  assert.equal(classifyMedicalTender({...item, goodsNames:["Hệ thống mô phỏng đỡ đẻ"]}).accepted, true);
});

for (const [notifyNo, name] of [
  ["IB2600388994","Mua sắm trang phục y tế và đồ vải"],
  ["IB2600384423","Cung ứng đồ vải chuyên môn"],
  ["IB2600237961","Mua sắm trang phục bảo hộ lao động cho viên chức, quần áo người bệnh và đồ vải phục vụ chuyên môn"],
]) test(`đồ vải lâm sàng đã xác minh: ${notifyNo}`, () => {
  assert.equal(classifyMedicalTender({notifyNo,name,investorName:hospital}).category,"Vật tư & hóa chất");
  assert.equal(classifyMedicalTender({name:"Mua trang phục bảo hộ lao động cho nhân viên",investorName:hospital}).accepted,false);
});
