const STORAGE_KEY = "nk_attac_chakki_coupons_v1";

let coupons = [];
let currentRedeemCoupon = null;
let selectedIds = new Set();
let specialView = null;
let printTheme = "current";

function loadCoupons() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    coupons = [];
    return;
  }
  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) {
      coupons = parsed.map(normalizeCoupon);
    } else {
      coupons = [];
    }
  } catch {
    coupons = [];
  }
}

function normalizeCoupon(raw) {
  const createdAt = raw.createdAt || new Date().toISOString();
  const id = raw.id || createdAt + "-" + Math.random().toString(36).slice(2, 10);
  const code = String(raw.code || "").trim();
  let discountType = raw.discountType === "fixed" ? "fixed" : raw.discountType === "percent" ? "percent" : raw.discountType === "percentage" ? "percent" : "percent";
  const discountValue = Number(raw.discountValue || raw.discount || 0) || 0;
  let minPurchase = raw.minPurchase;
  if (minPurchase === "" || minPurchase === undefined) {
    minPurchase = null;
  } else {
    const v = Number(minPurchase);
    minPurchase = Number.isNaN(v) ? null : v;
  }
  const expiryDate = raw.expiryDate || null;
  const redeemedAt = raw.redeemedAt || null;
  const customerName = raw.customerName || "";
  const customerPhone = raw.customerPhone || "";
  const parsedUsageLimit = Number(raw.usageLimit);
  const usageLimit = !Number.isNaN(parsedUsageLimit) && parsedUsageLimit > 0 ? parsedUsageLimit : 1;
  const parsedUsedCount = Number(raw.usedCount);
  const usedCount = !Number.isNaN(parsedUsedCount) && parsedUsedCount >= 0 ? parsedUsedCount : redeemedAt ? 1 : 0;
  return {
    id,
    code,
    discountType,
    discountValue,
    minPurchase,
    expiryDate,
    createdAt,
    redeemedAt,
    customerName,
    customerPhone,
    usageLimit,
    usedCount
  };
}

function saveCoupons() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(coupons));
}

function generateCode() {
  const prefix = "NK";
  const part = Date.now().toString(36).toUpperCase();
  const random = Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0");
  return prefix + "-" + part.slice(-5) + random;
}

function formatMoney(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  const n = Number(value);
  if (Number.isNaN(n)) {
    return "-";
  }
  return "₹" + n.toFixed(2);
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    return "-";
  }
  return d.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatDateOnly(value) {
  if (!value) {
    return "-";
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    return "-";
  }
  return d.toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit"
  });
}

function isExpired(coupon) {
  if (!coupon.expiryDate) {
    return false;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(coupon.expiryDate);
  expiry.setHours(23, 59, 59, 999);
  return expiry.getTime() < today.getTime();
}

function getStatus(coupon) {
  const expired = isExpired(coupon);
  if (coupon.usedCount >= coupon.usageLimit) {
    return { label: "Used Up", kind: "bad" };
  }
  if (expired) {
    return { label: "Expired", kind: "bad" };
  }
  if (coupon.usedCount > 0 || coupon.redeemedAt) {
    return { label: "Redeemed", kind: "ok" };
  }
  return { label: "Not Redeemed", kind: "warn" };
}

function filterAndSort() {
  const statusFilter = document.getElementById("statusFilter").value;
  const searchTerm = document.getElementById("searchInput").value.trim().toLowerCase();
  const sortBy = document.getElementById("sortBy").value;
  let list = coupons.slice();
  if (statusFilter !== "all") {
    list = list.filter(c => {
      const status = getStatus(c).label;
      if (statusFilter === "not_redeemed") {
        return status === "Not Redeemed";
      }
      if (statusFilter === "redeemed") {
        return status === "Redeemed";
      }
      if (statusFilter === "expired") {
        return status === "Expired";
      }
      return true;
    });
  }
  if (searchTerm) {
    list = list.filter(c => {
      const code = (c.code || "").toLowerCase();
      const name = (c.customerName || "").toLowerCase();
      const phone = (c.customerPhone || "").toLowerCase();
      return code.includes(searchTerm) || name.includes(searchTerm) || phone.includes(searchTerm);
    });
  }
  if (specialView === "high_discount") {
    list = list.filter(c => {
      if (c.discountType === "percent") {
        return c.discountValue >= 20;
      }
      return c.discountValue >= 50;
    });
  } else if (specialView === "expiring_soon") {
    const now = new Date();
    const soon = new Date();
    soon.setDate(soon.getDate() + 7);
    list = list.filter(c => {
      if (!c.expiryDate) {
        return false;
      }
      const d = new Date(c.expiryDate);
      return d.getTime() >= now.getTime() && d.getTime() <= soon.getTime();
    });
  } else if (specialView === "active") {
    list = list.filter(c => !isExpired(c) && c.usedCount < c.usageLimit);
  }
  list.sort((a, b) => {
    if (sortBy === "created_desc" || sortBy === "created_asc") {
      const av = new Date(a.createdAt).getTime();
      const bv = new Date(b.createdAt).getTime();
      return sortBy === "created_asc" ? av - bv : bv - av;
    }
    if (sortBy === "discount_desc" || sortBy === "discount_asc") {
      const av = Number(a.discountValue) || 0;
      const bv = Number(b.discountValue) || 0;
      return sortBy === "discount_asc" ? av - bv : bv - av;
    }
    if (sortBy === "expiry_asc") {
      const av = a.expiryDate ? new Date(a.expiryDate).getTime() : Infinity;
      const bv = b.expiryDate ? new Date(b.expiryDate).getTime() : Infinity;
      return av - bv;
    }
    return 0;
  });
  return list;
}

function renderCoupons() {
  const tbody = document.getElementById("couponsTbody");
  const empty = document.getElementById("emptyState");
  tbody.innerHTML = "";
  const list = filterAndSort();
  if (!list.length) {
    empty.style.display = "block";
    const selectAll = document.getElementById("selectAllCheckbox");
    if (selectAll) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
    }
    return;
  }
  empty.style.display = "none";
  list.forEach(coupon => {
    const row = document.createElement("tr");
    row.classList.add("row");
    if (isExpired(coupon)) {
      row.classList.add("expired");
    }
    const selectCell = document.createElement("td");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "row-select";
    checkbox.dataset.id = coupon.id;
    checkbox.checked = selectedIds.has(coupon.id);
    selectCell.appendChild(checkbox);
    row.appendChild(selectCell);
    const codeCell = document.createElement("td");
    codeCell.textContent = coupon.code;
    row.appendChild(codeCell);
    const discountCell = document.createElement("td");
    discountCell.textContent = coupon.discountType === "percent" ? coupon.discountValue + "%" : formatMoney(coupon.discountValue);
    row.appendChild(discountCell);
    const minCell = document.createElement("td");
    minCell.textContent = coupon.minPurchase ? formatMoney(coupon.minPurchase) : "-";
    row.appendChild(minCell);
    const expiryCell = document.createElement("td");
    expiryCell.textContent = coupon.expiryDate ? formatDateOnly(coupon.expiryDate) : "-";
    row.appendChild(expiryCell);
    const statusCell = document.createElement("td");
    const statusInfo = getStatus(coupon);
    const span = document.createElement("span");
    span.className = "status-pill " + (statusInfo.kind === "ok" ? "ok" : statusInfo.kind === "bad" ? "bad" : "warn");
    span.textContent = statusInfo.label;
    statusCell.appendChild(span);
    row.appendChild(statusCell);
    const usageCell = document.createElement("td");
    usageCell.textContent = coupon.usedCount + " / " + coupon.usageLimit;
    row.appendChild(usageCell);
    const customerCell = document.createElement("td");
    customerCell.textContent = coupon.customerName || "-";
    row.appendChild(customerCell);
    const redeemedCell = document.createElement("td");
    redeemedCell.textContent = coupon.redeemedAt ? formatDateTime(coupon.redeemedAt) : "-";
    row.appendChild(redeemedCell);
    const actionsCell = document.createElement("td");
    const wrap = document.createElement("div");
    wrap.className = "row-actions";
    const redeemBtn = document.createElement("button");
    redeemBtn.type = "button";
    redeemBtn.className = "btn btn-primary btn-small redeem-btn";
    redeemBtn.textContent = "Redeem";
    redeemBtn.dataset.id = coupon.id;
    if (coupon.usedCount >= coupon.usageLimit || isExpired(coupon)) {
      redeemBtn.disabled = true;
    }
    const printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "btn btn-secondary btn-small print-btn";
    printBtn.textContent = "Print";
    printBtn.dataset.id = coupon.id;
    wrap.appendChild(redeemBtn);
    wrap.appendChild(printBtn);
    actionsCell.appendChild(wrap);
    row.appendChild(actionsCell);
    tbody.appendChild(row);
  });
  const selectAll = document.getElementById("selectAllCheckbox");
  if (selectAll) {
    if (!list.length) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
    } else {
      const allSelected = list.every(c => selectedIds.has(c.id));
      const anySelected = list.some(c => selectedIds.has(c.id));
      selectAll.checked = allSelected;
      selectAll.indeterminate = anySelected && !allSelected;
    }
  }
}

function readNumber(input) {
  const value = input.value.trim();
  if (!value) {
    return null;
  }
  const n = Number(value);
  if (Number.isNaN(n) || n < 0) {
    return null;
  }
  return n;
}

function handleCreate(event) {
  event.preventDefault();
  const codeInput = document.getElementById("couponCode");
  const typeSelect = document.getElementById("discountType");
  const valueInput = document.getElementById("discountValue");
  const minPurchaseInput = document.getElementById("minPurchase");
  const expiryInput = document.getElementById("expiryDate");
  const usageLimitInput = document.getElementById("usageLimit");
  const printAfter = document.getElementById("printAfterCreate").checked;
  let code = codeInput.value.trim();
  if (!code) {
    code = generateCode();
  }
  const discountType = typeSelect.value === "fixed" ? "fixed" : "percent";
  const discountValue = Number(valueInput.value);
  if (!discountValue || discountValue <= 0) {
    alert("Enter a valid discount value.");
    return;
  }
  if (discountType === "percent" && discountValue > 100) {
    alert("Percentage discount cannot be more than 100.");
    return;
  }
  const minPurchase = readNumber(minPurchaseInput);
  let expiryDate = expiryInput.value || null;
  if (expiryDate) {
    const d = new Date(expiryDate);
    if (Number.isNaN(d.getTime())) {
      alert("Enter a valid expiry date.");
      return;
    }
    expiryDate = d.toISOString();
  }
  let usageLimit = 1;
  if (usageLimitInput && usageLimitInput.value.trim()) {
    const parsed = Number(usageLimitInput.value.trim());
    if (Number.isNaN(parsed) || parsed <= 0) {
      alert("Enter a valid max usage (minimum 1).");
      return;
    }
    usageLimit = parsed;
  }
  const now = new Date().toISOString();
  const coupon = {
    id: now + "-" + Math.random().toString(36).slice(2, 10),
    code,
    discountType,
    discountValue,
    minPurchase,
    expiryDate,
    createdAt: now,
    redeemedAt: null,
    customerName: "",
    customerPhone: "",
    usageLimit,
    usedCount: 0
  };
  coupons.push(coupon);
  saveCoupons();
  renderCoupons();
  codeInput.value = "";
  valueInput.value = "";
  minPurchaseInput.value = "";
  expiryInput.value = "";
  if (usageLimitInput) {
    usageLimitInput.value = "";
  }
  if (printAfter) {
    printCoupon(coupon);
  }
}

function openRedeem(id) {
  const coupon = coupons.find(c => c.id === id);
  if (!coupon) {
    return;
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    alert("This coupon has reached its maximum usage.");
    return;
  }
  if (isExpired(coupon)) {
    alert("This coupon is expired and cannot be redeemed.");
    return;
  }
  currentRedeemCoupon = coupon;
  document.getElementById("redeemCouponId").value = coupon.id;
  document.getElementById("purchaseAmount").value = "";
  document.getElementById("customerName").value = "";
  document.getElementById("customerPhone").value = "";
  document.getElementById("redeemPreview").textContent = "";
  const modal = document.getElementById("redeemModal");
  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
}

function closeRedeem() {
  currentRedeemCoupon = null;
  const modal = document.getElementById("redeemModal");
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
}

function updateRedeemPreview() {
  const preview = document.getElementById("redeemPreview");
  if (!currentRedeemCoupon) {
    preview.textContent = "";
    return;
  }
  const purchaseInput = document.getElementById("purchaseAmount");
  const value = readNumber(purchaseInput);
  if (value === null) {
    preview.textContent = "Enter purchase amount to preview discount.";
    return;
  }
  if (currentRedeemCoupon.minPurchase && value < currentRedeemCoupon.minPurchase) {
    preview.textContent = "Purchase does not meet minimum " + formatMoney(currentRedeemCoupon.minPurchase) + ".";
    return;
  }
  let discount = 0;
  if (currentRedeemCoupon.discountType === "percent") {
    discount = value * currentRedeemCoupon.discountValue / 100;
  } else {
    discount = currentRedeemCoupon.discountValue;
  }
  if (discount > value) {
    discount = value;
  }
  const finalAmount = value - discount;
  const remainingUsesAfter = Math.max(currentRedeemCoupon.usageLimit - currentRedeemCoupon.usedCount - 1, 0);
  preview.textContent = "Discount: " + formatMoney(discount) + " | Final amount: " + formatMoney(finalAmount) + " | Remaining uses after redeem: " + remainingUsesAfter;
}

function handleRedeemSubmit(event) {
  event.preventDefault();
  if (!currentRedeemCoupon) {
    return;
  }
  const purchaseInput = document.getElementById("purchaseAmount");
  const nameInput = document.getElementById("customerName");
  const phoneInput = document.getElementById("customerPhone");
  const purchaseValue = readNumber(purchaseInput);
  if (purchaseValue === null || purchaseValue === 0) {
    alert("Enter a valid purchase amount.");
    return;
  }
  if (currentRedeemCoupon.minPurchase && purchaseValue < currentRedeemCoupon.minPurchase) {
    alert("Purchase amount does not meet the minimum required for this coupon.");
    return;
  }
  const idx = coupons.findIndex(c => c.id === currentRedeemCoupon.id);
  if (idx === -1) {
    return;
  }
  const now = new Date().toISOString();
  const updated = {
    ...currentRedeemCoupon,
    redeemedAt: now,
    usedCount: (currentRedeemCoupon.usedCount || 0) + 1,
    customerName: nameInput.value.trim(),
    customerPhone: phoneInput.value.trim()
  };
  coupons[idx] = updated;
  saveCoupons();
  renderCoupons();
  closeRedeem();
}

function printCoupon(coupon) {
  const template = document.getElementById("printTemplate");
  if (!template) {
    return;
  }
  const node = template.content.cloneNode(true);
  node.querySelector('[data-field="code"]').textContent = coupon.code;
  node.querySelector('[data-field="discount"]').textContent = coupon.discountType === "percent" ? coupon.discountValue + "% off" : formatMoney(coupon.discountValue) + " off";
  node.querySelector('[data-field="minPurchase"]').textContent = coupon.minPurchase ? formatMoney(coupon.minPurchase) : "No minimum";
  node.querySelector('[data-field="expiry"]').textContent = coupon.expiryDate ? formatDateOnly(coupon.expiryDate) : "No expiry";
  node.querySelector('[data-field="createdAt"]').textContent = formatDateOnly(coupon.createdAt);
  const wrapper = document.createElement("div");
  wrapper.appendChild(node);
  const w = window.open("", "PRINT", "height=650,width=480");
  if (!w) {
    return;
  }
  const theme = printTheme || "current";
  const styles = getPrintStyles(theme);
  w.document.write("<html><head><title>Coupon " + coupon.code + "</title><style>" + styles + "</style></head><body>" + wrapper.innerHTML + "</body></html>");
  w.document.close();
  w.focus();
  w.print();
}

function getPrintStyles(theme) {
  if (theme === "white") {
    return `
@page { margin: 10mm; }
body {
  margin: 0;
  padding: 0;
  background: #f3f4f6;
  font-family: system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;
}
.print-sheet {
  width: 86mm;
  max-width: 100%;
  margin: 12mm auto;
  padding: 10mm 8mm;
  border-radius: 10px;
  border: 2px dashed #4b5563;
  background: #ffffff;
  color: #111827;
  box-shadow: 0 0 0 1px rgba(15,23,42,.06);
}
.print-header h1 {
  font-size: 16px;
  letter-spacing: .05em;
}
.print-header p {
  margin-top: 4px;
  font-size: 11px;
}
.print-body .row {
  display: flex;
  justify-content: space-between;
  margin: 4px 0;
  font-size: 12px;
}
.print-body .label {
  font-weight: 600;
}
.print-body .value {
  font-weight: 500;
}
.print-footer {
  margin-top: 8px;
  font-size: 10px;
  text-align: right;
  opacity: .8;
}
`;
  }
  if (theme === "black") {
    return `
@page { margin: 10mm; }
body {
  margin: 0;
  padding: 0;
  background: #000000;
  font-family: system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;
}
.print-sheet {
  width: 86mm;
  max-width: 100%;
  margin: 12mm auto;
  padding: 10mm 8mm;
  border-radius: 10px;
  border: 2px dashed #e5e7eb;
  background: #000000;
  color: #f9fafb;
}
.print-header h1 {
  font-size: 16px;
  letter-spacing: .05em;
}
.print-header p {
  margin-top: 4px;
  font-size: 11px;
}
.print-body .row {
  display: flex;
  justify-content: space-between;
  margin: 4px 0;
  font-size: 12px;
}
.print-body .label {
  font-weight: 600;
}
.print-body .value {
  font-weight: 500;
}
.print-footer {
  margin-top: 8px;
  font-size: 10px;
  text-align: right;
  opacity: .8;
}
`;
  }
  return `
@page { margin: 10mm; }
body {
  margin: 0;
  padding: 0;
  background: #020617;
  font-family: system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;
}
.print-sheet {
  width: 86mm;
  max-width: 100%;
  margin: 12mm auto;
  padding: 10mm 8mm;
  border-radius: 10px;
  border: 2px dashed #22c55e;
  background: #020617;
  color: #e5e7eb;
  box-shadow: 0 0 0 1px rgba(15,23,42,.5);
}
.print-header h1 {
  font-size: 16px;
  letter-spacing: .05em;
}
.print-header p {
  margin-top: 4px;
  font-size: 11px;
  color: #a5b4fc;
}
.print-body .row {
  display: flex;
  justify-content: space-between;
  margin: 4px 0;
  font-size: 12px;
}
.print-body .label {
  font-weight: 600;
  color: #9ca3af;
}
.print-body .value {
  font-weight: 500;
}
.print-footer {
  margin-top: 8px;
  font-size: 10px;
  text-align: right;
  color: #9ca3af;
}
`;
}

function exportCsv() {
  if (!coupons.length) {
    alert("No coupons to export.");
    return;
  }
  const rows = [];
  rows.push([
    "Code",
    "DiscountType",
    "DiscountValue",
    "MinimumPurchase",
    "ExpiryDate",
    "UsageLimit",
    "UsedCount",
    "Status",
    "CustomerName",
    "CustomerPhone",
    "CreatedAt",
    "RedeemedAt"
  ]);
  coupons.forEach(coupon => {
    rows.push([
      coupon.code,
      coupon.discountType,
      coupon.discountValue,
      coupon.minPurchase != null ? coupon.minPurchase : "",
      coupon.expiryDate ? formatDateOnly(coupon.expiryDate) : "",
      coupon.usageLimit,
      coupon.usedCount,
      getStatus(coupon).label,
      coupon.customerName || "",
      coupon.customerPhone || "",
      formatDateTime(coupon.createdAt),
      coupon.redeemedAt ? formatDateTime(coupon.redeemedAt) : ""
    ]);
  });
  const csvContent = rows
    .map(row =>
      row
        .map(value => {
          if (value === null || value === undefined) {
            return "";
          }
          const s = String(value);
          if (s.includes(",") || s.includes('"') || s.includes("\n")) {
            return '"' + s.replace(/"/g, '""') + '"';
          }
          return s;
        })
        .join(",")
    )
    .join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "coupons.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function backupJson() {
  if (!coupons.length) {
    alert("No coupons to backup.");
    return;
  }
  const blob = new Blob([JSON.stringify(coupons, null, 2)], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "coupons-backup.json";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function restoreJson() {
  const text = prompt("Paste coupons JSON to restore. Existing coupons will be replaced.");
  if (!text) {
    return;
  }
  try {
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      alert("Invalid JSON format.");
      return;
    }
    coupons = parsed.map(normalizeCoupon);
    selectedIds = new Set();
    saveCoupons();
    renderCoupons();
  } catch {
    alert("Failed to parse JSON.");
  }
}

function clearExpired() {
  const before = coupons.length;
  coupons = coupons.filter(c => !isExpired(c));
  if (coupons.length !== before) {
    selectedIds = new Set();
    saveCoupons();
    renderCoupons();
  }
}

function clearRedeemed() {
  const before = coupons.length;
  coupons = coupons.filter(c => c.usedCount < c.usageLimit);
  if (coupons.length !== before) {
    selectedIds = new Set();
    saveCoupons();
    renderCoupons();
  }
}

function bulkDeleteSelected() {
  if (!selectedIds.size) {
    alert("No coupons selected.");
    return;
  }
  if (!confirm("Delete selected coupons? This cannot be undone.")) {
    return;
  }
  const idsToDelete = new Set(selectedIds);
  const before = coupons.length;
  coupons = coupons.filter(c => !idsToDelete.has(c.id));
  selectedIds = new Set();
  if (coupons.length !== before) {
    saveCoupons();
    renderCoupons();
  }
}

function handleTableClick(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }
  if (target.classList.contains("row-select")) {
    const id = target.dataset.id;
    if (id) {
      if (target.checked) {
        selectedIds.add(id);
      } else {
        selectedIds.delete(id);
      }
      const list = filterAndSort();
      const selectAll = document.getElementById("selectAllCheckbox");
      if (selectAll) {
        if (!list.length) {
          selectAll.checked = false;
          selectAll.indeterminate = false;
        } else {
          const allSelected = list.every(c => selectedIds.has(c.id));
          const anySelected = list.some(c => selectedIds.has(c.id));
          selectAll.checked = allSelected;
          selectAll.indeterminate = anySelected && !allSelected;
        }
      }
    }
    return;
  }
  if (target.classList.contains("redeem-btn")) {
    const id = target.dataset.id;
    if (id) {
      openRedeem(id);
    }
  }
  if (target.classList.contains("print-btn")) {
    const id = target.dataset.id;
    if (id) {
      const coupon = coupons.find(c => c.id === id);
      if (coupon) {
        printCoupon(coupon);
      }
    }
  }
}

function setupEventListeners() {
  document.getElementById("createCouponForm").addEventListener("submit", handleCreate);
  document.getElementById("generateCodeBtn").addEventListener("click", () => {
    document.getElementById("couponCode").value = generateCode();
  });
  document.getElementById("statusFilter").addEventListener("change", renderCoupons);
  document.getElementById("searchInput").addEventListener("input", renderCoupons);
  document.getElementById("sortBy").addEventListener("change", renderCoupons);
  document.getElementById("clearFiltersBtn").addEventListener("click", () => {
    document.getElementById("searchInput").value = "";
    document.getElementById("statusFilter").value = "all";
    document.getElementById("sortBy").value = "created_desc";
    renderCoupons();
  });
  document.getElementById("clearExpiredBtn").addEventListener("click", clearExpired);
  document.getElementById("clearRedeemedBtn").addEventListener("click", clearRedeemed);
  document.getElementById("bulkDeleteBtn").addEventListener("click", bulkDeleteSelected);
  document.getElementById("couponsTbody").addEventListener("click", handleTableClick);
  document.getElementById("selectAllCheckbox").addEventListener("change", event => {
    const checked = event.target.checked;
    const list = filterAndSort();
    if (checked) {
      list.forEach(c => selectedIds.add(c.id));
    } else {
      list.forEach(c => selectedIds.delete(c.id));
    }
    renderCoupons();
  });
  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
  document.getElementById("backupJsonBtn").addEventListener("click", backupJson);
  document.getElementById("restoreJsonBtn").addEventListener("click", restoreJson);
  const printThemeSelect = document.getElementById("printTheme");
  if (printThemeSelect) {
    printTheme = printThemeSelect.value;
    printThemeSelect.addEventListener("change", () => {
      printTheme = printThemeSelect.value;
    });
  }
  document.getElementById("viewHighDiscountBtn").addEventListener("click", () => {
    if (specialView === "high_discount") {
      specialView = null;
    } else {
      specialView = "high_discount";
    }
    updateQuickFilterButtons();
    renderCoupons();
  });
  document.getElementById("viewExpiringSoonBtn").addEventListener("click", () => {
    if (specialView === "expiring_soon") {
      specialView = null;
    } else {
      specialView = "expiring_soon";
    }
    updateQuickFilterButtons();
    renderCoupons();
  });
  document.getElementById("viewActiveBtn").addEventListener("click", () => {
    if (specialView === "active") {
      specialView = null;
    } else {
      specialView = "active";
    }
    updateQuickFilterButtons();
    renderCoupons();
  });
  document.getElementById("purchaseAmount").addEventListener("input", updateRedeemPreview);
  document.getElementById("redeemForm").addEventListener("submit", handleRedeemSubmit);
  document.getElementById("closeRedeemModal").addEventListener("click", closeRedeem);
}

function updateQuickFilterButtons() {
  const high = document.getElementById("viewHighDiscountBtn");
  const soon = document.getElementById("viewExpiringSoonBtn");
  const active = document.getElementById("viewActiveBtn");
  if (high) {
    high.classList.toggle("active", specialView === "high_discount");
  }
  if (soon) {
    soon.classList.toggle("active", specialView === "expiring_soon");
  }
  if (active) {
    active.classList.toggle("active", specialView === "active");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadCoupons();
  setupEventListeners();
  renderCoupons();
});
