const STORAGE_KEY = "nk_coupons_v1"
const brandName = "N.K. ATTA CHAKKI AND GROCERY STORE"
const els = {}
let coupons = []
let view = { search: "", status: "all", sortBy: "created_desc" }

function $(id) { return document.getElementById(id) }
function fmtCurrency(n) { if (n == null || n === "") return "—"; return `₹${Number(n).toFixed(2)}` }
function fmtPercent(n) { if (n == null || n === "") return "—"; return `${Number(n)}%` }
function fmtDate(d) { if (!d) return "—"; const dd = new Date(d); return dd.toLocaleString() }
function todayISO() { const d = new Date(); d.setSeconds(0,0); return d.toISOString() }
function parseDateInput(v) { if (!v) return null; const d = new Date(v); if (isNaN(d.getTime())) return null; return d.toISOString() }
function uuid() { return Math.random().toString(36).slice(2) + Date.now().toString(36) }
function generateCode() { return `NK-${new Date().toISOString().slice(0,10).replace(/-/g,"")}-${Math.random().toString(36).toUpperCase().slice(2,7)}` }
function loadCoupons() { try { const raw = localStorage.getItem(STORAGE_KEY); coupons = raw ? JSON.parse(raw) : [] } catch { coupons = [] } }
function saveCoupons() { localStorage.setItem(STORAGE_KEY, JSON.stringify(coupons)) }
function isExpired(c) { if (!c.expiry) return false; return Date.now() > new Date(c.expiry).getTime() && !c.redeemed }
function statusOf(c) { if (c.redeemed) return "Redeemed"; if (isExpired(c)) return "Expired"; return "Not Redeemed" }
function discountLabel(c) { return c.discountType === "percent" ? fmtPercent(c.discountValue) : fmtCurrency(c.discountValue) }
function minPurchaseLabel(c) { return c.minPurchase ? fmtCurrency(c.minPurchase) : "—" }

function initEls() {
  els.createForm = $("createCouponForm")
  els.code = $("couponCode")
  els.generateCodeBtn = $("generateCodeBtn")
  els.discountType = $("discountType")
  els.discountValue = $("discountValue")
  els.minPurchase = $("minPurchase")
  els.expiryDate = $("expiryDate")
  els.printAfterCreate = $("printAfterCreate")
  els.tableBody = $("couponsTbody")
  els.emptyState = $("emptyState")
  els.search = $("searchInput")
  els.statusFilter = $("statusFilter")
  els.sortBy = $("sortBy")
  els.clearFiltersBtn = $("clearFiltersBtn")
  els.exportCsvBtn = $("exportCsvBtn")
  els.redeemModal = $("redeemModal")
  els.closeRedeemModal = $("closeRedeemModal")
  els.redeemForm = $("redeemForm")
  els.redeemCouponId = $("redeemCouponId")
  els.customerName = $("customerName")
  els.customerPhone = $("customerPhone")
}

function bindEvents() {
  els.generateCodeBtn.addEventListener("click", () => { els.code.value = generateCode() })
  els.createForm.addEventListener("submit", onCreate)
  els.search.addEventListener("input", () => { view.search = els.search.value.trim().toLowerCase(); render() })
  els.statusFilter.addEventListener("change", () => { view.status = els.statusFilter.value; render() })
  els.sortBy.addEventListener("change", () => { view.sortBy = els.sortBy.value; render() })
  els.clearFiltersBtn.addEventListener("click", () => { view = { search: "", status: "all", sortBy: "created_desc" }; els.search.value=""; els.statusFilter.value="all"; els.sortBy.value="created_desc"; render() })
  els.exportCsvBtn.addEventListener("click", exportCsv)
  els.closeRedeemModal.addEventListener("click", closeRedeemModal)
  els.redeemForm.addEventListener("submit", onRedeemSubmit)
}

function onCreate(e) {
  e.preventDefault()
  const discountType = els.discountType.value
  const discountValue = parseFloat(els.discountValue.value)
  if (isNaN(discountValue) || discountValue <= 0) return
  const minPurchase = els.minPurchase.value ? parseFloat(els.minPurchase.value) : null
  const expiry = parseDateInput(els.expiryDate.value)
  let code = els.code.value.trim().toUpperCase()
  if (!code) code = generateCode()
  if (coupons.some(c => c.code === code)) code = `${code}-${Math.random().toString(36).slice(2,4).toUpperCase()}`
  const c = {
    id: uuid(),
    code,
    discountType,
    discountValue,
    minPurchase,
    expiry,
    redeemed: false,
    redeemedAt: null,
    customerName: null,
    customerPhone: null,
    createdAt: todayISO()
  }
  coupons.unshift(c)
  saveCoupons()
  els.createForm.reset()
  render()
  if (els.printAfterCreate.checked) printCoupon(c)
}

function openRedeemModal(id) {
  els.redeemCouponId.value = id
  els.customerName.value = ""
  els.customerPhone.value = ""
  els.redeemModal.classList.add("show")
  els.redeemModal.setAttribute("aria-hidden","false")
}
function closeRedeemModal() {
  els.redeemModal.classList.remove("show")
  els.redeemModal.setAttribute("aria-hidden","true")
}
function onRedeemSubmit(e) {
  e.preventDefault()
  const id = els.redeemCouponId.value
  const idx = coupons.findIndex(c => c.id === id)
  if (idx === -1) return closeRedeemModal()
  const c = coupons[idx]
  c.redeemed = true
  c.redeemedAt = todayISO()
  c.customerName = els.customerName.value.trim() || null
  c.customerPhone = els.customerPhone.value.trim() || null
  saveCoupons()
  render()
  closeRedeemModal()
}

function render() {
  let list = coupons.slice()
  if (view.search) list = list.filter(c => c.code.toLowerCase().includes(view.search))
  if (view.status !== "all") {
    if (view.status === "redeemed") list = list.filter(c => c.redeemed)
    if (view.status === "not_redeemed") list = list.filter(c => !c.redeemed && !isExpired(c))
    if (view.status === "expired") list = list.filter(c => isExpired(c))
  }
  if (view.sortBy === "created_desc") list.sort((a,b)=> new Date(b.createdAt)-new Date(a.createdAt))
  if (view.sortBy === "created_asc") list.sort((a,b)=> new Date(a.createdAt)-new Date(b.createdAt))
  if (view.sortBy === "discount_desc") list.sort((a,b)=> Number(b.discountValue)-Number(a.discountValue))
  if (view.sortBy === "discount_asc") list.sort((a,b)=> Number(a.discountValue)-Number(b.discountValue))
  if (view.sortBy === "expiry_asc") list.sort((a,b)=> (a.expiry?new Date(a.expiry):Infinity) - (b.expiry?new Date(b.expiry):Infinity))
  els.tableBody.innerHTML = ""
  els.emptyState.style.display = list.length ? "none" : "block"
  list.forEach(c => {
    const tr = document.createElement("tr")
    tr.className = "row" + (isExpired(c) ? " expired" : "")
    const status = statusOf(c)
    const statusClass = status === "Redeemed" ? "ok" : status === "Expired" ? "bad" : "warn"
    const customer = c.customerName || c.customerPhone || "—"
    tr.innerHTML = `
      <td>${c.code}</td>
      <td>${discountLabel(c)}</td>
      <td>${minPurchaseLabel(c)}</td>
      <td>${c.expiry ? new Date(c.expiry).toLocaleDateString() : "—"}</td>
      <td><span class="status-pill ${statusClass}">${status}</span></td>
      <td>${customer}</td>
      <td>${fmtDate(c.redeemedAt)}</td>
      <td>
        <div class="row-actions">
          <button class="btn tertiary" data-action="print" data-id="${c.id}">Print</button>
          <button class="btn primary" data-action="redeem" data-id="${c.id}" ${c.redeemed || isExpired(c) ? "disabled" : ""}>Redeem</button>
        </div>
      </td>
    `
    els.tableBody.appendChild(tr)
  })
  Array.from(els.tableBody.querySelectorAll("button[data-action]")).forEach(btn=>{
    const id = btn.getAttribute("data-id")
    const action = btn.getAttribute("data-action")
    if (action === "redeem") btn.addEventListener("click", ()=> openRedeemModal(id))
    if (action === "print") btn.addEventListener("click", ()=> {
      const c = coupons.find(x=>x.id===id)
      if (c) printCoupon(c)
    })
  })
}

function printCoupon(coupon) {
  const tpl = document.getElementById("printTemplate")
  const node = tpl.content.cloneNode(true)
  node.querySelector('[data-field="code"]').textContent = coupon.code
  node.querySelector('[data-field="discount"]').textContent = discountLabel(coupon)
  node.querySelector('[data-field="minPurchase"]').textContent = minPurchaseLabel(coupon)
  node.querySelector('[data-field="expiry"]').textContent = coupon.expiry ? new Date(coupon.expiry).toLocaleDateString() : "—"
  node.querySelector('[data-field="createdAt"]').textContent = new Date(coupon.createdAt).toLocaleString()
  const w = window.open("", "_blank", "noopener,noreferrer")
  if (!w) return
  const styles = `
    <style>
      body { font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial; color: #111; }
      .print-sheet { width: 660px; padding: 1rem; margin: 0 auto; }
      .print-header { text-align: center; margin-bottom: 1rem; }
      .print-header h1 { font-size: 1.4rem; margin: 0; }
      .print-body .row { display: grid; grid-template-columns: 180px 1fr; gap: .5rem; margin: .35rem 0 }
      .label { font-weight: 600 }
      .print-footer { margin-top: .75rem; text-align: right; }
      .badge { display:inline-block; border:1px dashed #333; padding:.25rem .5rem; }
    </style>
  `
  w.document.write(`
    <html>
      <head><title>${brandName} — Coupon ${coupon.code}</title>${styles}</head>
      <body>
        <div class="print-sheet">
          <div class="print-header">
            <h1>${brandName}</h1>
            <p><span class="badge">Valid only at the store</span></p>
          </div>
          <div class="print-body">
            <div class="row"><div class="label">Coupon Code</div><div class="value">${coupon.code}</div></div>
            <div class="row"><div class="label">Discount</div><div class="value">${discountLabel(coupon)}</div></div>
            <div class="row"><div class="label">Minimum Purchase</div><div class="value">${minPurchaseLabel(coupon)}</div></div>
            <div class="row"><div class="label">Expiry</div><div class="value">${coupon.expiry ? new Date(coupon.expiry).toLocaleDateString() : "—"}</div></div>
            <div class="row"><div class="label">Issued</div><div class="value">${new Date(coupon.createdAt).toLocaleString()}</div></div>
          </div>
        </div>
        <script>window.onload=function(){window.print(); setTimeout(()=>window.close(), 300)}</script>
      </body>
    </html>
  `)
  w.document.close()
}

function exportCsv() {
  const headers = ["code","discount_type","discount_value","min_purchase","expiry","status","customer_name","customer_phone","redeemed_at","created_at"]
  const rows = coupons.map(c => [
    c.code,
    c.discountType,
    c.discountValue,
    c.minPurchase ?? "",
    c.expiry ? new Date(c.expiry).toLocaleDateString() : "",
    statusOf(c),
    c.customerName ?? "",
    c.customerPhone ?? "",
    c.redeemedAt ? new Date(c.redeemedAt).toLocaleString() : "",
    new Date(c.createdAt).toLocaleString()
  ])
  const csv = [headers, ...rows].map(r => r.map(v => {
    const s = String(v)
    if (s.includes(",") || s.includes("\"") || s.includes("\n")) return `"${s.replace(/"/g,'""')}"`
    return s
  }).join(",")).join("\n")
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `coupons_${new Date().toISOString().slice(0,10)}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function main() {
  initEls()
  bindEvents()
  loadCoupons()
  render()
}
document.addEventListener("DOMContentLoaded", main)
