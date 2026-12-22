(() => {
  // Modul tambahan memakai snapshot Firestore yang sudah digunakan IMS.
  state.usageReports ||= [];
  state.approvals ||= [];
  state.treatments ||= [];
  state.equipmentPackages ||= [];

  const modulePages = {
    'usage-reports': ['Laporan Pemakaian BMHP', usagePage],
    approvals: ['Pemantauan Persetujuan BMHP Pasien', approvalsPage],
    quotas: ['Kuota Coiling & EVAR', quotasPage],
    packages: ['Pengaturan Paket Alat', packagesPage],
    history: ['Riwayat Transaksi', historyPage]
  };
  const escM = value => esc(value);
     const ENTRY_OPERATORS = ['Andre', 'Anggi', 'Betty', 'Tiwi', 'Wulan', 'Yaya'];
   state.doctors ||= [];

  const txLabel = type => type === 'PATIENT_USAGE' ? 'Pemakaian Pasien' : transactionLabel(type);
  const inputM = (label, name, value = '', type = 'text', required = false) => `<label class="module-field"><span>${label}${required ? ' <i>*</i>' : ''}</span><input class="form-input" name="${name}" type="${type}" value="${escM(value)}" ${required ? 'required' : ''}></label>`;
  const selectM = (label, name, options, required = false) => `<label class="module-field"><span>${label}${required ? ' <i>*</i>' : ''}</span><select class="form-input" name="${name}" ${required ? 'required' : ''}>${options}</select></label>`;
     const doctorOperatorSelect = (name, value = '') => {
     const doctors = [...new Set([...(state.doctors || []), ...(value ? [value] : [])])].filter(Boolean);
     const options = `<option value="">Pilih dokter/operator tindakan (opsional)</option>${doctors.map(person => `<option value="${escM(person)}" ${value === person ? 'selected' : ''}>${escM(person)}</option>`).join('')}`;
     return `<div class="module-field"><span>Dokter/operator tindakan</span><select class="form-input" name="${escM(name)}">${options}</select><button class="btn btn-secondary btn-small" type="button" data-module-action="add-doctor">＋ Tambah nama dokter</button></div>`;
   };
   const entryOperatorSelect = (name, value = '') => selectM('Petugas entry', name, `<option value="">Pilih petugas entry</option>${ENTRY_OPERATORS.map(person => `<option value="${person}" ${value === person ? 'selected' : ''}>${person}</option>`).join('')}`, true);
     const dateNow = () => today();
   const packageList = category => state.equipmentPackages.filter(p => !category || p.category === category);
   const packageOptions = (categories, selected = '') => {
     const allowed = Array.isArray(categories) ? categories : [categories];
     return `<option value="">Tanpa paket</option>${state.equipmentPackages.filter(p => allowed.includes(p.category)).map(p => `<option value="${escM(p.id)}" ${selected === p.id ? 'selected' : ''}>${escM(p.name)} · ${escM(p.category)}</option>`).join('')}`;
   };
   const packageSelect = (label, listType, categories, selected = '', nameField = '', idField = '') => `<label class="module-field"><span>${label}</span><select class="form-input" data-package-fill="${escM(listType)}" ${nameField ? `data-package-name-field="${escM(nameField)}"` : ''} ${idField ? `data-package-id-field="${escM(idField)}"` : ''}>${packageOptions(categories, selected)}</select></label>`;
   const equipmentRows = (rows = [{ name: '', quantity: 1, note: '' }], type = 'equipment') => `<div class="module-item-list" data-item-list="${type}">${rows.map((item, i) => `<div class="module-item-row"><input class="form-input" data-item-name placeholder="Nama alat" value="${escM(item.name || '')}" required><input class="form-input qty-input" data-item-quantity type="number" min="1" step="1" value="${Number(item.quantity) || 1}" aria-label="Jumlah"><input class="form-input note-input" data-item-note placeholder="Jumlah/keterangan" value="${escM(item.note || '')}"><button class="icon-mini" type="button" data-remove-item aria-label="Hapus baris">×</button></div>`).join('')}</div><button class="btn btn-secondary btn-small module-add-row" type="button" data-add-item="${type}">＋ Tambah alat</button>`;

  const parseEquipment = (root, listType = '') => [...root.querySelectorAll(listType ? `[data-item-list="${listType}"] [data-item-name]` : '[data-item-name]')].map(row => {
    const parent = row.closest('.module-item-row');
    return { name: row.value.trim(), quantity: Number(parent.querySelector('[data-item-quantity]')?.value) || 1, note: parent.querySelector('[data-item-note]')?.value.trim() || '' };
  }).filter(item => item.name);
  const itemRowsHTML = rows => rows?.length ? rows.map(x => `<div class="detail-item"><b>${escM(x.name)}</b><span>${fmt(x.quantity || 1)} ${escM(x.note || '')}</span></div>`).join('') : '<p class="muted">Belum ada alat.</p>';
  function persistModules(syncLegacy = false) { saveFirebaseState(syncLegacy); }
  function saveModuleState() {
    if (currentUserProfile?.role !== 'admin') { toast('Modul administrasi hanya tersedia untuk Admin.', true); return; }
    // Fitur administrasi tersimpan bersama snapshot workspace yang sudah ada.
    const snapshot = {
      products: state.products, transactions: state.transactions, apps: state.apps,
      vendors: state.vendors, usageReports: state.usageReports, approvals: state.approvals,
             treatments: state.treatments, equipmentPackages: state.equipmentPackages, doctors: state.doctors || []

    };
    firestoreStateRef.set({ ...snapshot, updatedAt: firebase.firestore.FieldValue.serverTimestamp() })
      .then(() => setFirebaseStatus('Firebase terhubung', 'Data fitur baru tersimpan di Firestore.'))
      .catch(error => { console.error('Gagal menyimpan modul IMS:', error); toast('Data gagal disimpan ke Firestore.', true); });
  }
  function moduleHeading(eyebrow, title, desc, action = '') { return heading(eyebrow, title, desc, action); }
  function usagePage() {
    const reports = [...state.usageReports].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const totalUnits = reports.reduce((sum, r) => sum + (r.items || []).reduce((n, x) => n + Number(x.quantity || 0), 0), 0);
    return `${moduleHeading('PEMAKAIAN PASIEN', 'Laporan Pemakaian BMHP', 'Catat pemakaian pasien dan kurangi stok secara atomik.', `<button class="btn btn-primary" data-module-action="new-usage">＋ Buat laporan</button>`)}<div class="stats-grid module-stats"><article class="stat-card"><div class="stat-top">Jumlah laporan</div><div class="stat-value">${fmt(reports.length)}</div><span class="stat-note">seluruh periode</span></article><article class="stat-card"><div class="stat-top">Unit terpakai</div><div class="stat-value">${fmt(totalUnits)}</div><span class="stat-note">berdasarkan laporan</span></article></div><div class="table-card"><div class="table-wrap module-table-wrap">${reports.length ? `<table class="stock-table module-table"><thead><tr><th>Tanggal</th><th>Nama pasien</th><th>No. RM</th><th>No. register</th><th>Dokter/operator tindakan</th><th>Operator pencatat</th><th>Jenis item</th><th>Total unit</th><th></th></tr></thead><tbody>${reports.map(r => `<tr><td>${dateID(r.date)}</td><td class="table-name">${escM(r.patientName)}</td><td>${escM(r.medicalRecord)}</td><td>${escM(r.registerNumber)}</td><td>${escM(r.operator || r.doctorOperator)}</td><td>${escM(r.recordedBy || '—')}</td><td>${(r.items || []).length}</td><td>${fmt((r.items || []).reduce((s, i) => s + Number(i.quantity || 0), 0))}</td><td><button class="btn btn-secondary btn-small" data-module-action="usage-detail" data-id="${escM(r.id)}">Detail</button></td></tr>`).join('')}</tbody></table>` : empty('▤', 'Belum ada laporan pemakaian', 'Laporan BMHP pasien yang disimpan akan tampil di sini.', '<button class="btn btn-primary btn-small" data-module-action="new-usage">＋ Buat laporan</button>')}</div></div>`;
  }
  function approvalsPage() {
    const q = state.approvalQuery || '';
    const status = state.approvalStatus || '';
    const from = state.approvalFrom || '', to = state.approvalTo || '';
    const list = [...state.approvals].filter(r => (!status || r.status === status) && (!from || r.requestDate >= from) && (!to || r.requestDate <= to) && (!q || `${r.patientName} ${r.medicalRecord} ${r.registerNumber} ${r.operator}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => String(b.requestDate).localeCompare(String(a.requestDate)));
    const statuses = ['Menunggu Persetujuan', 'Disetujui', 'Ditolak', 'Tindakan Selesai'];
    return `${moduleHeading('ADMINISTRASI PASIEN', 'Pemantauan Persetujuan BMHP Pasien', 'Pantau pengajuan, status, dan realisasi alat tanpa mengubah stok.', '<button class="btn btn-primary" data-module-action="new-approval">＋ Buat pengajuan</button>')}<div class="toolbar-card module-toolbar"><input class="field-control search-control" data-approval-search value="${escM(q)}" placeholder="Cari pasien, RM, register, operator..."><select class="field-control" data-approval-status><option value="">Semua status</option>${statuses.map(s => `<option ${status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><input class="field-control" type="date" data-approval-from value="${escM(from)}" aria-label="Tanggal mulai"><input class="field-control" type="date" data-approval-to value="${escM(to)}" aria-label="Tanggal akhir"><span class="result-count">${list.length} pengajuan</span></div><div class="table-card"><div class="table-wrap module-table-wrap">${list.length ? `<table class="stock-table module-table"><thead><tr><th>Tanggal pengajuan</th><th>Pasien</th><th>No. RM</th><th>No. register</th><th>Dokter/operator tindakan</th><th>Alat diajukan</th><th>Status</th><th>Tgl. tindakan</th><th>Operator tindakan</th><th></th></tr></thead><tbody>${list.map(r => `<tr><td>${dateID(r.requestDate)}</td><td class="table-name">${escM(r.patientName)}</td><td>${escM(r.medicalRecord)}</td><td>${escM(r.registerNumber)}</td><td>${escM(r.operator)}</td><td>${escM((r.requestedItems || []).map(i => i.name).join(', '))}</td><td><span class="module-status status-${r.status === 'Disetujui' ? 'approved' : r.status === 'Ditolak' ? 'rejected' : r.status === 'Tindakan Selesai' ? 'done' : 'pending'}">${escM(r.status)}</span></td><td>${r.procedureDate ? dateID(r.procedureDate) : '—'}</td><td>${escM(r.procedureOperator || '—')}</td><td><div class="table-actions"><button class="btn btn-secondary btn-small" data-module-action="approval-detail" data-id="${escM(r.id)}">Detail</button><button class="btn btn-secondary btn-small" data-module-action="edit-approval" data-id="${escM(r.id)}">Edit</button><button class="btn btn-danger btn-small" data-module-action="delete-approval" data-id="${escM(r.id)}">Hapus</button></div></td></tr>`).join('')}</tbody></table>` : empty('✓', 'Belum ada pengajuan', 'Buat pengajuan untuk mulai memantau persetujuan BMHP.', '<button class="btn btn-primary btn-small" data-module-action="new-approval">＋ Buat pengajuan</button>')}</div></div>`;
  }
  function quotasPage() {
    const year = Number(state.quotaYear) || new Date().getFullYear();
    const current = state.treatments.filter(t => Number(String(t.date).slice(0, 4)) === year);
    const count = type => current.filter(t => t.type === type).length;
    const card = (type, label) => { const n = count(type); return `<article class="stat-card quota-card"><div class="stat-top">${label}<i class="stat-icon">⌖</i></div><div class="stat-value">${n}<small> / 12 tindakan</small></div><span class="stat-note">Sisa ${Math.max(0, 12 - n)} tindakan</span></article>`; };
    const allYears = [...new Set([new Date().getFullYear(), ...state.treatments.map(t => Number(String(t.date).slice(0, 4))).filter(Boolean)])].sort((a, b) => b - a);
    return `${moduleHeading('PEMANTAUAN TINDAKAN', 'Kuota Coiling & EVAR', 'Kuota tahunan terpisah; hanya tindakan yang benar-benar dilakukan dihitung.', '<button class="btn btn-primary" data-module-action="new-treatment">＋ Catat tindakan</button>')}<div class="toolbar-card module-toolbar"><label class="module-inline-label">Tahun <select class="field-control" data-quota-year>${allYears.map(y => `<option ${year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label><label class="module-inline-label">Jenis <select class="field-control" data-treatment-filter><option value="">Semua tindakan</option><option value="Coiling" ${state.treatmentFilter === 'Coiling' ? 'selected' : ''}>Coiling</option><option value="EVAR" ${state.treatmentFilter === 'EVAR' ? 'selected' : ''}>EVAR</option></select></label></div><div class="stats-grid quota-stats">${card('Coiling', 'Coiling')}${card('EVAR', 'EVAR')}</div><div class="table-card"><div class="table-wrap module-table-wrap">${current.filter(t => !state.treatmentFilter || t.type === state.treatmentFilter).length ? `<table class="stock-table module-table"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Pasien</th><th>No. RM</th><th>No. register</th><th>Dokter/operator tindakan</th><th>Paket</th><th>Alat digunakan</th><th></th></tr></thead><tbody>${current.filter(t => !state.treatmentFilter || t.type === state.treatmentFilter).sort((a, b) => String(b.date).localeCompare(String(a.date))).map(t => `<tr><td>${dateID(t.date)}</td><td><span class="module-status status-done">${escM(t.type)}</span></td><td class="table-name">${escM(t.patientName)}</td><td>${escM(t.medicalRecord)}</td><td>${escM(t.registerNumber)}</td><td>${escM(t.operator)}</td><td>${escM(t.packageName || '—')}</td><td>${escM((t.items || []).map(i => i.name).join(', '))}</td><td><div class="table-actions"><button class="btn btn-secondary btn-small" data-module-action="treatment-detail" data-id="${escM(t.id)}">Detail</button><button class="btn btn-secondary btn-small" data-module-action="edit-treatment" data-id="${escM(t.id)}">Edit</button><button class="btn btn-danger btn-small" data-module-action="delete-treatment" data-id="${escM(t.id)}">Hapus</button></div></td></tr>`).join('')}</tbody></table>` : empty('⌖', 'Belum ada tindakan pada periode ini', 'Kuota baru bertambah setelah tindakan dilakukan.')}</div></div>`;
  }
  function packagesPage() {
    const list = [...state.equipmentPackages].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    return `${moduleHeading('KATALOG ALAT', 'Pengaturan Paket Alat', 'Paket berisi daftar alat administratif dan tidak terkait stok inventaris.', '<button class="btn btn-primary" data-module-action="new-package">＋ Buat paket</button>')}<div class="toolbar-card module-toolbar"><span class="result-count">${list.length} paket</span></div><div class="launcher-grid">${list.length ? list.map(p => `<article class="launcher-card package-card"><div class="app-icon">▤</div><div class="launcher-actions"><button class="icon-mini" title="Edit" data-module-action="edit-package" data-id="${escM(p.id)}">✎</button><button class="icon-mini" title="Hapus" data-module-action="delete-package" data-id="${escM(p.id)}">×</button></div><h3>${escM(p.name)}</h3><p>${escM((p.items || []).map(i => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`).join(' · '))}</p><div class="launcher-meta"><span>${escM(p.category)}</span><span>${(p.items || []).length} komponen</span></div></article>`).join('') : empty('▤', 'Belum ada paket alat', 'Buat paket untuk mengisi daftar alat pada pengajuan atau tindakan.', '<button class="btn btn-primary btn-small" data-module-action="new-package">＋ Buat paket</button>')}</div>`;
  }
  function filteredVendorHistory() {
    const q = (state.historyQuery || '').toLowerCase(), from = state.historyFrom || '', to = state.historyTo || '';
    return [...(state.vendorUsageHistory || [])]
      .filter(t => (!from || t.date >= from) && (!to || t.date <= to) && (!q || `${t.productName} ${t.code} ${t.location}`.toLowerCase().includes(q)))
      .sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
  }
  function filteredAdminHistory() {
    const q = (state.historyQuery || '').toLowerCase(), type = state.historyType || '', from = state.historyFrom || '', to = state.historyTo || '';
    return [...state.transactions]
      .filter(t => (!type || t.type === type) && (!from || t.date >= from) && (!to || t.date <= to) && (!q || `${t.productName} ${t.code} ${t.patientName || ''} ${t.medicalRecord || ''} ${t.operator || ''} ${t.referenceId || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
  }
  function vendorUsageHistoryPage() {
    const q = state.historyQuery || '', from = state.historyFrom || '', to = state.historyTo || '';
    const list = filteredVendorHistory();
    return `${moduleHeading('RIWAYAT PEMAKAIAN BARANG', 'Riwayat Pemakaian', 'Riwayat hanya menampilkan item milik vendor Anda; informasi pasien tidak disertakan.')}<div class="toolbar-card module-toolbar"><input class="field-control search-control" data-history-search value="${escM(q)}" placeholder="Cari nama atau kode barang..."><input class="field-control" type="date" data-history-from value="${escM(from)}" aria-label="Tanggal mulai"><input class="field-control" type="date'" data-history-to value="${escM(to)}" aria-label="Tanggal akhir"><button class="btn btn-secondary btn-small" data-module-action="export-history">↓ Export CSV</button><span class="result-count">${list.length} transaksi</span></div><div class="table-card"><div class="table-wrap module-table-wrap">${list.length ? `<table class="stock-table module-table"><thead><tr><th>Tanggal</th><th>Produk</th><th>Lokasi</th><th>Jumlah</th></tr></thead><tbody>${list.map(t => `<tr><td>${dateID(t.date)}</td><td class="table-name">${escM(t.productName)}<br><span class="table-code">${escM(t.code)}</span></td><td>${escM(t.location || '—')}</td><td>−${fmt(t.quantity)} ${escM(t.unit || 'unit')}</td></tr>`).join('')}</tbody></table>` : empty('↘', 'Belum ada riwayat pemakaian', 'Pemakaian item vendor Anda akan tampil di sini tanpa data identitas pasien.')}</div></div>`;
  }
  function historyPage() {
    if (currentUserProfile?.role === 'vendor') return vendorUsageHistoryPage();
    const q = state.historyQuery || '', type = state.historyType || '', from = state.historyFrom || '', to = state.historyTo || '';
    const list = filteredAdminHistory();
    const types = [...new Set(state.transactions.map(t => t.type))];
    return `${moduleHeading('AUDIT STOK', 'Riwayat Transaksi', 'Cari dan telusuri pergerakan stok inventaris.', '')}<div class="toolbar-card module-toolbar"><input class="field-control search-control" data-history-search value="${escM(q)}" placeholder="Cari produk, pasien, RM, operator, ID laporan..."><select class="field-control" data-history-type><option value="">Semua jenis</option>${types.map(t => `<option value="${escM(t)}" ${type === t ? 'selected' : ''}>${escM(txLabel(t))}</option>`).join('')}</select><input class="field-control" type="date" data-history-from value="${escM(from)}" aria-label="Tanggal mulai"><input class="field-control" type="date" data-history-to value="${escM(to)}" aria-label="Tanggal akhir"><button class="btn btn-secondary btn-small" data-module-action="export-history">↓ Export CSV</button><span class="result-count">${list.length} transaksi</span></div><div class="table-card"><div class="table-wrap module-table-wrap">${list.length ? `<table class="stock-table module-table"><thead><tr><th>Tanggal & waktu</th><th>Jenis transaksi</th><th>Produk</th><th>Lokasi</th><th>Jumlah</th><th>Pasien / No. RM</th><th>Dokter/operator tindakan</th><th>Operator pencatat</th><th>ID laporan</th></tr></thead><tbody>${list.map(t => `<tr><td>${dateTime(t.createdAt || t.date)}</td><td>${escM(txLabel(t.type))}</td><td class="table-name">${escM(t.productName)}<br><span class="table-code">${escM(t.code)}</span></td><td>${escM(t.locationText || t.from || t.to || '—')}</td><td>${t.type === 'STOCK_OUT' || t.type === 'PATIENT_USAGE' ? '−' : '+'}${fmt(t.quantity)}</td><td>${escM(t.patientName || '—')} ${t.medicalRecord ? `· ${escM(t.medicalRecord)}` : ''}</td><td>${escM(t.doctorOperator || t.operator || '—')}</td><td>${escM(t.actorName || t.actorEmail || '—')}</td><td>${escM(t.referenceId || '—')}</td></tr>`).join('')}</tbody></table>` : empty('↺', 'Belum ada transaksi', 'Transaksi inventaris yang tercatat akan muncul di sini.')}</div></div>`;
  }
  function exportHistoryCsv() {
    if (currentUserProfile?.role === 'vendor') {
      const rows = [['Tanggal', 'Produk', 'Kode Barang', 'Lokasi', 'Jumlah', 'Satuan']];
      filteredVendorHistory().forEach(t => rows.push([dateTime(t.createdAt || t.date), t.productName, t.code, t.location, `-${t.quantity}`, t.unit || 'unit']));
      downloadCsv('riwayat-pemakaian-vendor.csv', rows);
    } else if (currentUserProfile?.role === 'admin') {
      const rows = [['Tanggal & waktu', 'Jenis transaksi', 'Nama barang', 'Kode barang', 'Lokasi', 'Jumlah', 'Nama pasien', 'Nomor RM', 'Dokter/operator tindakan', 'Operator pencatat', 'ID laporan']];
      filteredAdminHistory().forEach(t => rows.push([dateTime(t.createdAt || t.date), txLabel(t.type), t.productName, t.code, t.locationText || t.from || t.to || '', `${t.type === 'STOCK_OUT' || t.type === 'PATIENT_USAGE' ? '-' : '+'}${t.quantity}`, t.patientName, t.medicalRecord, t.doctorOperator || t.operator, t.actorName || t.actorEmail, t.referenceId]));
      downloadCsv('riwayat-transaksi.csv', rows);
    } else return;
    toast('CSV riwayat berhasil diunduh.');
  }
  const originalRender = render;
  render = function() {
    if (!canAccessPage(state.page)) state.page = currentUserProfile?.role === 'vendor' ? 'inventory' : 'dashboard';
    applyRoleNavigation();
    if (modulePages[state.page]) {
      const [title, pageFn] = modulePages[state.page];
      $('#pageCrumb').textContent = title; $('#content').innerHTML = pageFn(); $('#navCount').textContent = activeProducts().length;
      document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === state.page));
    } else originalRender();
  };
  const originalNavigate = navigate;
  navigate = function(page) { originalNavigate(page); };

  function openModuleModal(title, description, html, onSubmit, buttonText = 'Simpan') {
    const root = $('#modalRoot');
    const modalClass = title.includes('Laporan Pemakaian BMHP') ? ' module-modal-usage' : '';
    root.innerHTML = `<div class="modal-backdrop"><section class="modal module-modal${modalClass}" role="dialog" aria-modal="true"><div class="modal-head"><div><h2>${escM(title)}</h2><p>${escM(description)}</p></div><button class="modal-close" type="button" data-close-module>×</button></div><div class="modal-body"><form id="moduleForm">${html}<div class="modal-actions"><button class="btn btn-primary" type="submit">${buttonText}</button></div></form></div></section></div>`;
    const form = $('#moduleForm');
    form.addEventListener('submit', async e => { e.preventDefault(); const button = form.querySelector('[type="submit"]'); if (button.disabled) return; button.disabled = true; button.textContent = 'Menyimpan…'; try { await onSubmit(form); } catch (error) { toast(error.message || 'Tidak dapat menyimpan data.', true); button.disabled = false; button.textContent = buttonText; } });
    $('[data-close-module]', root).addEventListener('click', () => { root.innerHTML = ''; });
    root.addEventListener('click', e => { if (e.target.classList.contains('modal-backdrop')) root.innerHTML = ''; }, { once: true });
         root.addEventListener('click', moduleRowActions);
     root.addEventListener('change', moduleRowActions);

  }
  function moduleRowActions(e) {
    const add = e.target.closest('[data-add-item]');
    if (add) { const list = $(`[data-item-list="${add.dataset.addItem}"]`, $('#modalRoot')); const row = document.createElement('div'); row.className = 'module-item-row'; row.innerHTML = '<input class="form-input" data-item-name placeholder="Nama alat" required><input class="form-input qty-input" data-item-quantity type="number" min="1" step="1" value="1" aria-label="Jumlah"><input class="form-input note-input" data-item-note placeholder="Jumlah/keterangan"><button class="icon-mini" type="button" data-remove-item aria-label="Hapus baris">×</button>'; list.append(row); row.querySelector('[data-item-name]').focus(); }
    if (e.target.closest('[data-remove-item]')) { const list = e.target.closest('.module-item-list'); if (list.querySelectorAll('.module-item-row').length > 1) e.target.closest('.module-item-row').remove(); else toast('Minimal satu baris alat harus tersedia.', true); }
         if (e.target.matches('[name="type"]') && $('#moduleForm [data-package-fill="treatment"]')) {
       const selector = $('#moduleForm [data-package-fill="treatment"]');
       const selectedId = selector.value;
       const categories = e.target.value ? [e.target.value, 'Umum'] : ['Coiling', 'EVAR', 'Umum'];
       selector.innerHTML = packageOptions(categories, selectedId);
       if (selector.value !== selectedId) selector.value = '';
     }
     const packageSelector = e.target.closest('[data-package-fill]');
     if (packageSelector) {
       const list = $(`#moduleForm [data-item-list="${packageSelector.dataset.packageFill}"]`);
       const pack = state.equipmentPackages.find(p => p.id === packageSelector.value);
       if (list && pack) {
         list.innerHTML = '';
         (pack.items || []).forEach(item => {
           const row = document.createElement('div'); row.className = 'module-item-row';
           row.innerHTML = `<input class="form-input" data-item-name placeholder="Nama alat" value="${escM(item.name)}" required><input class="form-input qty-input" data-item-quantity type="number" min="1" step="1" value="${Number(item.quantity) || 1}" aria-label="Jumlah"><input class="form-input note-input" data-item-note placeholder="Jumlah/keterangan" value="${escM(item.note || '')}"><button class="icon-mini" type="button" data-remove-item aria-label="Hapus baris">×</button>`;
           list.append(row);
         });
       }
       const form = $('#moduleForm');
       const nameField = packageSelector.dataset.packageNameField;
       const idField = packageSelector.dataset.packageIdField;
       if (nameField && form.elements[nameField]) form.elements[nameField].value = pack?.name || '';
       if (idField && form.elements[idField]) form.elements[idField].value = pack?.id || '';
     }

  }
  function patientFields(record = {}, dateName = 'date', dateLabel = 'Tanggal') { return `<div class="form-grid">${inputM(dateLabel, dateName, record[dateName] || dateNow(), 'date', true)}${inputM('Nama pasien', 'patientName', record.patientName || '', 'text', true)}${inputM('Nomor RM', 'medicalRecord', record.medicalRecord || '', 'text', true)}${inputM('Nomor register', 'registerNumber', record.registerNumber || '', 'text', true)}${doctorOperatorSelect('operator', record.operator || record.doctorOperator || '')}<label class="module-field full"><span>Keterangan tambahan (opsional)</span><textarea class="form-input textarea" name="notes">${escM(record.notes || '')}</textarea></label></div>`; }
  async function saveSnapshotTransaction(report, items) {
    if (!firebaseReady || !firestoreStateRef) throw Error('Firestore belum siap. Coba kembali setelah koneksi tersedia.');
    const txRefs = items.map(() => firestore.collection('transactions').doc());
    const snapshotRef = firestoreStateRef;
    let committedTransactions = [];
    await firestore.runTransaction(async transaction => {
      const snapshot = await transaction.get(snapshotRef);
      if (!snapshot.exists) throw Error('Snapshot inventaris belum tersedia di Firestore.');
      const data = snapshot.data();
      const products = Array.isArray(data.products) ? data.products.map(p => ({ ...p, stock: { ...(p.stock || {}) }, firebaseLocations: { ...(p.firebaseLocations || {}) }, firebaseLocationDates: { ...(p.firebaseLocationDates || {}) } })) : [];
      const nextTransactions = Array.isArray(data.transactions) ? [...data.transactions] : [];
      const reports = Array.isArray(data.usageReports) ? [...data.usageReports] : [];
      if (reports.some(r => r.id === report.id)) return;
      const resolved = items.map(item => {
        const p = products.find(x => x.id === item.productId || x.code === item.code);
        if (!p) throw Error(`Barang ${item.name} tidak ditemukan dalam data Firestore.`);
        const available = Number(p.stock?.[item.location]) || 0;
        if (available < item.quantity) throw Error(`Stok ${item.name} di ${item.location} tidak cukup (tersedia ${fmt(available)}). Tidak ada perubahan yang disimpan.`);
        return { item, p, available };
      });
      const refsToRead = [];
      resolved.forEach(({ item, p }) => {
        let id = p.firebaseLocations[item.location];
        if (!id) { id = firestore.collection('inventory').doc().id; p.firebaseLocations[item.location] = id; }
        refsToRead.push({ ref: firestore.collection('inventory').doc(id), item, p });
      });
      const inventoryDocs = [];
      for (const entry of refsToRead) inventoryDocs.push({ ...entry, snap: await transaction.get(entry.ref) });
      const now = new Date().toISOString();
      committedTransactions = [];
      resolved.forEach(({ item, p, available }, index) => {
        const next = available - item.quantity;
        p.stock[item.location] = next;
        const doc = inventoryDocs[index];
        const date = doc.snap.exists ? (doc.snap.data().date || now) : now;
                 transaction.set(doc.ref, { code: p.code, name: p.name, location: item.location, stock: next, type: 'inventory', vendor: p.vendor || '', ...(p.vendorId ? { vendorId: p.vendorId } : {}), date }, { merge: true });
                   const tx = { id: txRefs[index].id, type: 'PATIENT_USAGE', productId: p.id, productName: p.name, code: p.code, vendorId: p.vendorId || '', quantity: item.quantity, unit: item.unit || 'unit', from: item.location, to: '', locationText: item.location, date: report.date, createdAt: now, reason: 'Pemakaian Pasien', notes: report.notes || '', patientName: report.patientName, medicalRecord: report.medicalRecord, registerNumber: report.registerNumber, operator: report.operator, doctorOperator: report.doctorOperator || report.operator, referenceId: report.id, reportId: report.id, actorUid: currentUserProfile.uid, actorName: currentUserProfile.nurseName || currentUserProfile.email || 'Administrator', actorEmail: currentUserProfile.email || '', actorRole: currentUserProfile.role };
          nextTransactions.push(tx); committedTransactions.push(tx); transaction.set(txRefs[index], tx);
          const audit = stockAuditRecord({ id: tx.id, action: 'PATIENT_USAGE', product: p, quantity: item.quantity, from: item.location, before: { [item.location]: available }, after: { [item.location]: next }, notes: report.notes || '', doctorOperator: report.doctorOperator || report.operator });
          transaction.set(firestore.collection('stockAudit').doc(tx.id), audit);
          if (p.vendorId) transaction.set(firestore.collection('vendorUsageHistory').doc(tx.id), { id: tx.id, type: 'PATIENT_USAGE', vendorId: p.vendorId, productId: p.id, productName: p.name, code: p.code, quantity: item.quantity, unit: item.unit || 'unit', location: item.location, date: report.date, createdAt: now });

      });
      reports.push(report);
      transaction.set(snapshotRef, { ...data, products, transactions: nextTransactions, usageReports: reports, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    });
    return committedTransactions;
  }
  function newUsage() {
    const products = activeProducts();
    if (!products.length) { toast('Tambahkan barang inventaris sebelum membuat laporan.', true); return; }
    const productOptions = `<option value="">Pilih barang inventaris</option>${products.map(p => `<option value="${escM(p.id)}">${escM(p.name)} · ${escM(p.code)}</option>`).join('')}`;
    const locationOptions = `<option value="">Pilih lokasi</option>${LOCATIONS.map(l => `<option value="${escM(l)}">${escM(l)}</option>`).join('')}`;
    const row = () => `<tr class="usage-item-row"><td><select class="form-input usage-product">${productOptions}</select></td>${LOCATIONS.map(l => `<td class="usage-stock-cell" data-stock-location="${escM(l)}">—</td>`).join('')}<td><select class="form-input usage-location">${locationOptions}</select></td><td><input class="form-input qty-input usage-qty" type="number" min="1" step="1" aria-label="Jumlah"></td><td><input class="form-input unit-input usage-unit" value="unit" aria-label="Satuan"></td><td><button class="icon-mini" type="button" data-remove-usage aria-label="Hapus item">×</button></td></tr>`;
    const html = `<div class="form-grid">${inputM('Tanggal pemakaian', 'date', dateNow(), 'date', true)}${inputM('Nama pasien', 'patientName', '', 'text', true)}${inputM('Nomor RM', 'medicalRecord', '', 'text', true)}${inputM('Nomor register', 'registerNumber', '', 'text', true)}${doctorOperatorSelect('operator')}${entryOperatorSelect('recordedBy')}<label class="module-field full"><span>Keterangan tambahan</span><textarea name="notes" class="form-input textarea"></textarea></label></div><h3 class="module-subtitle">Daftar item BMHP</h3><div class="usage-table-wrap"><table class="stock-table usage-picker-table"><thead><tr><th>Nama barang</th>${LOCATIONS.map(l => `<th>Stok ${escM(l)}</th>`).join('')}<th>Lokasi ambil</th><th>Jumlah</th><th>Satuan</th><th></th></tr></thead><tbody data-usage-list>${row()}</tbody></table></div><button class="btn btn-secondary btn-small" type="button" data-add-usage>＋ Tambah item</button><div class="module-modal-actions"><button class="btn btn-secondary" type="reset">Reset form</button></div>`;
    openModuleModal('Laporan Pemakaian BMHP', 'Pilih barang untuk melihat stok di semua lokasi. Stok semua item diperiksa dan dikurangi sebagai satu transaksi atomik.', html, async form => {
      const rows = [...form.querySelectorAll('.usage-item-row')];
             const entries = [];
       rows.forEach(rowEl => {
        const productId = rowEl.querySelector('.usage-product').value;
        const location = rowEl.querySelector('.usage-location').value;
        const quantityValue = rowEl.querySelector('.usage-qty').value.trim();
        const unit = rowEl.querySelector('.usage-unit').value.trim();
        if (!productId && !location && !quantityValue) return;
        entries.push({ productId, location, quantity: Number(quantityValue), unit });
      });
             if (!entries.length || entries.some(i => !i.productId || !LOCATIONS.includes(i.location) || !Number.isInteger(i.quantity) || i.quantity < 1 || !i.unit)) throw Error('Lengkapi nama barang, lokasi, jumlah, dan satuan pada setiap baris yang digunakan.');
       const duplicateKeys = entries.map(i => `${i.productId}::${i.location}`);
       if (new Set(duplicateKeys).size !== duplicateKeys.length) throw Error('Barang dan lokasi yang sama hanya boleh muncul sekali dalam satu laporan.');
       const report = { id: uid(), date: form.elements.date.value, patientName: form.elements.patientName.value.trim(), medicalRecord: form.elements.medicalRecord.value.trim(), registerNumber: form.elements.registerNumber.value.trim(), operator: form.elements.operator.value, doctorOperator: form.elements.operator.value, recordedBy: form.elements.recordedBy.value, notes: form.elements.notes.value.trim(), createdAt: new Date().toISOString(), items: entries.map(i => { const p = state.products.find(x => x.id === i.productId); return { productId: p?.id, code: p?.code, name: p?.name, location: i.location, quantity: i.quantity, unit: i.unit }; }) };
      if (!report.patientName || !report.medicalRecord || !report.registerNumber || !report.recordedBy) throw Error('Lengkapi informasi pasien dan pilih petugas entry.');
             const savedTransactions = await saveSnapshotTransaction(report, report.items);
       const localProducts = state.products;
       report.items.forEach(item => { const p = localProducts.find(x => x.id === item.productId || x.code === item.code); if (p) p.stock[item.location] = (Number(p.stock[item.location]) || 0) - item.quantity; });
       state.usageReports.push(report);
       state.transactions.push(...savedTransactions);
      $('#modalRoot').innerHTML = ''; render(); toast('Laporan pemakaian tersimpan dan stok telah dikurangi.');
    }, 'Simpan laporan');
    const modalRoot = $('#modalRoot');
    const refreshRowStocks = rowEl => {
      const product = products.find(p => p.id === rowEl.querySelector('.usage-product').value);
      rowEl.querySelectorAll('[data-stock-location]').forEach(cell => { const location = cell.dataset.stockLocation; cell.textContent = product ? fmt(product.stock?.[location]) : '—'; });
    };
    modalRoot.addEventListener('change', e => { if (e.target.matches('.usage-product')) refreshRowStocks(e.target.closest('.usage-item-row')); });
    modalRoot.addEventListener('reset', () => setTimeout(() => modalRoot.querySelectorAll('.usage-item-row').forEach(refreshRowStocks), 0));
    modalRoot.addEventListener('click', e => {
      if (e.target.closest('[data-add-usage]')) { const list = $('#moduleForm [data-usage-list]'); list.insertAdjacentHTML('beforeend', row()); }
      if (e.target.closest('[data-remove-usage]')) { const list = $('#moduleForm [data-usage-list]'); if (list.children.length > 1) e.target.closest('.usage-item-row').remove(); else toast('Minimal satu item harus tersedia.', true); }
    });
  }
  function showDetails(title, fields, items, extra = '') {
    const html = `<div class="module-detail-grid">${fields.map(([label, value]) => `<div><small>${escM(label)}</small><b>${escM(value || '—')}</b></div>`).join('')}</div>${extra}<h3 class="module-subtitle">Daftar alat / item</h3><div class="module-detail-items">${itemRowsHTML(items)}</div>`;
    openModuleModal(title, 'Rincian tersimpan sebagai snapshot historis.', html, () => {}, 'Tutup');
    $('#moduleForm').addEventListener('submit', e => { e.preventDefault(); $('#modalRoot').innerHTML = ''; });
  }
  function newApproval() {
         const html = `${patientFields({}, 'requestDate', 'Tanggal pengajuan')}<h3 class="module-subtitle">Alat yang diajukan</h3>${packageSelect('Isi alat dari paket (opsional)', 'requested', ['Coiling', 'EVAR', 'Umum'], '', 'requestedPackageName', 'requestedPackageId')}<input type="hidden" name="requestedPackageName"><input type="hidden" name="requestedPackageId">${equipmentRows([{ name: '', quantity: 1, note: '' }], 'requested')}<label class="module-field"><span>Keterangan tambahan</span><textarea class="form-input textarea" name="notes"></textarea></label>`;

    openModuleModal('Buat pengajuan BMHP', 'Pengajuan bersifat administratif dan tidak mengubah stok.', html, async form => {
      const items = parseEquipment(form); if (!items.length) throw Error('Tambahkan minimal satu alat yang diajukan.');
             const rec = { id: uid(), requestDate: form.elements.requestDate.value, patientName: form.elements.patientName.value.trim(), medicalRecord: form.elements.medicalRecord.value.trim(), registerNumber: form.elements.registerNumber.value.trim(), operator: form.elements.operator.value.trim(), requestedItems: items, requestedPackageId: form.elements.requestedPackageId.value, requestedPackageName: form.elements.requestedPackageName.value, status: 'Menunggu Persetujuan', statusHistory: [{ status: 'Menunggu Persetujuan', at: new Date().toISOString() }], notes: form.elements.notes.value.trim(), createdAt: new Date().toISOString(), procedureDate: '', procedureOperator: '', realizedItems: [], realizationNotes: '' };

      if (!rec.patientName || !rec.medicalRecord || !rec.registerNumber || !rec.operator) throw Error('Lengkapi informasi pasien dan operator.');
      state.approvals.push(rec); saveModuleState(); $('#modalRoot').innerHTML = ''; render(); toast('Pengajuan BMHP tersimpan.');
    }, 'Simpan pengajuan');
    $('#modalRoot').addEventListener('change', moduleRowActions);
  }
  function approvalDetails(r) {
    const html = `<div class="module-detail-grid"><div><small>Tanggal pengajuan</small><b>${dateID(r.requestDate)}</b></div><div><small>Pasien</small><b>${escM(r.patientName)}</b></div><div><small>No. RM / register</small><b>${escM(r.medicalRecord)} / ${escM(r.registerNumber)}</b></div><div><small>Dokter/operator tindakan</small><b>${escM(r.operator || r.doctorOperator)}</b></div><div><small>Status</small><b>${escM(r.status)}</b></div><div><small>Tanggal tindakan</small><b>${r.procedureDate ? dateID(r.procedureDate) : '—'}</b></div><div><small>Dokter/operator tindakan</small><b>${escM(r.procedureOperator || '—')}</b></div></div><h3 class="module-subtitle">Alat diajukan</h3><div class="module-detail-items">${itemRowsHTML(r.requestedItems)}</div>${r.realizedItems?.length ? `<h3 class="module-subtitle">Realisasi alat</h3><div class="module-detail-items">${itemRowsHTML(r.realizedItems)}</div>` : ''}<h3 class="module-subtitle">Riwayat status</h3><div class="module-status-history">${(r.statusHistory || []).map(h => `<div><b>${escM(h.status)}</b><small>${dateTime(h.at)}</small></div>`).join('')}</div><div class="module-modal-actions"><button class="btn btn-secondary" type="button" data-approval-action="status" data-id="${escM(r.id)}">Ubah status</button>${r.status !== 'Tindakan Selesai' ? '<button class="btn btn-primary" type="button" data-approval-action="realize" data-id="'+escM(r.id)+'">Isi realisasi</button>' : ''}</div>`;
    openModuleModal('Detail pengajuan BMHP', r.patientName, html, () => {}, 'Tutup');
    $('#moduleForm').addEventListener('submit', e => { e.preventDefault(); $('#modalRoot').innerHTML = ''; });
    $('#moduleForm').addEventListener('click', e => { const btn = e.target.closest('[data-approval-action]'); if (!btn) return; const action = btn.dataset.approvalAction; $('#modalRoot').innerHTML = ''; if (action === 'status') changeApprovalStatus(r); else realizeApproval(r); });
  }
  function editApproval(r) {
    const statuses = ['Menunggu Persetujuan', 'Disetujui', 'Ditolak', 'Tindakan Selesai'];
    const statusOptions = statuses.map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('');
         const requestedPack = r.requestedPackageId || state.equipmentPackages.find(p => p.name === r.requestedPackageName)?.id || '';
     const realizedPack = r.realizedPackageId || state.equipmentPackages.find(p => p.name === r.realizedPackageName)?.id || '';
     const html = `${patientFields(r, 'requestDate', 'Tanggal pengajuan')}${selectM('Status pengajuan', 'status', statusOptions, true)}<h3 class="module-subtitle">Alat yang diajukan</h3>${packageSelect('Isi alat dari paket (opsional)', 'requested', ['Coiling', 'EVAR', 'Umum'], requestedPack, 'requestedPackageName', 'requestedPackageId')}<input type="hidden" name="requestedPackageName" value="${escM(r.requestedPackageName || '')}"><input type="hidden" name="requestedPackageId" value="${escM(r.requestedPackageId || '')}">${equipmentRows(r.requestedItems?.length ? r.requestedItems : [{ name: '', quantity: 1, note: '' }], 'requested')}<label class="module-field"><span>Keterangan pengajuan</span><textarea class="form-input textarea" name="notes">${escM(r.notes || '')}</textarea></label><h3 class="module-subtitle">Realisasi tindakan (opsional)</h3><div class="form-grid">${inputM('Tanggal tindakan', 'procedureDate', r.procedureDate || '', 'date')}${doctorOperatorSelect('procedureOperator', r.procedureOperator || '')}</div>${packageSelect('Isi realisasi dari paket (opsional)', 'realized', ['Coiling', 'EVAR', 'Umum'], realizedPack, 'realizedPackageName', 'realizedPackageId')}<input type="hidden" name="realizedPackageName" value="${escM(r.realizedPackageName || '')}"><input type="hidden" name="realizedPackageId" value="${escM(r.realizedPackageId || '')}">${equipmentRows(r.realizedItems?.length ? r.realizedItems : [{ name: '', quantity: 1, note: '' }], 'realized')}<label class="module-field"><span>Keterangan realisasi</span><textarea class="form-input textarea" name="realizationNotes">${escM(r.realizationNotes || '')}</textarea></label>`;

    openModuleModal('Edit pengajuan BMHP', 'Perbarui identitas pasien, alat, status, dan data realisasi.', html, async form => {
      const requestedItems = parseEquipment(form, 'requested');
      const realizedItems = parseEquipment(form, 'realized');
      const nextStatus = form.elements.status.value;
      if (!requestedItems.length) throw Error('Masukkan minimal satu alat yang diajukan.');
      if (!form.elements.patientName.value.trim() || !form.elements.medicalRecord.value.trim() || !form.elements.registerNumber.value.trim() || !form.elements.operator.value.trim()) throw Error('Lengkapi informasi pasien dan operator.');
      if (nextStatus === 'Tindakan Selesai' && (!form.elements.procedureDate.value || !realizedItems.length)) throw Error('Status Tindakan Selesai memerlukan tanggal dan alat realisasi.');
             r.requestDate = form.elements.requestDate.value; r.patientName = form.elements.patientName.value.trim(); r.medicalRecord = form.elements.medicalRecord.value.trim(); r.registerNumber = form.elements.registerNumber.value.trim(); r.operator = form.elements.operator.value.trim(); r.requestedItems = requestedItems; r.requestedPackageName = form.elements.requestedPackageName.value; r.requestedPackageId = form.elements.requestedPackageId.value; r.notes = form.elements.notes.value.trim();
       r.procedureDate = form.elements.procedureDate.value; r.procedureOperator = form.elements.procedureOperator.value.trim(); r.realizedItems = realizedItems; r.realizedPackageName = form.elements.realizedPackageName.value; r.realizedPackageId = form.elements.realizedPackageId.value; r.realizationNotes = form.elements.realizationNotes.value.trim();

      if (r.status !== nextStatus) { r.status = nextStatus; r.statusHistory ||= []; r.statusHistory.push({ status: nextStatus, at: new Date().toISOString() }); }
      r.updatedAt = new Date().toISOString(); saveModuleState(); $('#modalRoot').innerHTML = ''; render(); toast('Riwayat persetujuan diperbarui.');
    }, 'Simpan perubahan');
    $('#modalRoot').addEventListener('change', moduleRowActions);
  }
  function changeApprovalStatus(r) {
    const options = ['Menunggu Persetujuan', 'Disetujui', 'Ditolak', 'Tindakan Selesai'].map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('');
    openModuleModal('Ubah status pengajuan', r.patientName, `${selectM('Status', 'status', options, true)}<p class="form-hint">Status Tindakan Selesai sebaiknya disimpan melalui formulir realisasi.</p>`, async form => {
      const next = form.elements.status.value;
      if (next === 'Tindakan Selesai' && !r.procedureDate) throw Error('Isi realisasi tindakan sebelum memilih status selesai.');
      r.status = next; r.statusHistory.push({ status: next, at: new Date().toISOString() }); saveModuleState(); $('#modalRoot').innerHTML = ''; render(); toast('Status dan riwayat perubahan tersimpan.');
    });
  }
  function realizeApproval(r) {
         const realizedPack = r.realizedPackageId || state.equipmentPackages.find(p => p.name === r.realizedPackageName)?.id || '';
     const html = `<div class="form-grid">${inputM('Tanggal tindakan', 'procedureDate', r.procedureDate || dateNow(), 'date', true)}${doctorOperatorSelect('procedureOperator', r.procedureOperator || '')}</div><h3 class="module-subtitle">Alat yang benar-benar digunakan</h3>${packageSelect('Isi realisasi dari paket (opsional)', 'realized', ['Coiling', 'EVAR', 'Umum'], realizedPack, 'realizedPackageName', 'realizedPackageId')}<input type="hidden" name="realizedPackageName" value="${escM(r.realizedPackageName || '')}"><input type="hidden" name="realizedPackageId" value="${escM(r.realizedPackageId || '')}">${equipmentRows(r.realizedItems?.length ? r.realizedItems : [{ name: '', quantity: 1, note: '' }], 'realized')}<label class="module-field"><span>Keterangan realisasi</span><textarea class="form-input textarea" name="realizationNotes">${escM(r.realizationNotes || '')}</textarea></label>`;

    openModuleModal('Realisasi tindakan', r.patientName, html, async form => {
      const items = parseEquipment(form); if (!items.length) throw Error('Masukkan alat yang benar-benar digunakan.');
      const date = form.elements.procedureDate.value; if (!date) throw Error('Tanggal tindakan wajib diisi.');
             r.procedureDate = date; r.procedureOperator = form.elements.procedureOperator.value.trim(); r.realizedItems = items; r.realizedPackageName = form.elements.realizedPackageName.value; r.realizedPackageId = form.elements.realizedPackageId.value; r.realizationNotes = form.elements.realizationNotes.value.trim(); r.status = 'Tindakan Selesai'; r.statusHistory.push({ status: 'Tindakan Selesai', at: new Date().toISOString() });

      saveModuleState(); $('#modalRoot').innerHTML = ''; render(); toast('Realisasi dan status tindakan tersimpan.');
    }, 'Simpan realisasi');
  }
  function newTreatment(record = null) {
         const selectedPack = record?.packageId || state.equipmentPackages.find(p => p.name === record?.packageName)?.id || '';
     const treatmentCategories = record?.type ? [record.type, 'Umum'] : ['Coiling', 'EVAR', 'Umum'];
     const typeOptions = ['Coiling', 'EVAR'].map(t => `<option ${record?.type === t ? 'selected' : ''}>${t}</option>`).join('');
     const html = `<div class="form-grid">${selectM('Jenis tindakan', 'type', `<option value="">Pilih jenis</option>${typeOptions}`, true)}${inputM('Tanggal tindakan', 'date', record?.date || dateNow(), 'date', true)}${inputM('Nama pasien', 'patientName', record?.patientName || '', 'text', true)}${inputM('Nomor RM', 'medicalRecord', record?.medicalRecord || '', 'text', true)}${inputM('Nomor register', 'registerNumber', record?.registerNumber || '', 'text', true)}${doctorOperatorSelect('operator', record?.operator || '')}${packageSelect('Paket alat (opsional)', 'treatment', treatmentCategories, selectedPack, 'packageName', 'packageId')}<input type="hidden" name="packageName" value="${escM(record?.packageName || '')}"><input type="hidden" name="packageId" value="${escM(record?.packageId || '')}"></div><h3 class="module-subtitle">Alat yang digunakan</h3>${equipmentRows(record?.items?.length ? record.items : [{ name: '', quantity: 1, note: '' }], 'treatment')}<label class="module-field"><span>Keterangan tambahan</span><textarea class="form-input textarea" name="notes">${escM(record?.notes || '')}</textarea></label>`;

    openModuleModal(record ? 'Edit tindakan Coiling / EVAR' : 'Catat tindakan Coiling / EVAR', 'Simpan hanya setelah tindakan benar-benar dilakukan. Kuota maksimum 12 per jenis dan tahun.', html, async form => {
      const type = form.elements.type.value, date = form.elements.date.value; if (!['Coiling', 'EVAR'].includes(type)) throw Error('Pilih Coiling atau EVAR.');
      const items = parseEquipment(form, 'treatment'); if (!items.length) throw Error('Masukkan minimal satu alat yang digunakan.');
      const year = Number(date.slice(0, 4)); const count = state.treatments.filter(t => t.id !== record?.id && t.type === type && Number(String(t.date).slice(0, 4)) === year).length;
      if (count >= 12) throw Error(`Kuota ${type} tahun ${year} sudah mencapai 12 tindakan.`);
             const rec = { ...record, id: record?.id || uid(), type, date, patientName: form.elements.patientName.value.trim(), medicalRecord: form.elements.medicalRecord.value.trim(), registerNumber: form.elements.registerNumber.value.trim(), operator: form.elements.operator.value.trim(), packageName: form.elements.packageName.value.trim(), packageId: form.elements.packageId.value, items, notes: form.elements.notes.value.trim(), createdAt: record?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };

      if (!rec.patientName || !rec.medicalRecord || !rec.registerNumber || !rec.operator) throw Error('Lengkapi seluruh informasi pasien dan operator.');
      if (record) state.treatments[state.treatments.findIndex(t => t.id === record.id)] = rec; else state.treatments.push(rec);
      saveModuleState(); $('#modalRoot').innerHTML = ''; render(); toast(record ? 'Riwayat tindakan diperbarui; kuota dihitung ulang.' : `${type} tersimpan pada kuota ${year}.`);
    }, record ? 'Simpan perubahan' : 'Simpan tindakan');
    $('#modalRoot').addEventListener('change', moduleRowActions);
  }
  function editPackage(record = null) {
    const categories = ['Coiling', 'EVAR', 'Umum'];
    const html = `<div class="form-grid">${inputM('Nama paket', 'name', record?.name || '', 'text', true)}${selectM('Kategori paket', 'category', categories.map(c => `<option ${record?.category === c ? 'selected' : ''}>${c}</option>`).join(''), true)}</div><h3 class="module-subtitle">Komponen alat</h3>${equipmentRows(record?.items?.length ? record.items : [{ name: '', quantity: 1, note: '' }], 'package')}`;
    openModuleModal(record ? 'Ubah paket alat' : 'Buat paket alat', 'Perubahan paket tidak mengubah laporan historis yang sudah tersimpan.', html, async form => {
      const name = form.elements.name.value.trim(), items = parseEquipment(form); if (!name || !items.length) throw Error('Nama paket dan minimal satu komponen wajib diisi.');
      const pack = { id: record?.id || uid(), name, category: form.elements.category.value, items, updatedAt: new Date().toISOString(), createdAt: record?.createdAt || new Date().toISOString() };
      if (record) state.equipmentPackages[state.equipmentPackages.findIndex(p => p.id === record.id)] = pack; else state.equipmentPackages.push(pack);
      saveModuleState(); $('#modalRoot').innerHTML = ''; render(); toast(record ? 'Paket diperbarui.' : 'Paket dibuat.');
    }, 'Simpan paket');
  }
  function moduleClick(e) {
    const moduleAction = e.target.closest('[data-module-action]');
    if (moduleAction?.dataset.moduleAction === 'export-history') { exportHistoryCsv(); return; }
    if (currentUserProfile?.role !== 'admin') return;
    const nav = e.target.closest('[data-page]');
    if (nav && modulePages[nav.dataset.page]) { navigate(nav.dataset.page); return; }
    const act = e.target.closest('[data-module-action]'); if (!act) return;
    const id = act.dataset.id;
    switch (act.dataset.moduleAction) {
             case 'add-doctor': {
         const name = prompt('Nama dokter/operator tindakan baru:')?.trim();
         if (!name) break;
         if ((state.doctors || []).some(doctor => doctor.toLowerCase() === name.toLowerCase())) { toast('Nama dokter sudah ada.', true); break; }
         state.doctors ||= []; state.doctors.push(name); saveModuleState();
         const select = act.parentElement.querySelector('select[name="operator"]');
         if (select) { const option = document.createElement('option'); option.value = name; option.textContent = name; select.append(option); select.value = name; }
         toast(`Nama dokter ${name} ditambahkan.`); break;
       }
       case 'new-usage': newUsage(); break;
      case 'usage-detail': { const r = state.usageReports.find(x => x.id === id); if (r) showDetails('Detail laporan pemakaian', [['Tanggal', dateID(r.date)], ['Pasien', r.patientName], ['Nomor RM', r.medicalRecord], ['Nomor register', r.registerNumber], ['Dokter/operator tindakan', r.operator || r.doctorOperator], ['Operator pencatat', r.recordedBy], ['ID laporan', r.id]], r.items, `<p class="muted">${escM(r.notes || '')}</p>`); break; }
      case 'new-approval': newApproval(); break;
      case 'approval-detail': { const r = state.approvals.find(x => x.id === id); if (r) approvalDetails(r); break; }
      case 'edit-approval': { const r = state.approvals.find(x => x.id === id); if (r) editApproval(r); break; }
      case 'delete-approval': { const r = state.approvals.find(x => x.id === id); if (r && confirm(`Hapus riwayat persetujuan untuk “${r.patientName}”?`)) { state.approvals = state.approvals.filter(x => x.id !== id); saveModuleState(); render(); toast('Riwayat persetujuan dihapus.'); } break; }
      case 'new-treatment': newTreatment(); break;
      case 'edit-treatment': { const t = state.treatments.find(x => x.id === id); if (t) newTreatment(t); break; }
      case 'delete-treatment': { const t = state.treatments.find(x => x.id === id); if (t && confirm(`Hapus riwayat ${t.type} untuk “${t.patientName}”? Kuota tahun terkait akan dihitung ulang.`)) { state.treatments = state.treatments.filter(x => x.id !== id); saveModuleState(); render(); toast(`Riwayat ${t.type} dihapus; kuota diperbarui.`); } break; }
      case 'treatment-detail': { const t = state.treatments.find(x => x.id === id); if (t) showDetails(`Detail ${t.type}`, [['Tanggal tindakan', dateID(t.date)], ['Pasien', t.patientName], ['Nomor RM', t.medicalRecord], ['Nomor register', t.registerNumber], ['Dokter/operator tindakan', t.operator || t.doctorOperator], ['Paket', t.packageName]], t.items, `<p class="muted">${escM(t.notes || '')}</p>`); break; }
      case 'new-package': editPackage(); break;
      case 'edit-package': { const p = state.equipmentPackages.find(x => x.id === id); if (p) editPackage(p); break; }
      case 'delete-package': { const p = state.equipmentPackages.find(x => x.id === id); if (p && confirm(`Hapus paket “${p.name}”? Laporan lama tetap tersimpan.`)) { state.equipmentPackages = state.equipmentPackages.filter(x => x.id !== id); saveModuleState(); render(); toast('Paket dihapus.'); } break; }
    }
  }
  document.addEventListener('click', moduleClick);
  document.addEventListener('input', e => {
    if (e.target.matches('[data-approval-search]')) { state.approvalQuery = e.target.value; const pos = e.target.selectionStart; render(); const el = $('[data-approval-search]'); el?.focus(); el?.setSelectionRange(pos, pos); }
    if (e.target.matches('[data-history-search]')) { state.historyQuery = e.target.value; const pos = e.target.selectionStart; render(); const el = $('[data-history-search]'); el?.focus(); el?.setSelectionRange(pos, pos); }
  });
  document.addEventListener('change', e => {
    if (e.target.matches('[data-approval-status]')) { state.approvalStatus = e.target.value; render(); }
    if (e.target.matches('[data-approval-from]')) { state.approvalFrom = e.target.value; render(); }
    if (e.target.matches('[data-approval-to]')) { state.approvalTo = e.target.value; render(); }
    if (e.target.matches('[data-history-type]')) { state.historyType = e.target.value; render(); }
    if (e.target.matches('[data-history-from]')) { state.historyFrom = e.target.value; render(); }
    if (e.target.matches('[data-history-to]')) { state.historyTo = e.target.value; render(); }
    if (e.target.matches('[data-quota-year]')) { state.quotaYear = Number(e.target.value); render(); }
    if (e.target.matches('[data-treatment-filter]')) { state.treatmentFilter = e.target.value; render(); }
  });
  const oldSearchInput = document.querySelector('#globalSearch');
  if (oldSearchInput) oldSearchInput.placeholder = 'Cari barang, kode, vendor...';
  state.page = state.page === 'search' ? 'inventory' : state.page;
  render();
})();
