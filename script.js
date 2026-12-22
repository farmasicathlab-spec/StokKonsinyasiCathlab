const LOCATIONS = ['Depo', 'Gudang', 'Cath 1', 'Cath 2', 'Cath 4'];
const DEFAULT_VENDORS = ['Multidaya', 'Revass', 'Nugra Karsera', 'Wego', 'Worchart', 'Tawada', 'Global Ritme Santosa'];
const REASONS = ['Pemakaian tindakan', 'Barang rusak', 'Barang kedaluwarsa', 'Retur vendor', 'Koreksi stok', 'Lainnya'];
const DEFAULT_SETTINGS = { theme: 'system', textSize: 'normal', density: 'comfortable', motion: 'full' };
function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('inventra-settings') || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
const state = { page: 'dashboard', products: [], transactions: [], vendorUsageHistory: [], apps: [], vendors: [...DEFAULT_VENDORS], vendorDirectory: [], doctors: [], usageReports: [], approvals: [], treatments: [], equipmentPackages: [], transferRequests: [], filters: { query: '', location: '', vendor: '', status: '', sort: 'name', direction: 1, page: 1, perPage: 10 }, search: '', appQuery: '', appCategory: '', reportPeriod: 'week', settings: loadSettings() };
function applySettings() {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const theme = state.settings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : state.settings.theme;
  const scales = { small: 0.98, normal: 1.08, large: 1.18, xlarge: 1.28 };
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty('--ui-scale', scales[state.settings.textSize] || 1);
  document.body.classList.toggle('compact-mode', state.settings.density === 'compact');
  document.body.classList.toggle('reduced-motion', state.settings.motion === 'reduced');
}
function saveSettings() {
  try { localStorage.setItem('inventra-settings', JSON.stringify(state.settings)); } catch { /* Storage may be disabled by the browser. */ }
  applySettings();
}
applySettings();
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (state.settings.theme === 'system') applySettings();
});
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCNOfNc5j65FSzYs1eYAveiF7PSnTs0ymA',
  authDomain: 'stokkonsinyasicathlab-4bace.firebaseapp.com',
  projectId: 'stokkonsinyasicathlab-4bace',
  storageBucket: 'stokkonsinyasicathlab-4bace.firebasestorage.app',
  messagingSenderId: '101842104477',
  appId: '1:101842104477:web:52c00f9c224120fbdbe474',
  measurementId: 'G-R0Y01HHDJY'
};
let firestore, firestoreStateRef, firebaseAuth, firebaseReady = false, saveTimer, saveQueue = Promise.resolve();
let saveErrorShown = false, currentUserProfile = null, authCheckVersion = 0, workspaceInitialized = false, workspaceOwnerUid = null, workspaceOwnerRole = null, transferRequestsUnsubscribe = null;
const pendingStockAudit = new Map();
const workspaceRealtimeUnsubscribers = [];
const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = value => new Intl.NumberFormat('id-ID').format(Number(value) || 0);
const dateID = value => value ? new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value + (String(value).length === 10 ? 'T00:00:00' : ''))) : '—';
const dateTime = value => value ? new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '—';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const uid = () => (globalThis.crypto?.randomUUID?.() || `ims-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
const activeProducts = () => state.products.filter(p => !p.archived);
const totalOf = product => LOCATIONS.reduce((sum, loc) => sum + (Number(product.stock?.[loc]) || 0), 0);
function statusOf(product) {
  if (product.expiry && product.expiry < today()) return 'EXPIRED';
  const total = totalOf(product);
  if (total === 0) return 'OUT OF STOCK';
  if (total <= (Number(product.minimum) || 5)) return 'LOW STOCK';
  return 'NORMAL';
}
function badge(product) {
  const status = statusOf(product);
  const classes = { NORMAL: 'badge-normal', 'LOW STOCK': 'badge-low', 'OUT OF STOCK': 'badge-out', EXPIRED: 'badge-expired' };
  return `<span class="badge ${classes[status]}">${status}</span>`;
}
function toast(message, error = false) {
  const el = document.createElement('div'); el.className = `toast${error ? ' error' : ''}`; el.textContent = message; $('#toastStack').append(el); setTimeout(() => el.remove(), 3400);
}
function empty(icon, title, description, action = '') {
  return `<div class="empty-state"><div class="empty-icon">${icon}</div><b>${esc(title)}</b><p>${esc(description)}</p>${action}</div>`;
}
function heading(eyebrow, title, description, action = '') {
  return `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}
function productActions(p) {
  if (currentUserProfile?.role === 'vendor') return '<div class="card-actions"><span class="muted">Akses lihat saja</span></div>';
  return `<div class="card-actions"><button class="btn btn-secondary btn-small" data-action="stock-in" data-id="${p.id}">＋ Tambah</button><button class="btn btn-secondary btn-small" data-action="stock-out" data-id="${p.id}">− Kurangi</button><button class="btn btn-secondary btn-small" data-action="transfer" data-id="${p.id}">⇄ Pindah</button><button class="btn btn-secondary btn-small" data-action="edit" data-id="${p.id}">Edit</button><button class="btn btn-secondary btn-small" title="Arsipkan" data-action="archive" data-id="${p.id}">···</button></div>`;
}
function locationChips(p) {
  return LOCATIONS.filter(loc => (Number(p.stock?.[loc]) || 0) > 0).map(loc => `<span class="location-chip">${loc} · ${fmt(p.stock[loc])}</span>`).join('') || '<span class="location-chip">Belum ada stok</span>';
}
function productCard(p) {
  return `<article class="product-card"><div class="product-card-top"><div class="product-avatar">${esc((p.name || '?').slice(0, 1).toUpperCase())}</div><div class="product-title"><b title="${esc(p.name)}">${esc(p.name)}</b><small>${esc(p.code)} · ${esc(p.vendor || 'Vendor belum diisi')}</small></div></div><div class="product-card-middle"><div><div class="stock-number">${fmt(totalOf(p))} <small>unit total</small></div><small class="muted">Min. ${fmt(p.minimum)} unit</small></div>${badge(p)}</div><div class="product-meta">${locationChips(p)}</div>${p.expiry ? `<div class="muted" style="font-size:9px;margin-bottom:10px">Kedaluwarsa ${dateID(p.expiry)}</div>` : ''}${productActions(p)}</article>`;
}
function visibleProducts() {
  const f = state.filters; let list = activeProducts().filter(p => {
    const haystack = `${p.name} ${p.code} ${p.vendor || ''}`.toLowerCase();
    if (f.query && !haystack.includes(f.query.toLowerCase())) return false;
    if (f.location && !(Number(p.stock?.[f.location]) > 0)) return false;
    if (f.vendor && p.vendor !== f.vendor) return false;
    if (f.status && statusOf(p) !== f.status) return false;
    return true;
  });
  list.sort((a, b) => {
    const key = f.sort; let cmp = key === 'total' ? totalOf(a) - totalOf(b) : key === 'code' ? a.code.localeCompare(b.code, 'id') : a.name.localeCompare(b.name, 'id');
    return cmp * f.direction;
  }); return list;
}
function filterToolbar(includeStatus = true) {
  const f = state.filters;
  return `<div class="toolbar-card"><input class="field-control search-control" data-filter="query" value="${esc(f.query)}" placeholder="⌕  Cari nama atau kode barang..."/><select class="field-control" data-filter="location"><option value="">Semua lokasi</option>${LOCATIONS.map(l => `<option ${f.location === l ? 'selected' : ''}>${l}</option>`).join('')}</select><select class="field-control" data-filter="vendor"><option value="">Semua vendor</option>${state.vendors.map(v => `<option ${f.vendor === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>${includeStatus ? `<select class="field-control" data-filter="status"><option value="">Semua status</option>${['NORMAL', 'LOW STOCK', 'OUT OF STOCK', 'EXPIRED'].map(s => `<option ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}<span class="result-count">${visibleProducts().length} barang</span></div>`;
}
function inventoryPage() {
  const isVendor = currentUserProfile?.role === 'vendor';
  const action = isVendor ? '' : `<button class="btn btn-primary" data-action="add-product">＋ Tambah Barang</button>`;
  const list = visibleProducts();
  const emptyDescription = state.products.length ? 'Coba ubah filter pencarian Anda.' : isVendor ? 'Belum ada dokumen inventori yang dipetakan ke vendorId akun ini. Hubungi Admin untuk verifikasi pemetaan.' : 'Tambahkan barang untuk mulai mengelola inventori.';
  const emptyAction = isVendor ? '' : `<button class="btn btn-primary btn-small" data-action="add-product">＋ Tambah Barang</button>`;
  return `${heading(isVendor ? 'STOK VENDOR' : 'PENGELOLAAN STOK', 'Inventori', isVendor ? 'Lihat inventori vendor Anda. Perubahan stok hanya dapat dilakukan Admin.' : 'Pantau barang, lokasi penyimpanan, dan kondisi stok.', action)}${filterToolbar()}<div class="inventory-grid">${list.length ? list.map(productCard).join('') : empty('▤', isVendor ? 'Belum ada data vendor' : 'Belum ada barang', emptyDescription, emptyAction)}</div>`;
}
function tablePage() {
  const list = visibleProducts(); const pages = Math.max(1, Math.ceil(list.length / state.filters.perPage)); state.filters.page = Math.min(state.filters.page, pages);
  const start = (state.filters.page - 1) * state.filters.perPage; const rows = list.slice(start, start + state.filters.perPage);
  const th = (label, key) => `<th ${key ? `data-sort="${key}"` : ''}>${label}${key === state.filters.sort ? (state.filters.direction === 1 ? ' ↑' : ' ↓') : ''}</th>`;
    const role = currentUserProfile?.role;
   const isVendor = role === 'vendor', isNurse = role === 'nurse';
   const content = rows.map((p, i) => `<tr><td>${start + i + 1}</td><td><span class="table-name">${esc(p.name)}</span><br><span class="table-code">${esc(p.code)}</span></td><td>${esc(p.code)}</td><td>${esc(p.vendor || '—')}</td>${LOCATIONS.map(l => `<td>${fmt(p.stock?.[l])}</td>`).join('')}<td><b>${fmt(totalOf(p))}</b></td><td>${fmt(p.minimum)}</td><td>${badge(p)}</td>${isVendor ? '' : `<td><div class="table-actions">${isNurse ? `<button class="btn btn-secondary btn-small" title="Ajukan pemindahan" data-action="request-transfer" data-id="${esc(p.id)}">Ajukan pindah</button>` : `<button class="btn btn-secondary btn-small" title="Tambah stok" data-action="stock-in" data-id="${esc(p.id)}">＋</button><button class="btn btn-secondary btn-small" title="Kurangi stok" data-action="stock-out" data-id="${esc(p.id)}">−</button><button class="btn btn-secondary btn-small" title="Pindahkan stok" data-action="transfer" data-id="${esc(p.id)}">⇄</button>`}</div></td>`}</tr>`).join('');
   const table = rows.length ? `<div class="table-wrap"><table class="stock-table"><thead><tr>${th('No.')} ${th('Nama Barang','name')} ${th('Kode','code')} ${th('Vendor')} ${LOCATIONS.map(l => th(l)).join('')} ${th('Total','total')} ${th('Min.')} ${th('Status')} ${isVendor ? '' : th('Action')}</tr></thead><tbody>${content}</tbody></table></div>` : empty('▦', isVendor ? 'Belum ada data vendor' : 'Belum ada data stok', isVendor ? 'Belum ada dokumen inventori yang dipetakan ke vendorId akun ini. Hubungi Admin untuk verifikasi pemetaan.' : 'Barang yang ditambahkan akan muncul di tabel ini.');
   const exportButton = isNurse ? '' : `<button class="btn btn-secondary" data-action="export-stock">↓ Export CSV</button>`;
   const description = isNurse ? 'Lihat stok dan ajukan pemindahan barang kepada Admin.' : isVendor ? 'Lihat stok vendor Anda tanpa mengubah inventori.' : 'Lihat distribusi stok dan lakukan transaksi langsung.';
   return `${heading(isVendor ? 'STOK VENDOR' : isNurse ? 'AKSES PERAWAT' : 'RINGKASAN PER LOKASI', 'Tabel Stok', description, exportButton)}${filterToolbar()}<div class="table-card">${table}<div class="table-footer"><span>Menampilkan ${list.length ? start + 1 : 0}–${Math.min(start + state.filters.perPage, list.length)} dari ${list.length} barang</span><div class="pagination"><label>Baris <select class="select-compact" id="perPage"><option ${state.filters.perPage === 10 ? 'selected' : ''}>10</option><option ${state.filters.perPage === 25 ? 'selected' : ''}>25</option><option ${state.filters.perPage === 50 ? 'selected' : ''}>50</option></select></label><button class="page-btn" data-page-step="-1" ${state.filters.page <= 1 ? 'disabled' : ''}>‹</button><span>${state.filters.page} / ${pages}</span><button class="page-btn" data-page-step="1" ${state.filters.page >= pages ? 'disabled' : ''}>›</button></div></div></div>`;

}
function searchPage() {
  const q = state.search.trim().toLowerCase();
  let results = activeProducts().filter(p => !q || `${p.name} ${p.code} ${p.vendor || ''} ${LOCATIONS.join(' ')}`.toLowerCase().includes(q));
  if (state.filters.location) results = results.filter(p => !Number(p.stock?.[state.filters.location]) === false);
  if (state.filters.status) results = results.filter(p => statusOf(p) === state.filters.status);
  return `${heading('BARANG & LOKASI', 'Pencarian', 'Temukan barang berdasarkan nama, kode, vendor, atau lokasi.')}<div class="search-hero"><h2>Apa yang sedang Anda cari?</h2><p>Hasil pencarian menampilkan rincian stok pada setiap lokasi.</p><div class="search-big"><input id="mainSearch" value="${esc(state.search)}" placeholder="Cari nama barang, kode, vendor, atau lokasi..."/><button class="btn btn-primary" data-action="do-search">Cari barang</button></div></div><div class="toolbar-card"><select class="field-control" data-filter="location"><option value="">Semua lokasi</option>${LOCATIONS.map(l => `<option ${state.filters.location === l ? 'selected' : ''}>${l}</option>`).join('')}</select><select class="field-control" data-filter="status"><option value="">Semua status</option>${['NORMAL', 'LOW STOCK', 'OUT OF STOCK', 'EXPIRED'].map(s => `<option ${state.filters.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="result-count">${results.length} hasil</span></div><div class="search-results">${results.length ? results.map(p => `<article class="search-result"><div class="result-head"><div><h3>${esc(p.name)} ${badge(p)}</h3><small>Kode ${esc(p.code)} · ${esc(p.vendor || 'Vendor belum diisi')}</small></div><div class="total-pill">TOTAL STOK<b>${fmt(totalOf(p))} <small style="font:400 9px Poppins">unit</small></b></div></div><table class="location-table"><thead><tr><th>Lokasi penyimpanan</th><th>Stok</th></tr></thead><tbody>${LOCATIONS.map(l => `<tr><td>${l}</td><td>${fmt(p.stock?.[l])}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total keseluruhan</td><td>${fmt(totalOf(p))}</td></tr></tfoot></table></article>`).join('') : empty('⌕', 'Tidak ada barang ditemukan', q ? 'Periksa kata kunci atau sesuaikan filter Anda.' : 'Tambahkan barang terlebih dahulu untuk mulai mencari.')}</div>`;
}
function periodStart(period) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (period === 'day') return d;
  if (period === 'week') { d.setDate(d.getDate() - 6); return d; }
  if (period === 'month') { d.setDate(1); return d; }
  if (period === 'year') { d.setMonth(0, 1); return d; }
  return new Date(0);
}
function dashboardPage() {
  const products = activeProducts(), total = products.reduce((s, p) => s + totalOf(p), 0);
  const low = products.filter(p => statusOf(p) === 'LOW STOCK').length, out = products.filter(p => statusOf(p) === 'OUT OF STOCK').length;
  const start = periodStart(state.reportPeriod); const reportTx = state.transactions.filter(t => new Date(t.date) >= start);
  const incoming = reportTx.filter(t => ['INITIAL_STOCK', 'STOCK_IN'].includes(t.type)); const outgoing = reportTx.filter(t => t.type === 'STOCK_OUT');
  const inUnits = incoming.reduce((s, t) => s + t.quantity, 0), outUnits = outgoing.reduce((s, t) => s + t.quantity, 0);
  const cards = [['Total jenis barang', fmt(products.length), '◇', 'barang aktif'], ['Total keseluruhan stok', fmt(total), '▤', 'unit fisik'], ['Barang masuk', fmt(inUnits), '↙', `${incoming.length} transaksi`], ['Barang keluar', fmt(outUnits), '↗', `${outgoing.length} transaksi`]];
  const maxStock = Math.max(1, ...LOCATIONS.map(l => products.reduce((s, p) => s + (Number(p.stock?.[l]) || 0), 0)));
  const distribution = LOCATIONS.map(l => { const n = products.reduce((s, p) => s + (Number(p.stock?.[l]) || 0), 0); return `<div class="distribution-row"><span>${l}</span><div class="progress"><i style="width:${Math.max(n ? 2 : 0, n / maxStock * 100)}%"></i></div><b>${fmt(n)}</b></div>`; }).join('');
  const recent = [...state.transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const alerts = products.filter(p => ['LOW STOCK', 'OUT OF STOCK', 'EXPIRED'].includes(statusOf(p))).slice(0, 5);
  const byDay = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const iso = d.toISOString().slice(0, 10); const ins = reportTx.filter(t => t.date === iso && ['INITIAL_STOCK', 'STOCK_IN'].includes(t.type)).reduce((s, t) => s + t.quantity, 0); const outs = reportTx.filter(t => t.date === iso && t.type === 'STOCK_OUT').reduce((s, t) => s + t.quantity, 0); return { d, ins, outs }; });
  const maxDay = Math.max(1, ...byDay.flatMap(x => [x.ins, x.outs]));
  const chart = byDay.map(x => `<div class="chart-col"><div class="chart-bars"><i class="chart-bar" style="height:${Math.max(x.ins ? 3 : 0, x.ins / maxDay * 100)}%" title="Masuk ${x.ins}"></i><i class="chart-bar out" style="height:${Math.max(x.outs ? 3 : 0, x.outs / maxDay * 100)}%" title="Keluar ${x.outs}"></i></div><small>${new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(x.d)}</small></div>`).join('');
  const locationsGraph = `<div class="distribution-list">${distribution}</div><div class="status-summary"><span>Normal<b>${products.filter(p => statusOf(p) === 'NORMAL').length}</b></span><span>Stok rendah<b>${low}</b></span><span>Habis<b>${out}</b></span></div>`;
  const activity = recent.length ? recent.map(t => `<div class="activity-row"><span class="activity-icon ${t.type === 'STOCK_OUT' ? 'stock-out' : ''}">${t.type === 'STOCK_OUT' ? '↗' : t.type === 'TRANSFER' ? '⇄' : '↙'}</span><div class="activity-main"><b>${esc(t.productName)} · ${esc(t.code)}</b><small>${transactionLabel(t.type)} · ${esc(t.locationText || '—')} · ${dateTime(t.createdAt)}</small></div><span class="activity-qty">${t.type === 'STOCK_OUT' ? '−' : '+'}${fmt(t.quantity)}</span></div>`).join('') : empty('↺', 'Belum ada aktivitas', 'Transaksi barang akan tercatat di sini.');
  const alertHtml = alerts.length ? alerts.map(p => `<div class="alert-row"><i class="alert-dot" style="${statusOf(p) === 'OUT OF STOCK' || statusOf(p) === 'EXPIRED' ? 'background:#d96b64' : ''}"></i><div><b>${esc(p.name)}</b><small>${statusOf(p)} · stok ${fmt(totalOf(p))}</small></div></div>`).join('') : empty('✓', 'Semua stok aman', 'Belum ada barang yang membutuhkan perhatian.');
  return `${heading('RINGKASAN OPERASIONAL', 'Dashboard', 'Selamat datang kembali. Berikut gambaran persediaan Anda.', `<button class="btn btn-secondary" data-action="export-report">↓ Export Report</button>`)}<div class="stats-grid">${cards.map(c => `<article class="stat-card"><div class="stat-top"><span>${c[0]}</span><i class="stat-icon">${c[2]}</i></div><div class="stat-value">${c[1]}</div><span class="stat-note">${c[3]}</span></article>`).join('')}</div><div class="dash-grid"><section class="panel"><div class="panel-heading"><div><h2>Aktivitas barang masuk & keluar</h2><p>Jumlah unit pada periode laporan</p></div><select id="reportPeriod" class="select-compact"><option value="day" ${state.reportPeriod === 'day' ? 'selected' : ''}>Hari ini</option><option value="week" ${state.reportPeriod === 'week' ? 'selected' : ''}>7 hari terakhir</option><option value="month" ${state.reportPeriod === 'month' ? 'selected' : ''}>Bulan ini</option><option value="year" ${state.reportPeriod === 'year' ? 'selected' : ''}>Tahun ini</option><option value="all" ${state.reportPeriod === 'all' ? 'selected' : ''}>Semua waktu</option></select></div><div class="chart-wrap"><div class="chart-y"><span>${fmt(maxDay)}</span><span>${fmt(Math.round(maxDay / 2))}</span><span>0</span></div>${chart}</div><div class="legend"><span><i></i>Barang masuk</span><span><i class="pale"></i>Barang keluar</span><span style="margin-left:auto">${incoming.length} transaksi masuk · ${outgoing.length} transaksi keluar</span></div></section><section class="panel"><div class="panel-heading"><div><h2>Distribusi stok</h2><p>Total unit pada setiap lokasi</p></div></div>${locationsGraph}</section></div><div class="lower-grid"><section class="panel"><div class="panel-heading"><div><h2>Aktivitas terbaru</h2><p>Catatan transaksi inventori terkini</p></div><button class="btn btn-secondary btn-small" data-nav="table">Lihat stok →</button></div><div class="activity-list">${activity}</div></section><section class="panel"><div class="panel-heading"><div><h2>Perlu perhatian</h2><p>Barang dengan stok terbatas atau kedaluwarsa</p></div></div>${alertHtml}</section></div>`;
}
  function settingsPage() {
  const s = state.settings;
  const isAdmin = currentUserProfile?.role === 'admin';
  const option = (value, label, selected) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`;
  return `${heading('PREFERENSI APLIKASI', 'Pengaturan', 'Sesuaikan tampilan Inventra dengan kebutuhan Anda.')}
    <section class="panel settings-panel"><div class="panel-heading"><div><h2>Tampilan</h2><p>Preferensi ini tersimpan di browser yang sedang digunakan.</p></div><span class="stat-icon">⚙</span></div>
      <div class="settings-list">
        <label class="settings-row"><span><b>Tema</b><small>Pilih tampilan terang, gelap, atau mengikuti perangkat.</small></span><select class="field-control settings-select" data-setting="theme">${option('system', 'Ikuti perangkat', s.theme)}${option('light', 'Terang', s.theme)}${option('dark', 'Gelap', s.theme)}</select></label>
        <label class="settings-row"><span><b>Ukuran teks dan tampilan</b><small>Mengubah skala antarmuka agar lebih nyaman dibaca.</small></span><select class="field-control settings-select" data-setting="textSize">${option('small', 'Kecil · 98%', s.textSize)}${option('normal', 'Normal · 108%', s.textSize)}${option('large', 'Besar · 118%', s.textSize)}${option('xlarge', 'Sangat besar · 128%', s.textSize)}</select></label>
        <label class="settings-row"><span><b>Kerapatan tampilan</b><small>Pilih jarak yang nyaman atau tampilkan lebih banyak dalam ruang yang sama.</small></span><select class="field-control settings-select" data-setting="density">${option('comfortable', 'Nyaman', s.density)}${option('compact', 'Rapat', s.density)}</select></label>
        <label class="settings-row"><span><b>Animasi</b><small>Kurangi gerakan antarmuka jika Anda menginginkannya.</small></span><select class="field-control settings-select" data-setting="motion">${option('full', 'Aktif', s.motion)}${option('reduced', 'Kurangi animasi', s.motion)}</select></label>
      </div>
      ${isAdmin ? '<div class="settings-row"><span><b>PIN login</b><small>PIN ditentukan di kode aplikasi dan dapat digunakan bersama di beberapa komputer.</small></span></div>' : ''}
      <div class="settings-footer"><span>${isAdmin ? 'Preferensi tersimpan di browser ini. PIN dalam kode hanya mengunci tampilan dan tidak membatasi akses langsung ke Firestore.' : 'Perubahan tampilan hanya berlaku di browser ini dan tidak mengubah data inventori.'}</span><button class="btn btn-secondary" data-action="reset-settings">Pulihkan tampilan awal</button></div>
    </section>`;
}
function launcherPage() {
  const apps = state.apps.filter(a => (!state.appQuery || `${a.name} ${a.description} ${a.category}`.toLowerCase().includes(state.appQuery.toLowerCase())) && (!state.appCategory || a.category === state.appCategory)).sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.order - b.order);
  const categories = [...new Set(state.apps.map(a => a.category).filter(Boolean))];
  return `${heading('AKSES CEPAT', 'App Launcher', 'Simpan shortcut aplikasi dan website yang sering Anda gunakan.', `<button class="btn btn-primary" data-action="add-app">＋ Tambah aplikasi</button>`)}<div class="toolbar-card"><input class="field-control search-control" id="appSearch" value="${esc(state.appQuery)}" placeholder="⌕  Cari aplikasi..."/><select class="field-control" id="appCategory"><option value="">Semua kategori</option>${categories.map(c => `<option ${state.appCategory === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><span class="result-count">${apps.length} aplikasi</span></div><div class="launcher-grid">${apps.length ? apps.map(a => `<article class="launcher-card"><div class="launcher-actions"><button class="icon-mini favorite" title="Favorit" data-action="favorite-app" data-id="${a.id}">${a.favorite ? '★' : '☆'}</button><button class="icon-mini" title="Edit" data-action="edit-app" data-id="${a.id}">✎</button><button class="icon-mini" title="Hapus" data-action="delete-app" data-id="${a.id}">×</button></div><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit" title="Buka ${esc(a.name)}"><div class="app-icon" style="${a.color ? `background:${esc(a.color)}22;color:${esc(a.color)}` : ''}">${esc(a.icon || a.name.slice(0, 1).toUpperCase())}</div><h3>${esc(a.name)}</h3><p>${esc(a.description || 'Buka aplikasi')}</p></a><div class="launcher-meta"><span>${esc(a.category || 'Lainnya')}</span><span>↗</span></div></article>`).join('') : empty('⠿', 'Belum ada shortcut', 'Tambahkan website atau aplikasi favorit Anda.', `<button class="btn btn-primary btn-small" data-action="add-app">＋ Tambah aplikasi</button>`)}</div>`;
}
function renderTransferNotifications() {
  const stack = $('#transferNotificationStack');
  if (!stack) return;
  if (currentUserProfile?.role !== 'admin') { stack.innerHTML = ''; return; }
  const pending = [...state.transferRequests]
    .filter(request => request.status === 'pending')
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  stack.innerHTML = pending.map(request => `<article class="transfer-notification"><div class="transfer-notification-heading"><span class="transfer-notification-icon">⇄</span><div><b>Permintaan pemindahan</b><small>${esc(request.nurseName || 'Perawat')} · ${dateTime(request.createdAt)}</small></div></div><p><strong>${esc(request.productName || 'Barang')} · ${esc(request.code || '')}</strong><br>${esc(request.from)} → ${esc(request.to)} · ${fmt(request.quantity)} unit</p>${request.notes ? `<small class="transfer-notification-note">Catatan: ${esc(request.notes)}</small>` : ''}<div class="transfer-notification-actions"><button class="btn btn-primary btn-small" data-action="complete-transfer-request" data-id="${esc(request.id)}">Sudah</button><button class="btn btn-danger btn-small" data-action="reject-transfer-request" data-id="${esc(request.id)}">Tidak</button></div></article>`).join('');
}
function transferRequestsPage() {
  const requests = [...state.transferRequests].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const pending = requests.filter(r => r.status === 'pending');
  const history = requests.filter(r => r.status !== 'pending');
  const card = r => `<article class="transfer-request-card"><div class="transfer-request-head"><div><b>${esc(r.productName)} · ${esc(r.code)}</b><small>Perawat ${esc(r.nurseName || r.nurseUid || '—')} · diajukan ${dateTime(r.createdAt)}</small></div><span class="transfer-status ${r.status === 'completed' ? 'completed' : r.status === 'rejected' ? 'rejected' : ''}">${r.status === 'completed' ? 'Selesai' : r.status === 'rejected' ? 'Ditolak' : 'Menunggu'}</span></div><div class="transfer-request-meta"><span>Asal: <b>${esc(r.from)}</b></span><span>Tujuan: <b>${esc(r.to)}</b></span><span>Jumlah: <b>${fmt(r.quantity)} unit</b></span>${r.actedAt ? `<span>Ditindaklanjuti: ${dateTime(r.actedAt)}</span>` : ''}</div>${r.notes ? `<p class="transfer-request-notes">Catatan: ${esc(r.notes)}</p>` : ''}${r.adminNote ? `<p class="transfer-request-notes">Catatan Admin: ${esc(r.adminNote)}</p>` : ''}${r.status === 'pending' ? `<div class="transfer-request-actions"><button class="btn btn-primary btn-small" data-action="complete-transfer-request" data-id="${esc(r.id)}">Proses pemindahan</button><button class="btn btn-danger btn-small" data-action="reject-transfer-request" data-id="${esc(r.id)}">Tolak</button></div>` : ''}</article>`;
  return `${heading('PEMBERITAHUAN PERAWAT', 'Permintaan Pemindahan', 'Permintaan tetap tersimpan sampai Admin menindaklanjuti.', '')}<section class="panel"><div class="panel-heading"><div><h2>Menunggu tindakan (${pending.length})</h2><p>Stok belum berubah sebelum Admin memproses permintaan.</p></div></div>${pending.length ? `<div class="transfer-request-list">${pending.map(card).join('')}</div>` : empty('✓', 'Tidak ada permintaan tertunda', 'Permintaan baru dari perawat akan muncul di sini.')}</section>${history.length ? `<section class="panel" style="margin-top:16px"><div class="panel-heading"><div><h2>Riwayat permintaan</h2><p>Catatan permintaan yang telah ditindaklanjuti tetap tersimpan.</p></div></div><div class="transfer-request-list">${history.map(card).join('')}</div></section>` : ''}`;
}
async function createTransferRequest(product) {
  if (currentUserProfile?.role !== 'nurse' || !firebaseReady) throw Error('Hanya perawat yang dapat mengajukan pemindahan saat Firestore terhubung.');
  const locations = LOCATIONS.map(l => `<option value="${esc(l)}">${esc(l)} · tersedia ${fmt(product.stock?.[l])}</option>`).join('');
  const body = `<div class="form-grid"><div class="form-field full"><label>Barang</label><input class="form-input" value="${esc(product.name)} · ${esc(product.code)}" disabled></div>${selectField('Lokasi asal', 'from', `<option value="">Pilih lokasi</option>${locations}`, '', true)}${selectField('Lokasi tujuan', 'to', `<option value="">Pilih lokasi</option>${LOCATIONS.map(l => `<option value="${esc(l)}">${esc(l)}</option>`).join('')}`, '', true)}${field('Jumlah yang akan dipindahkan', 'quantity', '', 'number', true, 'min="1" step="1"')}<div class="form-field full"><label>Catatan (opsional)</label><textarea class="form-input textarea" name="notes" placeholder="Contoh: diperlukan untuk ruang tindakan"></textarea></div></div>`;
  openModal('Ajukan pemindahan barang', 'Admin akan memeriksa permintaan dan memperbarui stok/lokasi setelah diproses.', body, async data => {
    const from = String(data.get('from') || ''), to = String(data.get('to') || ''), quantity = Number(data.get('quantity'));
    if (!LOCATIONS.includes(from) || !LOCATIONS.includes(to) || from === to) throw Error('Pilih lokasi asal dan tujuan yang berbeda.');
    if (!Number.isInteger(quantity) || quantity <= 0) throw Error('Jumlah harus bilangan bulat lebih dari nol.');
    if (quantity > (Number(product.stock?.[from]) || 0)) throw Error(`Stok ${from} hanya ${fmt(product.stock?.[from])} unit.`);
    const request = { nurseUid: currentUserProfile.uid, nurseName: currentUserProfile.nurseName, productId: String(product.id), productName: String(product.name), code: String(product.code), from, to, quantity, notes: String(data.get('notes') || '').trim(), status: 'pending', createdAt: new Date().toISOString() };
    await firestore.collection('transferRequests').add(request);
    $('#modalRoot').innerHTML = ''; toast('Permintaan tersimpan dan menunggu tindakan Admin.');
  }, 'Kirim permintaan');
}
async function completeTransferRequest(requestId) {
  if (currentUserProfile?.role !== 'admin') throw Error('Hanya Admin yang dapat memproses permintaan.');
  const requestRef = firestore.collection('transferRequests').doc(requestId), requestSnapshotRef = firestoreStateRef;
  await firestore.runTransaction(async transaction => {
    const requestSnap = await transaction.get(requestRef);
    const workspaceSnap = await transaction.get(requestSnapshotRef);
    if (!requestSnap.exists || !workspaceSnap.exists) throw Error('Permintaan atau data inventori tidak ditemukan.');
    const request = requestSnap.data();
    if (request.status !== 'pending') throw Error('Permintaan ini sudah ditindaklanjuti.');
    if (!LOCATIONS.includes(request.from) || !LOCATIONS.includes(request.to) || request.from === request.to || !Number.isInteger(request.quantity) || request.quantity <= 0) throw Error('Data permintaan tidak valid.');
    const data = workspaceSnap.data();
    const products = Array.isArray(data.products) ? data.products.map(p => ({ ...p, stock: { ...(p.stock || {}) }, firebaseLocations: { ...(p.firebaseLocations || {}) }, firebaseLocationDates: { ...(p.firebaseLocationDates || {}) } })) : [];
    const product = products.find(p => p.id === request.productId || p.code === request.code);
    if (!product) throw Error('Barang tidak ditemukan. Permintaan tidak mengubah stok.');
    const available = Number(product.stock[request.from]) || 0;
    if (available < request.quantity) throw Error(`Stok ${request.from} tidak cukup (tersedia ${fmt(available)}).`);
    const sourceId = product.firebaseLocations[request.from];
    if (!sourceId) throw Error(`Dokumen stok lokasi ${request.from} tidak ditemukan; periksa data inventori terlebih dahulu.`);
    const destinationId = product.firebaseLocations[request.to] || firestore.collection('inventory').doc().id;
    product.firebaseLocations[request.to] = destinationId;
    const sourceRef = firestore.collection('inventory').doc(sourceId), destinationRef = firestore.collection('inventory').doc(destinationId);
    const sourceSnap = await transaction.get(sourceRef);
    const destinationSnap = sourceRef.path === destinationRef.path ? sourceSnap : await transaction.get(destinationRef);
    if (!sourceSnap.exists) throw Error('Dokumen stok asal tidak ditemukan.');
    const destinationStock = Number(product.stock[request.to]) || 0;
    product.stock[request.from] = available - request.quantity;
    product.stock[request.to] = destinationStock + request.quantity;
    const now = new Date().toISOString();
    const txRef = firestore.collection('transactions').doc();
    const tx = { id: txRef.id, type: 'TRANSFER', productId: product.id, productName: product.name, code: product.code, vendorId: product.vendorId || '', from: request.from, to: request.to, quantity: request.quantity, previous: available, next: available - request.quantity, date: today(), createdAt: now, reason: '', notes: request.notes || `Permintaan perawat ${request.nurseName || ''}`.trim(), locationText: `${request.from} → ${request.to}`, transferRequestId: requestId, actorUid: currentUserProfile.uid, actorName: currentUserProfile.email || 'Administrator', actorEmail: currentUserProfile.email || '', actorRole: currentUserProfile.role };
    const auditRef = firestore.collection('stockAudit').doc(txRef.id);
    const audit = stockAuditRecord({ id: txRef.id, action: 'TRANSFER', product, quantity: request.quantity, from: request.from, to: request.to, before: { [request.from]: available, [request.to]: destinationStock }, after: { [request.from]: available - request.quantity, [request.to]: destinationStock + request.quantity }, notes: tx.notes });
    const inventoryData = location => ({ code: product.code, name: product.name, location, type: 'inventory', vendor: product.vendor || '', ...(product.vendorId ? { vendorId: product.vendorId } : {}), date: now });
    transaction.set(sourceRef, { ...inventoryData(request.from), stock: product.stock[request.from] }, { merge: true });
    transaction.set(destinationRef, { ...inventoryData(request.to), stock: product.stock[request.to] }, { merge: true });
    const transactions = [...(Array.isArray(data.transactions) ? data.transactions : []), tx];
    transaction.set(txRef, tx);
    transaction.set(auditRef, audit);
    transaction.set(requestSnapshotRef, { ...data, products, transactions, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    transaction.update(requestRef, { status: 'completed', actedAt: now, actedBy: currentUserProfile.uid });
  });
  const localRequest = state.transferRequests.find(r => r.id === requestId);
  if (localRequest) { localRequest.status = 'completed'; localRequest.actedAt = new Date().toISOString(); localRequest.actedBy = currentUserProfile.uid; }
  renderTransferNotifications();
  await reloadAdminWorkspace();
  render(); toast('Pemindahan diproses, stok diperbarui, dan permintaan tetap tercatat.');
}
async function reloadAdminWorkspace() {
  const [inventorySnapshot, transactionsSnapshot] = await Promise.all([firestore.collection('inventory').get(), firestore.collection('transactions').get()]);
  state.products = groupInventoryDocuments(inventorySnapshot.docs);
  state.transactions = transactionsSnapshot.docs.map(normalizeLegacyTransaction);
}
async function rejectTransferRequest(requestId) {
  if (currentUserProfile?.role !== 'admin') throw Error('Hanya Admin yang dapat menindaklanjuti permintaan.');
  const note = prompt('Catatan penolakan (opsional):') || '';
  await firestore.collection('transferRequests').doc(requestId).update({ status: 'rejected', adminNote: note.trim(), actedAt: new Date().toISOString(), actedBy: currentUserProfile.uid });
  const item = state.transferRequests.find(r => r.id === requestId);
  if (item) { item.status = 'rejected'; item.adminNote = note.trim(); item.actedAt = new Date().toISOString(); item.actedBy = currentUserProfile.uid; }
  renderTransferNotifications();
  render(); toast('Permintaan ditolak dan tetap tersimpan dalam riwayat.');
}
 function listenForTransferRequests() {
   transferRequestsUnsubscribe?.(); transferRequestsUnsubscribe = null;
   if (currentUserProfile?.role !== 'admin' || !firebaseReady) return;
   let firstSnapshot = true;
   transferRequestsUnsubscribe = firestore.collection('transferRequests').onSnapshot(snapshot => {
     state.transferRequests = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
     const pendingRequests = state.transferRequests.filter(r => r.status === 'pending');
     const badgeEl = $('#transferRequestCount');
     if (badgeEl) { badgeEl.textContent = pendingRequests.length; badgeEl.hidden = pendingRequests.length === 0; }

           firstSnapshot = false;
      renderTransferNotifications();
      if (state.page === 'transfer-requests') render();

       }, error => {
      console.error('Gagal memuat permintaan pemindahan:', error);
      const code = error?.code || 'unknown';
      setFirebaseStatus('Notifikasi Firestore gagal dimuat', `Kode ${code}. Periksa izin baca koleksi transferRequests dan Rules yang aktif.`, true);
      toast(`Request tidak dapat dimuat oleh Admin (${code}). Periksa Firestore Rules.`, true);
    });
 }
function stopWorkspaceRealtime() {
  while (workspaceRealtimeUnsubscribers.length) workspaceRealtimeUnsubscribers.pop()?.();
}
function listenForReadOnlyWorkspace(profile) {
  stopWorkspaceRealtime();
  if (!['nurse', 'vendor'].includes(profile?.role)) return;
  const role = profile.role, uid = profile.uid, vendorId = profile.vendorId;
  let errorShown = false;
  const watch = (query, onData, label) => {
    workspaceRealtimeUnsubscribers.push(query.onSnapshot(snapshot => {
      if (currentUserProfile?.uid !== uid || currentUserProfile?.role !== role) return;
      onData(snapshot);
      render();
    }, error => {
      console.error(`Gagal memperbarui ${label} secara realtime:`, error);
      setFirebaseStatus('Pembaruan realtime gagal', `Tidak dapat memantau ${label} di Firestore. Periksa Rules dan koneksi.`, true);
      if (!errorShown) { toast(`Data ${label} tidak dapat diperbarui otomatis (${error?.code || 'unknown'}).`, true); errorShown = true; }
    }));
  };
  const inventoryQuery = role === 'vendor'
    ? firestore.collection('inventory').where('vendorId', '==', vendorId)
    : firestore.collection('inventory');
  watch(inventoryQuery, snapshot => {
    state.products = groupInventoryDocuments(snapshot.docs);
    if (role === 'vendor') {
      const ownVendorName = profile.vendorName || state.products.find(p => p.vendor)?.vendor || vendorId;
      state.vendors = [ownVendorName];
    }
  }, 'inventori');
  if (role === 'vendor') {
    watch(firestore.collection('vendorUsageHistory').where('vendorId', '==', vendorId), snapshot => {
      state.vendorUsageHistory = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    }, 'riwayat pemakaian vendor');
    watch(firestore.collection('transactions').where('vendorId', '==', vendorId), snapshot => {
      state.transactions = snapshot.docs.map(normalizeLegacyTransaction);
    }, 'transaksi');
  }
}
function transactionLabel(type) { return ({ INITIAL_STOCK: 'Stok awal', STOCK_IN: 'Barang masuk', STOCK_OUT: 'Barang keluar', TRANSFER: 'Pemindahan stok', STOCK_ADJUSTMENT: 'Koreksi stok', PATIENT_USAGE: 'Pemakaian Pasien' })[type] || type; }
function stockAuditRecord({ id, action, product, quantity, from = '', to = '', before = {}, after = {}, notes = '', doctorOperator = '' }) {
  return {
    id, action, productId: String(product.id), productName: String(product.name || ''), code: String(product.code || ''),
    vendorId: String(product.vendorId || ''), quantity: Number(quantity) || 0, from, to,
    before, after, notes: String(notes || ''), doctorOperator: String(doctorOperator || ''), actorUid: currentUserProfile?.uid || '',
    actorName: currentUserProfile?.nurseName || currentUserProfile?.email || 'Administrator',
    actorEmail: currentUserProfile?.email || '', actorRole: currentUserProfile?.role || '',
    createdAt: new Date().toISOString()
  };
}
function authErrorMessage(error) {
  const code = error?.code || '';
  if (code.includes('invalid-email')) return 'Format email tidak valid.';
  if (code.includes('user-not-found') || code.includes('wrong-password') || code.includes('invalid-credential')) return 'Email atau password tidak sesuai.';
  if (code.includes('too-many-requests')) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (code.includes('network-request-failed')) return 'Koneksi jaringan bermasalah. Periksa internet Anda.';
  return 'Login tidak berhasil. Periksa email dan password, lalu coba lagi.';
}
function renderAuthGate(message = '', checking = false) {
  const gate = $('#authGate');
  const signedIn = Boolean(firebaseAuth?.currentUser);
  gate.hidden = false;
  $('#appShell').hidden = true;
  gate.innerHTML = `<section class="auth-card" role="dialog" aria-modal="true" aria-labelledby="authTitle"><div class="brand-mark auth-brand">i</div><p class="eyebrow">INVENTRA · INVENTORY SYSTEM</p><h1 id="authTitle">Masuk ke Inventra</h1><p class="auth-description">Gunakan akun Firebase yang telah diaktifkan oleh administrator.</p>${checking ? '<div class="auth-progress" role="status"><span class="auth-spinner"></span>Memeriksa akun dan hak akses…</div>' : ''}${message ? `<p class="auth-message" role="alert">${esc(message)}</p>` : ''}${signedIn && !checking ? `<p class="auth-account">Akun: ${esc(firebaseAuth.currentUser.email || '')}</p><button class="btn btn-secondary auth-submit" type="button" id="gateLogout">Keluar dari akun ini</button>` : !signedIn ? `<form id="authForm"><label class="auth-label" for="authEmail">Email</label><input id="authEmail" class="auth-input" name="email" type="email" autocomplete="username" required><label class="auth-label" for="authPassword">Password</label><div class="password-wrap"><input id="authPassword" class="auth-input" name="password" type="password" autocomplete="current-password" required><button type="button" id="togglePassword" class="password-toggle" aria-label="Tampilkan password">Tampilkan</button></div><button class="btn btn-primary auth-submit" id="loginSubmit" type="submit">Masuk</button></form>` : ''}<small class="auth-note">Akun tanpa profil aktif di Firestore tidak dapat mengakses aplikasi.</small></section>`;
  $('#authForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const button = $('#loginSubmit'); button.disabled = true; button.innerHTML = '<span class="auth-spinner"></span>Memproses…';
    try { await firebaseAuth.signInWithEmailAndPassword($('#authEmail').value.trim(), $('#authPassword').value); }
    catch (error) { renderAuthGate(authErrorMessage(error)); }
  });
  $('#togglePassword')?.addEventListener('click', e => {
    const input = $('#authPassword'); const reveal = input.type === 'password'; input.type = reveal ? 'text' : 'password';
    e.currentTarget.textContent = reveal ? 'Sembunyikan' : 'Tampilkan'; e.currentTarget.setAttribute('aria-label', reveal ? 'Sembunyikan password' : 'Tampilkan password');
  });
  $('#gateLogout')?.addEventListener('click', () => firebaseAuth.signOut().catch(() => renderAuthGate('Tidak dapat keluar. Coba lagi.')));
  $('#authEmail')?.focus();
}
async function handleAuthUser(user) {
  const checkId = ++authCheckVersion;
               if (!user) {
     stopWorkspaceRealtime();
     transferRequestsUnsubscribe?.(); transferRequestsUnsubscribe = null;
     currentUserProfile = null;
     renderTransferNotifications();
     renderAuthGate();
     return;
   }

  renderAuthGate('', true);
  try {
    const profileDoc = await firestore.collection('users').doc(user.uid).get();
    if (checkId !== authCheckVersion) return;
    if (!profileDoc.exists) { renderAuthGate('Akun belum diaktifkan. Hubungi administrator untuk menyiapkan profil akses Anda.'); return; }
    const profile = profileDoc.data() || {};
    if (profile.isActive !== true) { renderAuthGate('Akun ini belum aktif. Hubungi administrator.'); return; }
    const role = String(profile.role || '').toLowerCase();
    if (role === 'admin' && profile.vendorId != null) { renderAuthGate('Profil Admin tidak valid. Hubungi administrator untuk memperbaiki identitas akun.'); return; }
        if (!['admin', 'vendor', 'nurse'].includes(role)) { renderAuthGate('Role akun tidak dikenali. Hubungi administrator.'); return; }
     if (role === 'vendor' && (typeof profile.vendorId !== 'string' || !profile.vendorId.trim())) { renderAuthGate('Profil Vendor belum memiliki vendorId yang valid. Hubungi administrator.'); return; }
     currentUserProfile = { uid: user.uid, email: user.email || '', role, vendorId: role === 'vendor' ? profile.vendorId.trim() : null, vendorName: typeof profile.vendorName === 'string' ? profile.vendorName : '', nurseName: String(profile.name || profile.displayName || user.email?.split('@')[0] || 'Perawat').trim() };
     const name = role === 'admin' ? 'Administrator' : role === 'nurse' ? currentUserProfile.nurseName : (currentUserProfile.vendorName || currentUserProfile.vendorId);

    $('#profileName').textContent = name; $('#profileEmail').textContent = user.email || '';
    $('#profileInitial').textContent = name.slice(0, 1).toUpperCase(); $('#topAvatar').textContent = name.slice(0, 1).toUpperCase();
         if (workspaceOwnerUid !== user.uid || workspaceOwnerRole !== role) {
       clearTimeout(saveTimer); firebaseReady = false; workspaceInitialized = false;
       stopWorkspaceRealtime();
                     transferRequestsUnsubscribe?.(); transferRequestsUnsubscribe = null;
               state.products = []; state.transactions = []; state.vendorUsageHistory = []; state.apps = []; state.usageReports = []; state.approvals = []; state.treatments = []; state.equipmentPackages = []; state.transferRequests = [];

        state.vendorDirectory = [];
        state.vendors = role === 'admin' ? [...DEFAULT_VENDORS] : role === 'nurse' ? [...DEFAULT_VENDORS] : [name];
       state.page = role === 'admin' ? 'dashboard' : role === 'nurse' ? 'table' : 'inventory';

    }
    if (!workspaceInitialized) {
      const loaded = await initializeFirebase(currentUserProfile);
      if (checkId !== authCheckVersion) return;
      if (!loaded) { renderAuthGate('Data Firestore tidak dapat dimuat dengan izin akun ini. Periksa Rules dan pemetaan vendorId.'); return; }
      workspaceInitialized = true; workspaceOwnerUid = user.uid; workspaceOwnerRole = role;
    }
    if (checkId !== authCheckVersion) return;
    applyRoleNavigation(); $('#authGate').hidden = true; $('#appShell').hidden = false; render();
  } catch (error) {
    if (checkId !== authCheckVersion) return;
    console.error('Gagal memeriksa profil pengguna:', error);
    renderAuthGate('Tidak dapat memverifikasi profil akses. Periksa koneksi dan izin Firestore.');
  }
}
function initializeAuthentication() {
  if (!window.firebase?.initializeApp || !window.firebase?.auth || !window.firebase?.firestore) {
    renderAuthGate('Firebase Authentication SDK tidak tersedia. Periksa koneksi dan pemuatan SDK.');
    return;
  }
  try {
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    firestore = firebase.firestore();
    firebaseAuth = firebase.auth();
    firebaseAuth.setPersistence(firebase.auth.Auth.Persistence.NONE)
      .then(() => firebaseAuth.onAuthStateChanged(handleAuthUser, error => {
        console.error('Gagal membaca sesi Firebase Authentication:', error);
        renderAuthGate('Tidak dapat memeriksa sesi login. Muat ulang halaman dan coba lagi.');
      }))
      .catch(error => {
        console.error('Gagal mengatur sesi login sementara:', error);
        renderAuthGate('Tidak dapat mengatur sesi login sementara. Muat ulang halaman dan coba lagi.');
      });
  } catch (error) {
    console.error('Gagal menginisialisasi Firebase Authentication:', error);
    renderAuthGate('Firebase belum siap. Periksa konfigurasi proyek.');
  }
}
function logoutCurrentUser() {
  if (firebaseAuth) firebaseAuth.signOut().catch(error => { console.error('Gagal logout:', error); toast('Tidak dapat keluar dari akun.', true); });
}
  function canAccessPage(page) {
   const role = currentUserProfile?.role;
   if (role === 'nurse') return ['table', 'settings'].includes(page);
   if (role === 'vendor') return ['inventory', 'table', 'history', 'settings'].includes(page);
   return true;
 }
 function applyRoleNavigation() {
   const role = currentUserProfile?.role;
   document.querySelectorAll('.nav-item').forEach(button => {
     const page = button.dataset.page;
     button.hidden = role === 'nurse' ? !canAccessPage(page) : role === 'vendor' ? !canAccessPage(page) : page === 'transfer-requests';
   });
   const search = $('.global-search');
   if (search) search.hidden = role === 'nurse';
   const requestCount = $('#transferRequestCount');
   if (requestCount) requestCount.hidden = role !== 'admin' || !state.transferRequests.some(r => r.status === 'pending');
 }

 function render() {
   if (!canAccessPage(state.page)) state.page = currentUserProfile?.role === 'nurse' ? 'table' : currentUserProfile?.role === 'vendor' ? 'inventory' : 'dashboard';
   applyRoleNavigation();
   const pages = { dashboard: ['Dashboard', dashboardPage], inventory: ['Inventori', inventoryPage], table: ['Tabel Stok', tablePage], 'transfer-requests': ['Permintaan Pemindahan', transferRequestsPage], search: ['Pencarian', searchPage], launcher: ['App Launcher', launcherPage], settings: ['Pengaturan', settingsPage] };
   const [title, fn] = pages[state.page] || pages.dashboard; $('#pageCrumb').textContent = title; $('#content').innerHTML = fn(); $('#navCount').textContent = activeProducts().length;

     document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === state.page));
   renderTransferNotifications();
 }

function setFirebaseStatus(title, message, error = false) {
  const titleEl = $('#connectionTitle'), messageEl = $('#connectionMessage');
  if (titleEl) titleEl.textContent = title;
  if (messageEl) messageEl.textContent = message;
  const banner = $('.connection-banner');
  if (banner) banner.style.background = error ? '#fff1ef' : '';
}
function groupInventoryDocuments(documents) {
  const grouped = new Map();
  documents.forEach(doc => {
    const data = doc.data();
    if (data.type && data.type !== 'inventory') return;
    const code = String(data.code || '').trim();
    const key = code || doc.id;
    let product = grouped.get(key);
    if (!product) {
      product = {
        id: code || doc.id, name: String(data.name || 'Barang tanpa nama'), code,
        vendor: String(data.vendor || ''), vendorId: data.vendorId || '', minimum: Number(data.minimum) || 5,
        expiry: String(data.expiry || ''), createdAt: data.date || new Date().toISOString(),
        archived: false, stock: Object.fromEntries(LOCATIONS.map(location => [location, 0])),
        firebaseLocations: {}, firebaseLocationDates: {}
      };
      grouped.set(key, product);
    }
    const location = LOCATIONS.includes(data.location) ? data.location : '';
    if (location) {
      product.stock[location] += Number(data.stock) || 0;
      product.firebaseLocations[location] = doc.id;
      if (data.date) product.firebaseLocationDates[location] = data.date;
    }
    if (!product.vendor && data.vendor) product.vendor = String(data.vendor);
    if (!product.vendorId && data.vendorId) product.vendorId = String(data.vendorId);
  });
  return [...grouped.values()];
}
function normalizeLegacyTransaction(doc) {
  const data = doc.data();
  const dateValue = data.date || data.createdAt || new Date().toISOString();
  return {
    ...data, id: doc.id, type: data.type || 'STOCK_ADJUSTMENT',
    productId: data.productId || '', productName: data.productName || data.name || 'Barang',
    code: data.code || '', quantity: Number(data.quantity ?? data.stock) || 0,
    date: String(dateValue).slice(0, 10), createdAt: data.createdAt || dateValue,
    from: data.from || '', to: data.to || '', locationText: data.locationText || data.location || '',
    reason: data.reason || '', notes: data.notes || ''
  };
}
async function syncLegacyCollections() {
  const batch = firestore.batch();
  let writes = 0;
  for (const product of state.products) {
    product.firebaseLocations ||= {};
    product.firebaseLocationDates ||= {};
    for (const location of LOCATIONS) {
      const quantity = Number(product.stock?.[location]) || 0;
      let docId = product.firebaseLocations[location];
      if (!docId && quantity > 0) {
        docId = firestore.collection('inventory').doc().id;
        product.firebaseLocations[location] = docId;
      }
      if (!docId) continue;
      const ref = firestore.collection('inventory').doc(docId);
      batch.set(ref, {
        code: product.code, name: product.name, location,
        ...(product.firebaseLocations[location] === docId && quantity > 0 && !product.firebaseLocationDates[location] ? { stock: quantity } : {}),
        type: 'inventory', vendor: product.vendor || '',
        ...(product.vendorId ? { vendorId: product.vendorId } : {}),
        date: product.firebaseLocationDates[location] || product.createdAt || new Date().toISOString()
      }, { merge: true });
      writes++;
    }
  }
  for (const transaction of state.transactions) {
    const ref = firestore.collection('transactions').doc(String(transaction.id));
    batch.set(ref, transaction, { merge: true });
    writes++;
  }
  for (const [id, record] of pendingStockAudit) {
    batch.set(firestore.collection('stockAudit').doc(id), record);
    writes++;
  }
  if (writes) await batch.commit();
  pendingStockAudit.clear();
}
async function backfillVendorUsageHistory() {
  const historyRef = firestore.collection('vendorUsageHistory');
  const existingSnapshot = await historyRef.get();
  const existingIds = new Set(existingSnapshot.docs.map(doc => doc.id));
  const missing = state.transactions.filter(t => t.type === 'PATIENT_USAGE' && t.id && !existingIds.has(String(t.id))).map(t => {
    const product = state.products.find(p => p.id === t.productId || p.code === t.code);
    const vendorId = t.vendorId || product?.vendorId;
    if (!vendorId) return null;
    return {
      id: String(t.id), vendorId, productId: t.productId || product?.id || '',
      productName: t.productName || product?.name || 'Barang', code: t.code || product?.code || '',
      quantity: Number(t.quantity) || 0, unit: t.unit || 'unit',
      location: t.locationText || t.from || '', date: t.date || '',
      createdAt: t.createdAt || t.date || '', type: 'PATIENT_USAGE'
    };
  }).filter(Boolean);
  for (let start = 0; start < missing.length; start += 400) {
    const batch = firestore.batch();
    missing.slice(start, start + 400).forEach(record => batch.set(historyRef.doc(record.id), record, { merge: true }));
    await batch.commit();
  }
}
function saveFirebaseState(syncLegacy = true) {
  if (currentUserProfile?.role !== 'admin' || !firebaseReady || !firestoreStateRef) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const snapshot = {
      products: state.products,
      transactions: state.transactions,
      apps: state.apps,
      vendors: state.vendors,
      usageReports: state.usageReports,
      approvals: state.approvals,
      treatments: state.treatments,
      equipmentPackages: state.equipmentPackages,
      doctors: state.doctors || [],
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    saveQueue = saveQueue.then(async () => {
      if (syncLegacy) await syncLegacyCollections();
      await firestoreStateRef.set(snapshot);
    }).then(() => {
      saveErrorShown = false;
      setFirebaseStatus('Firebase terhubung', 'Data inventori tersimpan di Firestore.');
    }).catch(error => {
      console.error('Gagal menyimpan data Firestore:', error);
      setFirebaseStatus('Gagal menyimpan ke Firebase', 'Periksa koneksi dan izin Firestore project.', true);
      if (!saveErrorShown) { toast('Data gagal disimpan ke Firestore. Periksa koneksi atau izin database.', true); saveErrorShown = true; }
    });
  }, 500);
}
async function initializeFirebase(profile = currentUserProfile) {
  if (!window.firebase?.initializeApp || !window.firebase?.firestore) {
    setFirebaseStatus('Firebase SDK tidak tersedia', 'Periksa koneksi internet dan pemuatan Firebase SDK.', true);
    return;
  }
  try {
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    firestore = firebase.firestore();
    firestoreStateRef = firestore.collection('ims_workspace').doc('inventoryState');
         if (profile?.role === 'nurse') {
       const inventorySnapshot = await firestore.collection('inventory').get();
       state.products = groupInventoryDocuments(inventorySnapshot.docs);
               state.transactions = []; state.vendorUsageHistory = []; state.apps = []; state.usageReports = []; state.approvals = []; state.treatments = []; state.equipmentPackages = [];

       state.vendors = [...DEFAULT_VENDORS]; state.filters.vendor = ''; state.filters.query = ''; state.filters.page = 1;
       firebaseReady = true;
       listenForReadOnlyWorkspace(profile);
       setFirebaseStatus('Firebase terhubung', 'Stok diperbarui otomatis dari Firestore. Perawat dapat mengajukan pemindahan kepada Admin.');
       render();
       return true;
     }
     if (profile?.role === 'vendor') {

      const vendorId = profile.vendorId;
      if (typeof vendorId !== 'string' || !vendorId) throw Error('Profil Vendor tidak memiliki vendorId.');
            const [inventorySnapshot, transactionsSnapshot, usageHistorySnapshot] = await Promise.all([
         firestore.collection('inventory').where('vendorId', '==', vendorId).get(),
         firestore.collection('transactions').where('vendorId', '==', vendorId).get(),
         firestore.collection('vendorUsageHistory').where('vendorId', '==', vendorId).get()
       ]);
       state.products = groupInventoryDocuments(inventorySnapshot.docs);
       state.transactions = transactionsSnapshot.docs.map(normalizeLegacyTransaction);
       state.vendorUsageHistory = usageHistorySnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      const ownVendorName = profile.vendorName || state.products.find(p => p.vendor)?.vendor || vendorId;
      state.vendors = [ownVendorName];
      state.apps = []; state.usageReports = []; state.approvals = []; state.treatments = []; state.equipmentPackages = [];
      state.filters.vendor = ''; state.filters.query = ''; state.historyQuery = '';
      firebaseReady = true;
      listenForReadOnlyWorkspace(profile);
      setFirebaseStatus('Firebase terhubung', `Data vendor ${ownVendorName} diperbarui otomatis dari Firestore.`);
      render();
      return true;
    }
    if (profile?.role !== 'admin') throw Error('Role tidak diizinkan untuk memuat workspace.');
           const [stateDoc, inventorySnapshot, transactionsSnapshot, vendorsSnapshot] = await Promise.all([
         firestoreStateRef.get(), firestore.collection('inventory').get(), firestore.collection('transactions').get(), firestore.collection('vendors').get()
       ]);
       state.vendorDirectory = vendorsSnapshot.docs.map(doc => ({ id: doc.id, name: String(doc.data().name || doc.data().vendorName || '').trim() })).filter(v => v.name);
       state.vendors = [...new Set([...state.vendors, ...state.vendorDirectory.map(v => v.name)])];
    if (stateDoc.exists) {
      const data = stateDoc.data();
      state.products = Array.isArray(data.products) ? data.products : [];
      state.transactions = Array.isArray(data.transactions) ? data.transactions : [];
      state.apps = Array.isArray(data.apps) ? data.apps : [];
      state.vendors = Array.isArray(data.vendors) ? data.vendors : [...DEFAULT_VENDORS];
      state.usageReports = Array.isArray(data.usageReports) ? data.usageReports : [];
      state.approvals = Array.isArray(data.approvals) ? data.approvals : [];
      state.treatments = Array.isArray(data.treatments) ? data.treatments : [];
      state.equipmentPackages = Array.isArray(data.equipmentPackages) ? data.equipmentPackages : [];
      state.doctors = Array.isArray(data.doctors) ? data.doctors : [];
    } else {
      state.apps = [];
      state.vendors = [...DEFAULT_VENDORS];
    }
    if (!inventorySnapshot.empty) state.products = groupInventoryDocuments(inventorySnapshot.docs);
                if (!transactionsSnapshot.empty) state.transactions = transactionsSnapshot.docs.map(normalizeLegacyTransaction);
      await backfillVendorUsageHistory();
      if (!stateDoc.exists) await firestoreStateRef.set({ products: state.products, transactions: state.transactions, apps: state.apps, vendors: state.vendors, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
      firebaseReady = true;

     setFirebaseStatus('Firebase terhubung', 'Data dibaca dari koleksi inventory dan transactions.');
     listenForTransferRequests();
     render();

    return true;
  } catch (error) {
    console.error('Gagal menghubungkan Firestore:', error);
    setFirebaseStatus('Tidak dapat mengakses Firestore', 'Periksa konfigurasi dan aturan akses Firestore project.', true);
    toast('Koneksi Firestore gagal. Periksa izin database Firebase.', true);
    return false;
  }
}
function vendorOptions(selected = '') {
  return `<option value="">${selected ? 'Pilih vendor' : 'Tanpa vendor'}</option>${state.vendors.map(v => `<option value="${esc(v)}" ${selected === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}<option value="__add__">＋ Tambah vendor...</option>`;
}
function openModal(title, description, body, onSubmit, submitText = 'Simpan') {
  const root = $('#modalRoot'); root.innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><div><h2>${title}</h2><p>${description}</p></div><button class="modal-close" data-close-modal>×</button></div><div class="modal-body"><form id="activeForm">${body}<div class="modal-actions"><button class="btn btn-primary" type="submit">${submitText}</button></div></form></div></section></div>`;
  const form = $('#activeForm'); form.addEventListener('submit', async e => { e.preventDefault(); if (form.dataset.busy) return; form.dataset.busy = '1'; try { await onSubmit(new FormData(form)); } catch (err) { toast(err.message || 'Terjadi kesalahan.', true); delete form.dataset.busy; } });
  $('[data-close-modal]', root).addEventListener('click', () => { root.innerHTML = ''; });
  setTimeout(() => $('.modal input:not([type=hidden]), .modal select')?.focus(), 30);
}
function field(label, name, value = '', type = 'text', required = false, extra = '') {
  return `<div class="form-field"><label>${label}${required ? ' <span>*</span>' : ''}</label><input class="form-input" name="${name}" type="${type}" value="${esc(value)}" ${required ? 'required' : ''} ${extra}></div>`;
}
function selectField(label, name, options, selected = '', required = false) {
  return `<div class="form-field"><label>${label}${required ? ' <span>*</span>' : ''}</label><select class="form-input" name="${name}" ${required ? 'required' : ''}>${options}</select></div>`;
}
function vendorSlug(name) {
  const slug = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `vendor_${slug || 'baru'}`;
}
async function ensureVendorIdentity(name) {
  const displayName = String(name || '').trim();
  if (!displayName) return '';
  const known = state.vendorDirectory.find(v => v.name.toLowerCase() === displayName.toLowerCase());
  if (known) return known.id;
  if (currentUserProfile?.role !== 'admin' || !firebaseReady) throw Error('Identitas vendor hanya dapat disiapkan oleh Admin saat Firestore terhubung.');
  const id = vendorSlug(displayName);
  const existing = state.vendorDirectory.find(v => v.id === id);
  if (existing && existing.name.toLowerCase() !== displayName.toLowerCase()) throw Error(`ID ${id} sudah digunakan oleh ${existing.name}. Periksa identitas vendor di Firestore.`);
  await firestore.collection('vendors').doc(id).set({ name: displayName }, { merge: true });
  if (!existing) state.vendorDirectory.push({ id, name: displayName });
  if (!state.vendors.some(v => v.toLowerCase() === displayName.toLowerCase())) state.vendors.push(displayName);
  return id;
}
function openProductForm(product = null) {
  const isEdit = Boolean(product);
  const body = `<div class="form-grid">${field('Nama barang', 'name', product?.name || '', 'text', true)}${field('Kode barang', 'code', product?.code || '', 'text', true)}${selectField('Lokasi penyimpanan', 'location', `<option value="">Pilih lokasi</option>${LOCATIONS.map(l => `<option ${product?.initialLocation === l ? 'selected' : ''}>${l}</option>`).join('')}`, product?.initialLocation || '', !isEdit)}${selectField('Vendor', 'vendor', vendorOptions(product?.vendor || ''), product?.vendor || '')}${field('Stok awal', 'quantity', product?.initialQuantity || 0, 'number', !isEdit, 'min="0" step="1"')}${field('Minimum stock', 'minimum', product?.minimum ?? 5, 'number', false, 'min="0" step="1"')}${field('Tanggal kedaluwarsa (opsional)', 'expiry', product?.expiry || '', 'date', false, `min="${today()}"`)}${!isEdit ? `<div class="form-field full"><span class="form-hint">Stok awal lebih dari 0 akan dicatat sebagai transaksi awal.</span></div>` : ''}</div>`;
  openModal(isEdit ? 'Edit barang' : 'Tambah barang baru', isEdit ? 'Perbarui metadata barang. Stok tidak akan berubah.' : 'Isi informasi dasar dan stok awal barang.', body, async data => {
    const name = String(data.get('name') || '').trim(), code = String(data.get('code') || '').trim();
    if (!name || !code) throw Error('Nama dan kode barang wajib diisi.');
    if (activeProducts().some(p => p.code.toLowerCase() === code.toLowerCase() && p.id !== product?.id)) throw Error('Kode barang sudah digunakan.');
    const minimum = Number(data.get('minimum') || 5); if (!Number.isInteger(minimum) || minimum < 0) throw Error('Minimum stock harus bilangan bulat positif atau nol.');
    const expiry = String(data.get('expiry') || ''); if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) throw Error('Tanggal kedaluwarsa tidak valid.');
    const vendor = String(data.get('vendor') || '').trim();
    const vendorId = vendor ? await ensureVendorIdentity(vendor) : '';
    if (isEdit) { product.name = name; product.code = code; product.vendor = vendor; product.vendorId = vendorId; product.minimum = minimum; product.expiry = expiry; toast('Metadata barang berhasil diperbarui.'); }
    else {
      const location = data.get('location'); if (!LOCATIONS.includes(location)) throw Error('Pilih lokasi penyimpanan.');
      const quantity = Number(data.get('quantity')); if (!Number.isInteger(quantity) || quantity < 0) throw Error('Stok awal tidak boleh negatif.');
      const fresh = { id: uid(), name, code, vendor, vendorId, minimum, expiry, createdAt: new Date().toISOString(), archived: false, stock: Object.fromEntries(LOCATIONS.map(l => [l, 0])) };
      fresh.stock[location] = quantity; state.products.push(fresh);
      if (quantity > 0) addTransaction(fresh, { type: 'INITIAL_STOCK', quantity, locationText: location, to: location, previous: 0, next: quantity, date: today(), notes: 'Stok awal barang' });
      toast('Barang berhasil ditambahkan.');
    }
    $('#modalRoot').innerHTML = ''; render(); saveFirebaseState();
  }, isEdit ? 'Simpan perubahan' : 'Tambah barang');
  const vendorSelect = $('select[name="vendor"]', $('#modalRoot')); vendorSelect?.addEventListener('change', async () => { if (vendorSelect.value === '__add__') { const name = prompt('Nama vendor baru:'); if (name?.trim()) { const clean = name.trim(); try { const id = await ensureVendorIdentity(clean); vendorSelect.innerHTML = vendorOptions(clean); vendorSelect.value = clean; saveFirebaseState(false); toast(`Identitas vendor dibuat: ${id}`); } catch (error) { vendorSelect.value = ''; toast(error.message || 'Identitas vendor gagal dibuat.', true); } } else vendorSelect.value = ''; } });
}
async function commitStockChange(productId, kind, details) {
  if (currentUserProfile?.role !== 'admin' || !firebaseReady || !firestoreStateRef) throw Error('Perubahan stok hanya dapat disimpan oleh Admin saat Firestore terhubung.');
  clearTimeout(saveTimer);
  await saveQueue;
  const snapshotRef = firestoreStateRef;
  const txRef = firestore.collection('transactions').doc();
  const auditRef = firestore.collection('stockAudit').doc(txRef.id);
  const now = new Date().toISOString();
  let committed;
  await firestore.runTransaction(async transaction => {
    const snapshot = await transaction.get(snapshotRef);
    if (!snapshot.exists) throw Error('Data inventori tidak ditemukan di Firestore.');
    const data = snapshot.data();
    const products = (Array.isArray(data.products) ? data.products : []).map(p => ({ ...p, stock: { ...(p.stock || {}) }, firebaseLocations: { ...(p.firebaseLocations || {}) }, firebaseLocationDates: { ...(p.firebaseLocationDates || {}) } }));
    const product = products.find(p => p.id === productId);
    if (!product) throw Error('Barang tidak ditemukan. Segarkan data lalu coba lagi.');
    const source = details.location;
    const destination = details.destination || '';
    const changedLocations = kind === 'transfer' ? [source, destination] : [source];
    const refs = new Map();
    for (const location of changedLocations) {
      let id = product.firebaseLocations[location];
      const current = Number(product.stock[location]) || 0;
      if (!id && current > 0) throw Error(`Pemetaan dokumen stok ${location} tidak ditemukan. Hubungi Admin untuk pemeriksaan.`);
      if (!id && (kind === 'stock-in' || location === destination)) {
        id = firestore.collection('inventory').doc().id;
        product.firebaseLocations[location] = id;
      }
      if (!id) throw Error(`Dokumen stok lokasi ${location} tidak ditemukan.`);
      refs.set(location, firestore.collection('inventory').doc(id));
    }
    const docSnapshots = new Map();
    for (const [location, ref] of refs) docSnapshots.set(location, await transaction.get(ref));
    const before = {}, after = {};
    for (const location of changedLocations) {
      const stored = docSnapshots.get(location);
      const expected = Number(product.stock[location]) || 0;
      if (expected > 0 && !stored.exists) throw Error(`Dokumen stok ${location} tidak ditemukan.`);
      const actual = stored.exists ? Number(stored.data().stock) || 0 : 0;
      if (actual !== expected) throw Error(`Stok ${location} baru saja berubah atau tidak sinkron. Muat ulang data sebelum mencoba lagi.`);
      before[location] = actual;
    }
    const quantity = details.quantity;
    if (kind === 'stock-out' || kind === 'transfer') {
      if (before[source] < quantity) throw Error(`Stok ${source} hanya ${fmt(before[source])} unit.`);
      after[source] = before[source] - quantity;
    } else after[source] = before[source] + quantity;
    if (kind === 'transfer') after[destination] = before[destination] + quantity;
    for (const location of changedLocations) product.stock[location] = after[location];
    const type = kind === 'transfer' ? 'TRANSFER' : kind === 'stock-out' ? 'STOCK_OUT' : 'STOCK_IN';
    const tx = {
      id: txRef.id, type, productId: product.id, productName: product.name, code: product.code,
      vendorId: product.vendorId || '', from: kind === 'stock-in' ? '' : source,
      to: kind === 'stock-out' ? '' : kind === 'transfer' ? destination : source,
      quantity, previous: before[source], next: after[source], date: today(), createdAt: now,
      reason: details.reason || '', notes: details.notes || '',
      locationText: kind === 'transfer' ? `${source} → ${destination}` : source,
      actorUid: currentUserProfile.uid, actorName: currentUserProfile.nurseName || currentUserProfile.email || 'Administrator',
      actorEmail: currentUserProfile.email || '', actorRole: currentUserProfile.role
    };
    const inventoryData = location => ({ code: product.code, name: product.name, location, stock: after[location], type: 'inventory', vendor: product.vendor || '', ...(product.vendorId ? { vendorId: product.vendorId } : {}), date: now });
    for (const location of changedLocations) transaction.set(refs.get(location), inventoryData(location), { merge: true });
    const transactions = [...(Array.isArray(data.transactions) ? data.transactions : []), tx];
    transaction.set(txRef, tx);
    transaction.set(auditRef, stockAuditRecord({ id: txRef.id, action: type, product, quantity, from: tx.from, to: tx.to, before, after, notes: tx.notes }));
    transaction.set(snapshotRef, { ...data, products, transactions, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    committed = { products, transactions };
  });
  state.products = committed.products;
  state.transactions = committed.transactions;
}
function openTransaction(product, kind) {
  const isTransfer = kind === 'transfer', isOut = kind === 'stock-out';
  const title = isTransfer ? 'Pindahkan stok' : isOut ? 'Kurangi stok' : 'Tambah stok';
  const locationOptions = LOCATIONS.map(l => `<option value="${l}">${l} · tersedia ${fmt(product.stock?.[l])}</option>`).join('');
  const body = `<div class="form-grid"><div class="form-field full"><label>Barang</label><input class="form-input" value="${esc(product.name)} · ${esc(product.code)}" disabled></div>${selectField(isTransfer ? 'Lokasi asal' : isOut ? 'Lokasi asal' : 'Lokasi tujuan', 'location', `<option value="">Pilih lokasi</option>${locationOptions}`, '', true)}${isTransfer ? selectField('Lokasi tujuan', 'destination', `<option value="">Pilih lokasi</option>${locationOptions}`, '', true) : ''}${field(isTransfer ? 'Jumlah pemindahan' : isOut ? 'Jumlah pengurangan' : 'Jumlah penambahan', 'quantity', '', 'number', true, 'min="1" step="1"')}${isOut ? selectField('Alasan pengeluaran', 'reason', `<option value="">Pilih alasan (opsional)</option>${REASONS.map(r => `<option>${r}</option>`).join('')}`) : ''}<div class="form-field full"><label>Keterangan (opsional)</label><textarea class="form-input textarea" name="notes" placeholder="Tambahkan catatan transaksi..."></textarea></div></div>`;
  openModal(title, `${product.name} · stok total ${fmt(totalOf(product))} unit`, body, async data => {
    const quantity = Number(data.get('quantity'));
    if (!Number.isInteger(quantity) || quantity <= 0) throw Error('Jumlah harus bilangan bulat lebih dari nol.');
    const location = String(data.get('location') || '');
    if (!LOCATIONS.includes(location)) throw Error('Pilih lokasi yang valid.');
    const destination = String(data.get('destination') || '');
    if (isTransfer && (!LOCATIONS.includes(destination) || destination === location)) throw Error('Lokasi asal dan tujuan harus berbeda.');
    await commitStockChange(product.id, kind, { location, destination, quantity, reason: String(data.get('reason') || ''), notes: String(data.get('notes') || '').trim() });
    if (totalOf(state.products.find(p => p.id === product.id) || product) === 0) {
      state.filters.status = ''; state.filters.location = ''; state.filters.page = 1;
    }
    $('#modalRoot').innerHTML = ''; render(); toast(`${title} berhasil dicatat secara atomik.`);
  }, isTransfer ? 'Pindahkan stok' : isOut ? 'Catat pengeluaran' : 'Catat stok masuk');
}
function addTransaction(product, entry) {
  const id = uid(), now = new Date().toISOString();
  const transaction = { id, type: entry.type, productId: product.id, productName: product.name, code: product.code, vendorId: product.vendorId || '', from: entry.from || '', to: entry.to || '', quantity: entry.quantity, previous: entry.previous, next: entry.next, date: entry.date, createdAt: now, reason: entry.reason || '', notes: entry.notes || '', locationText: entry.locationText || '', actorUid: currentUserProfile?.uid || '', actorName: currentUserProfile?.nurseName || currentUserProfile?.email || 'Administrator', actorEmail: currentUserProfile?.email || '', actorRole: currentUserProfile?.role || '' };
  state.transactions.push(transaction);
  pendingStockAudit.set(id, stockAuditRecord({ id, action: entry.type, product, quantity: entry.quantity, from: entry.from || '', to: entry.to || '', before: { [entry.from || entry.to || '']: entry.previous }, after: { [entry.from || entry.to || '']: entry.next }, notes: entry.notes || '' }));
}
function archiveProduct(product) {
  if (!confirm(`Arsipkan “${product.name}”? Barang akan disembunyikan dari daftar aktif, tetapi riwayat transaksi sesi ini tetap ada.`)) return;
  product.archived = true; toast('Barang diarsipkan.'); render(); saveFirebaseState();
}
function openAppForm(app = null) {
  const body = `<div class="form-grid">${field('Nama aplikasi', 'name', app?.name || '', 'text', true)}${field('URL', 'url', app?.url || '', 'url', true, 'placeholder="https://contoh.com"')}${field('Kategori', 'category', app?.category || '', 'text', true)}${field('Ikon / inisial', 'icon', app?.icon || '', 'text')}${field('Warna ikon', 'color', app?.color || '#05ad98', 'color') }<div class="form-field"><label>Deskripsi singkat</label><input class="form-input" name="description" value="${esc(app?.description || '')}"></div></div>`;
  openModal(app ? 'Edit aplikasi' : 'Tambah aplikasi', 'Shortcut dibuka pada tab browser baru.', body, data => {
    const name = String(data.get('name') || '').trim(), rawUrl = String(data.get('url') || '').trim(), category = String(data.get('category') || '').trim();
    const url = rawUrl && !/^[a-z][a-z\d+.-]*:\/\//i.test(rawUrl) ? `https://${rawUrl}` : rawUrl;
    let parsed; try { parsed = new URL(url); } catch { throw Error('Masukkan URL yang valid, contoh: https://contoh.com'); }
    if (!['https:', 'http:'].includes(parsed.protocol)) throw Error('URL harus menggunakan http atau https.');
    if (!name || !category) throw Error('Nama dan kategori wajib diisi.');
    const record = { id: app?.id || uid(), name, url: parsed.href, category, icon: String(data.get('icon') || name.slice(0, 1).toUpperCase()).slice(0, 3), color: data.get('color') || '#05ad98', description: String(data.get('description') || '').trim(), favorite: app?.favorite || false, order: app?.order ?? state.apps.length, addedAt: app?.addedAt || new Date().toISOString() };
    if (app) state.apps[state.apps.findIndex(a => a.id === app.id)] = record; else state.apps.push(record);
    $('#modalRoot').innerHTML = ''; render(); saveFirebaseState(false); toast(app ? 'Shortcut diperbarui.' : 'Shortcut ditambahkan.');
  });
}
function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
function downloadCsv(filename, rows) {
  const csv = '\ufeff' + rows.map(row => row.map(csvCell).join(';')).join('\r\n'); const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function exportStock() {
  const rows = [['No.', 'Nama Barang', 'Kode Barang', 'Vendor', ...LOCATIONS, 'Total Stok', 'Minimum Stock', 'Status', 'Kedaluwarsa']];
  visibleProducts().forEach((p, i) => rows.push([i + 1, p.name, p.code, p.vendor, ...LOCATIONS.map(l => Number(p.stock?.[l]) || 0), totalOf(p), p.minimum, statusOf(p), p.expiry ? dateID(p.expiry) : '']));
  downloadCsv('inventori-stok.csv', rows); toast('CSV stok berhasil diunduh.');
}
function exportReport() {
  const start = periodStart(state.reportPeriod); const tx = state.transactions.filter(t => new Date(t.date) >= start);
  const rows = [['Transaction ID', 'Tipe', 'Product ID', 'Nama Barang', 'Kode Barang', 'Lokasi asal', 'Lokasi tujuan', 'Jumlah', 'Stok sebelumnya', 'Stok baru', 'Tanggal transaksi', 'Dibuat pada', 'Alasan', 'Keterangan']];
  tx.forEach(t => rows.push([t.id, transactionLabel(t.type), t.productId, t.productName, t.code, t.from, t.to, t.quantity, t.previous, t.next, dateID(t.date), dateTime(t.createdAt), t.reason, t.notes]));
  downloadCsv('laporan-transaksi.csv', rows); toast('Laporan transaksi berhasil diunduh.');
}
function navigate(page) {
  if (!canAccessPage(page)) { toast('Halaman ini hanya tersedia untuk Admin.', true); return; }
  state.page = page; $('#sidebar').classList.remove('open'); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-page], [data-nav]'); if (nav) { navigate(nav.dataset.page || nav.dataset.nav); return; }
  const step = e.target.closest('[data-page-step]'); if (step) { state.filters.page += Number(step.dataset.pageStep); render(); return; }
  const sort = e.target.closest('[data-sort]'); if (sort) { const key = sort.dataset.sort; if (state.filters.sort === key) state.filters.direction *= -1; else { state.filters.sort = key; state.filters.direction = 1; } render(); return; }
  const action = e.target.closest('[data-action]'); if (!action) return;
     const actionName = action.dataset.action;
       const permitted = currentUserProfile?.role === 'admin' || (currentUserProfile?.role === 'nurse' && ['request-transfer', 'reset-settings'].includes(actionName)) || (currentUserProfile?.role === 'vendor' && actionName === 'reset-settings') || ['export-stock'].includes(actionName);
   if (!permitted) return;
   if (actionName === 'complete-transfer-request') { completeTransferRequest(action.dataset.id).catch(error => toast(error.message || 'Pemindahan gagal diproses.', true)); return; }
   if (actionName === 'reject-transfer-request') { rejectTransferRequest(action.dataset.id).catch(error => toast(error.message || 'Permintaan gagal ditindaklanjuti.', true)); return; }
   const p = state.products.find(x => x.id === action.dataset.id);
   switch (actionName) {

    case 'add-product': openProductForm(); break;
    case 'reset-settings': state.settings = { ...DEFAULT_SETTINGS }; saveSettings(); render(); toast('Pengaturan dikembalikan ke awal.'); break;
    case 'edit': if (p) openProductForm(p); break;
    case 'archive': if (p) archiveProduct(p); break;
    case 'stock-in': if (p) openTransaction(p, 'stock-in'); break;
    case 'stock-out': if (p) openTransaction(p, 'stock-out'); break;
         case 'transfer': if (p) openTransaction(p, 'transfer'); break;
     case 'request-transfer': if (p) createTransferRequest(p).catch(error => toast(error.message || 'Permintaan gagal dikirim.', true)); break;
     case 'do-search': state.search = $('#mainSearch')?.value || ''; render(); break;

    case 'export-stock': exportStock(); break;
    case 'export-report': exportReport(); break;
    case 'add-app': openAppForm(); break;
    case 'edit-app': { const app = state.apps.find(a => a.id === action.dataset.id); if (app) openAppForm(app); break; }
    case 'delete-app': { const app = state.apps.find(a => a.id === action.dataset.id); if (app && confirm(`Hapus shortcut “${app.name}”?`)) { state.apps = state.apps.filter(a => a.id !== app.id); render(); saveFirebaseState(false); toast('Shortcut dihapus.'); } break; }
    case 'favorite-app': { const app = state.apps.find(a => a.id === action.dataset.id); if (app) { app.favorite = !app.favorite; render(); saveFirebaseState(false); } break; }
  }
});
document.addEventListener('input', e => {
  if (e.target.matches('[data-filter="query"]')) { state.filters.query = e.target.value; state.filters.page = 1; const pos = e.target.selectionStart; render(); const input = $('[data-filter="query"]'); input?.focus(); input?.setSelectionRange(pos, pos); }
  if (e.target.id === 'globalSearch') { const value = e.target.value.trim(); if (value) { state.search = value;       state.filters.query = value;
      if (state.page !== 'inventory') navigate('inventory'); else render(); } }
  if (e.target.id === 'mainSearch') { state.search = e.target.value; }
  if (e.target.id === 'appSearch') { state.appQuery = e.target.value; const pos = e.target.selectionStart; render(); const input = $('#appSearch'); input?.focus(); input?.setSelectionRange(pos, pos); }
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-setting]')) { state.settings[e.target.dataset.setting] = e.target.value; saveSettings(); render(); }
  if (e.target.matches('[data-filter]')) { state.filters[e.target.dataset.filter] = e.target.value; state.filters.page = 1; render(); }
  if (e.target.id === 'reportPeriod') { state.reportPeriod = e.target.value; render(); }
  if (e.target.id === 'perPage') { state.filters.perPage = Number(e.target.value); state.filters.page = 1; render(); }
  if (e.target.id === 'appCategory') { state.appCategory = e.target.value; render(); }
});
$('#mobileMenu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
$('#refreshButton').addEventListener('click', () => { render(); toast('Tampilan diperbarui.'); });
$('#logoutButton').addEventListener('click', logoutCurrentUser);
$('#bannerDismiss').addEventListener('click', () => $('.connection-banner').remove());
$('#aboutButton').addEventListener('click', () => alert('Inventra IMS — Akses administrasi menggunakan Firebase Authentication dan profil pengguna Firestore.'));
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#globalSearch').focus(); }  });
$('#appShell').hidden = true;
initializeAuthentication();
