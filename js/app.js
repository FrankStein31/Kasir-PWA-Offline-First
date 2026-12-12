/**
 * Aplikasi Kasir - Heidy (Offline-First PWA + MySQL Sync)
 */
(function (global) {
    'use strict';

    const { svg } = global.KasirIcons;
    const { db, generateUlid, generateUuid, getPref, setPref } = global.KasirDB;
    const { request: apiRequest, upload: apiUpload } = global.KasirAPI;
    const Sync = global.KasirSync;
    const { getSatuanSeGrup, hitungKonversi } = global.KasirKonversi;
    const { printStruk } = global.KasirPrint;

    const DEFAULT_SETTINGS = {
        app_name: 'Kasir Heidy',
        app_subtitle: 'Aplikasi Kasir Offline-First',
        app_logo_url: 'icons/icon.png',
        receipt_footer: 'Terima kasih telah berbelanja'
    };

    const state = {
        view: 'view-dashboard', // 'view-dashboard' | 'view-kasir' | 'view-produk' | 'view-riwayat'
        produkTab: 'produk',    // 'produk' | 'kategori' | 'satuan'
        categories: [],
        units: [],
        products: [],
        transactions: [],
        settings: Object.assign({}, DEFAULT_SETTINGS, (global.__KASIR_BOOTSTRAP__ && global.__KASIR_BOOTSTRAP__.settings) || {}),
        cart: [],               // [{ produkId, satuanBeliId, qtyBeli }]
        kasirSearch: '',
        kasirCatFilter: 'all',
        produkSearch: '',
        riwayatSearch: '',
        metodeBayar: 'tunai',
        diskon: 0,
        jumlahBayar: '',
        pendingCount: 0,
        isOnline: navigator.onLine,
        isSyncing: false,
        themePref: localStorage.getItem('kasir_theme') || 'auto',
        chartInstance: null
    };

    // =========================================================================
    // Utilitas Dasar
    // =========================================================================
    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatRp(num) {
        return 'Rp ' + Math.round(Number(num) || 0).toLocaleString('id-ID');
    }

    function formatQty(num) {
        const n = Number(num) || 0;
        return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
    }

    function todayISO() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function nowDateTimeSQL() {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }

    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        const iconName = type === 'success' ? 'check' : (type === 'error' ? 'alert' : 'info');
        el.innerHTML = `${svg(iconName, 16)}<span>${escapeHtml(message)}</span>`;
        container.appendChild(el);
        setTimeout(() => {
            el.style.opacity = '0';
            setTimeout(() => el.remove(), 220);
        }, 3000);
    }

    function applyTheme(pref) {
        state.themePref = pref;
        localStorage.setItem('kasir_theme', pref);
        setPref('theme', pref).catch(() => {});
        const resolved = pref === 'auto'
            ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
            : pref;
        document.documentElement.setAttribute('data-theme', resolved);
        const tc = document.querySelector('meta[name="theme-color"]');
        if (tc) tc.setAttribute('content', resolved === 'dark' ? '#1B1F27' : '#E6EBF2');
    }

    function toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        applyTheme(current === 'dark' ? 'light' : 'dark');
        if (state.view === 'view-dashboard') renderDashboardChart();
    }

    async function withButtonLoading(btn, fn) {
        if (!btn || btn.disabled) return;
        const originalHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="btn-spinner"></span><span>Memproses...</span>';
        try {
            return await fn();
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalHtml;
        }
    }

    function clearFormErrors(form) {
        form.querySelectorAll('.input-error').forEach((el) => el.classList.remove('input-error'));
        form.querySelectorAll('.field-error').forEach((el) => el.remove());
    }

    function showFormErrors(form, errors) {
        clearFormErrors(form);
        let firstField = null;
        for (const [fieldName, messages] of Object.entries(errors)) {
            const input = form.querySelector(`[name="${fieldName}"]`);
            if (!input) continue;
            if (!firstField) firstField = input;
            input.classList.add('input-error');
            const errEl = document.createElement('div');
            errEl.className = 'field-error';
            errEl.textContent = Array.isArray(messages) ? messages[0] : String(messages);
            input.insertAdjacentElement('afterend', errEl);
        }
        if (firstField) {
            firstField.focus();
        }
    }

    // =========================================================================
    // Native PWA Guards
    // =========================================================================
    function initNativePwaGuards() {
        ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
            document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
        });
        document.addEventListener('touchmove', (e) => {
            if (e.touches && e.touches.length > 1) e.preventDefault();
        }, { passive: false });
        let lastTouchEnd = 0;
        document.addEventListener('touchend', (e) => {
            const now = Date.now();
            if (now - lastTouchEnd <= 280 && !e.target.closest('input, textarea, select')) {
                e.preventDefault();
            }
            lastTouchEnd = now;
        }, { passive: false });
    }

    // =========================================================================
    // Data & Sinkronisasi
    // =========================================================================
    async function loadLocalData() {
        const [categories, units, products, transactions, pendingCount, savedSettings] = await Promise.all([
            db.categories.orderBy('nama').toArray(),
            db.units.toArray(),
            db.products.orderBy('nama').toArray(),
            db.transactions.orderBy('tanggal').reverse().toArray(),
            Sync.getPendingCount(),
            getPref('settings', null)
        ]);
        state.categories = categories;
        state.units = units;
        state.products = products;
        state.transactions = transactions;
        state.pendingCount = pendingCount;
        if (savedSettings && typeof savedSettings === 'object') {
            state.settings = Object.assign({}, DEFAULT_SETTINGS, savedSettings);
        }
    }

    async function syncNow(silent = true) {
        if (state.isSyncing) return;
        state.isSyncing = true;
        updateStatusPill();
        try {
            const res = await Sync.syncAll();
            state.isOnline = !res.offline;
            await loadLocalData();
            renderApp();
            if (!silent && res.ok) {
                showToast('Data berhasil disinkronkan dengan server.', 'success');
            }
        } finally {
            state.isSyncing = false;
            updateStatusPill();
        }
    }

    function startSyncWatcher() {
        window.addEventListener('online', () => {
            state.isOnline = true;
            syncNow(true);
        });
        window.addEventListener('offline', () => {
            state.isOnline = false;
            updateStatusPill();
        });
        window.addEventListener('focus', () => syncNow(true));
        setInterval(() => {
            if (navigator.onLine) syncNow(true);
        }, 25000);
    }

    function updateStatusPill() {
        const pill = document.getElementById('sync-status-pill');
        if (!pill) return;
        pill.classList.remove('is-offline', 'is-pending');
        if (!state.isOnline) {
            pill.classList.add('is-offline');
            pill.innerHTML = `<span class="status-dot"></span><span>Offline${state.pendingCount ? ` (${state.pendingCount})` : ''}</span>`;
        } else if (state.pendingCount > 0) {
            pill.classList.add('is-pending');
            pill.innerHTML = `<span class="status-dot"></span><span>Antrean: ${state.pendingCount}</span>`;
        } else {
            pill.innerHTML = `<span class="status-dot"></span><span>${state.isSyncing ? 'Menyinkronkan...' : 'Online'}</span>`;
        }
    }

    // =========================================================================
    // Render Shell & Navigasi
    // =========================================================================
    function renderApp() {
        const root = document.getElementById('app-root');
        if (!root) return;

        const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
        const appName = state.settings.app_name || 'Kasir Heidy';
        const appSubtitle = state.settings.app_subtitle || 'Aplikasi Kasir Offline-First';
        const appLogo = state.settings.app_logo_url || 'icons/icon.png';
        document.title = appName;

        root.innerHTML = `
            <header class="app-header">
                <div class="brand-row">
                    <img class="brand-logo" src="${escapeHtml(appLogo)}" alt="Logo">
                    <div class="brand-wrap">
                        <h1 class="brand-title">${escapeHtml(appName)}</h1>
                        <span class="brand-sub">${escapeHtml(appSubtitle)}</span>
                    </div>
                </div>
                <div class="header-actions">
                    <button type="button" id="sync-status-pill" class="status-pill" data-action="sync-now" title="Sinkronkan data">
                        <span class="status-dot"></span>
                        <span>Online</span>
                    </button>
                    <button type="button" class="btn btn-icon" data-action="toggle-theme" aria-label="Ganti tema">
                        ${svg(isDark ? 'sun' : 'moon', 17)}
                    </button>
                    <button type="button" class="btn btn-icon" data-action="open-settings" aria-label="Pengaturan">
                        ${svg('settings', 17)}
                    </button>
                </div>
            </header>

            <main id="app-main" class="app-main"></main>

            <nav class="bottom-nav" aria-label="Navigasi utama">
                <button type="button" class="nav-btn ${state.view === 'view-dashboard' ? 'active' : ''}" data-nav="view-dashboard">
                    ${svg('dashboard', 18)}
                    <span>Dashboard</span>
                </button>
                <button type="button" class="nav-btn ${state.view === 'view-kasir' ? 'active' : ''}" data-nav="view-kasir">
                    ${svg('cashier', 18)}
                    <span>Kasir${state.cart.length ? ` (${state.cart.length})` : ''}</span>
                </button>
                <button type="button" class="nav-btn ${state.view === 'view-produk' ? 'active' : ''}" data-nav="view-produk">
                    ${svg('box', 18)}
                    <span>Produk</span>
                </button>
                <button type="button" class="nav-btn ${state.view === 'view-riwayat' ? 'active' : ''}" data-nav="view-riwayat">
                    ${svg('history', 18)}
                    <span>Riwayat</span>
                </button>
            </nav>
        `;

        updateStatusPill();
        const main = document.getElementById('app-main');
        if (state.view === 'view-dashboard') renderDashboardView(main);
        else if (state.view === 'view-kasir') renderKasirView(main);
        else if (state.view === 'view-produk') renderProdukView(main);
        else if (state.view === 'view-riwayat') renderRiwayatView(main);
    }

    // =========================================================================
    // View 1: Dashboard (Clean & Typographic per RULES.md 11.6)
    // =========================================================================
    function renderDashboardView(container) {
        const today = todayISO();
        const monthPrefix = today.slice(0, 7);

        const txToday = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(today));
        const txMonth = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(monthPrefix));

        const incomeToday = txToday.reduce((sum, tx) => sum + Number(tx.total_akhir || 0), 0);
        const incomeMonth = txMonth.reduce((sum, tx) => sum + Number(tx.total_akhir || 0), 0);
        const lowStockProducts = state.products.filter((p) => Number(p.stok || 0) <= Number(p.stok_minimum || 0));

        container.innerHTML = `
            <div class="kpi-grid">
                <div class="neu-card kpi-card">
                    <span class="kpi-label">Omzet Hari Ini</span>
                    <span class="kpi-value accent">${formatRp(incomeToday)}</span>
                </div>
                <div class="neu-card kpi-card">
                    <span class="kpi-label">Omzet Bulan Ini</span>
                    <span class="kpi-value success">${formatRp(incomeMonth)}</span>
                </div>
                <div class="neu-card kpi-card">
                    <span class="kpi-label">Transaksi Hari Ini</span>
                    <span class="kpi-value">${txToday.length} nota</span>
                </div>
                <div class="neu-card kpi-card">
                    <span class="kpi-label">Stok Menipis</span>
                    <span class="kpi-value ${lowStockProducts.length > 0 ? 'warning' : ''}">${lowStockProducts.length} produk</span>
                </div>
            </div>

            <div class="neu-card" style="margin-bottom: 12px;">
                <div class="section-header">
                    <h2 class="section-title">Grafik Pemasukan 7 Hari Terakhir</h2>
                </div>
                <div class="chart-wrap">
                    <canvas id="income-chart"></canvas>
                </div>
            </div>

            <div class="neu-card">
                <div class="section-header">
                    <h2 class="section-title">Peringatan Stok Menipis</h2>
                </div>
                ${lowStockProducts.length === 0
                    ? '<div class="empty-state">Semua stok produk dalam kondisi aman.</div>'
                    : `<div class="list-stack">
                        ${lowStockProducts.slice(0, 8).map((p) => `
                            <div class="neu-card-in item-card">
                                <div class="item-info">
                                    <div class="item-title">${escapeHtml(p.nama)}</div>
                                    <div class="item-meta">Minimum: ${formatQty(p.stok_minimum)} ${escapeHtml(p.satuan_kode || '')}</div>
                                </div>
                                <span class="badge badge-danger">Sisa ${formatQty(p.stok)} ${escapeHtml(p.satuan_kode || '')}</span>
                            </div>
                        `).join('')}
                    </div>`
                }
            </div>
        `;

        renderDashboardChart();
    }

    function renderDashboardChart() {
        const canvas = document.getElementById('income-chart');
        if (!canvas || typeof global.Chart === 'undefined') return;
        if (state.chartInstance) {
            state.chartInstance.destroy();
            state.chartInstance = null;
        }

        const labels = [];
        const values = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            const iso = `${y}-${m}-${day}`;
            labels.push(`${day}/${m}`);
            const sum = state.transactions
                .filter((tx) => String(tx.tanggal || '').startsWith(iso))
                .reduce((acc, tx) => acc + Number(tx.total_akhir || 0), 0);
            values.push(sum);
        }

        const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
        const textColor = isDark ? '#CBD5E1' : '#475569';
        const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(148,163,184,0.22)';

        state.chartInstance = new global.Chart(canvas.getContext('2d'), {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'Omzet',
                    data: values,
                    backgroundColor: isDark ? 'rgba(56, 189, 248, 0.72)' : 'rgba(14, 165, 233, 0.78)',
                    borderRadius: 6,
                    maxBarThickness: 28
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => formatRp(ctx.raw)
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: { color: textColor, font: { size: 11 } },
                        grid: { display: false }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: {
                            color: textColor,
                            font: { size: 10 },
                            callback: (val) => val >= 1000 ? `${Math.round(val / 1000)}rb` : val
                        },
                        grid: { color: gridColor }
                    }
                }
            }
        });
    }

    // =========================================================================
    // View 2: Kasir (Transaksi & Konversi Satuan Otomatis)
    // =========================================================================
    function renderKasirView(container) {
        const q = state.kasirSearch.trim().toLowerCase();
        const filteredProducts = state.products.filter((p) => {
            if (Number(p.aktif) === 0) return false;
            if (state.kasirCatFilter !== 'all' && p.kategori_id !== state.kasirCatFilter) return false;
            if (q && !String(p.nama).toLowerCase().includes(q) && !String(p.kode || '').toLowerCase().includes(q)) return false;
            return true;
        });

        // Hitung detail keranjang
        let subtotalAll = 0;
        const computedCart = state.cart.map((item, idx) => {
            const produk = state.products.find((p) => p.id === item.produkId);
            const satuanDasar = state.units.find((u) => u.id === produk?.satuan_dasar_id);
            const satuanBeli = state.units.find((u) => u.id === item.satuanBeliId) || satuanDasar;
            const grupUnits = produk ? getSatuanSeGrup(state.units, produk.satuan_dasar_id) : [];
            const calc = produk ? hitungKonversi(produk, satuanDasar, satuanBeli, item.qtyBeli) : {
                faktorKonversi: 1, hargaSatuanBeli: 0, subtotal: 0, qtyStokTerpakai: 0
            };
            subtotalAll += calc.subtotal;
            return { idx, item, produk, satuanDasar, satuanBeli, grupUnits, calc };
        });

        const diskon = Math.max(0, Number(state.diskon) || 0);
        const totalAkhir = Math.max(0, Math.round(subtotalAll - diskon));
        const bayarNum = state.metodeBayar === 'tunai'
            ? (state.jumlahBayar === '' ? 0 : Number(state.jumlahBayar))
            : totalAkhir;
        const kembalian = state.metodeBayar === 'tunai' ? Math.max(0, bayarNum - totalAkhir) : 0;

        container.innerHTML = `
            <div class="kasir-layout">
                <div>
                    <div class="search-box">
                        ${svg('search', 15)}
                        <input type="search" id="kasir-search-input" class="neu-input" placeholder="Cari nama atau kode produk..." value="${escapeHtml(state.kasirSearch)}">
                    </div>

                    <div class="form-group" style="margin-bottom: 10px;">
                        <select id="kasir-cat-filter" class="neu-select" aria-label="Filter kategori produk">
                            <option value="all">Semua Kategori</option>
                            ${state.categories.map((c) => `
                                <option value="${escapeHtml(c.id)}" ${state.kasirCatFilter === c.id ? 'selected' : ''}>${escapeHtml(c.nama)}</option>
                            `).join('')}
                        </select>
                    </div>

                    ${filteredProducts.length === 0
                        ? '<div class="neu-card empty-state">Belum ada produk yang cocok. Tambahkan produk di menu Produk.</div>'
                        : `<div class="product-grid">
                            ${filteredProducts.map((p) => `
                                <button type="button" class="product-tile" data-add-cart="${escapeHtml(p.id)}">
                                    <div class="product-tile-name">${escapeHtml(p.nama)}</div>
                                    <div>
                                        <div class="product-tile-price">${formatRp(p.harga_jual)} / ${escapeHtml(p.satuan_kode || p.satuan_nama || '')}</div>
                                        <div class="product-tile-stock">Stok: ${formatQty(p.stok)} ${escapeHtml(p.satuan_kode || '')}</div>
                                    </div>
                                </button>
                            `).join('')}
                        </div>`
                    }
                </div>

                <div class="neu-card">
                    <div class="section-header">
                        <h2 class="section-title">Keranjang Belanja</h2>
                        ${state.cart.length > 0 ? `<button type="button" class="btn btn-sm btn-danger" data-action="clear-cart">Kosongkan</button>` : ''}
                    </div>

                    ${computedCart.length === 0
                        ? '<div class="empty-state">Ketuk produk di sebelah untuk menambahkan ke keranjang.</div>'
                        : `<div class="list-stack">
                            ${computedCart.map(({ idx, item, produk, satuanDasar, satuanBeli, grupUnits, calc }) => `
                                <div class="cart-item">
                                    <div class="cart-item-top">
                                        <strong style="font-size:12px;">${escapeHtml(produk?.nama || '')}</strong>
                                        <button type="button" class="btn btn-sm btn-danger" data-remove-cart="${idx}" aria-label="Hapus item">${svg('trash', 13)}</button>
                                    </div>
                                    <div class="cart-item-controls">
                                        <input type="number" step="any" min="0.01" class="neu-input" data-cart-qty="${idx}" value="${item.qtyBeli}" aria-label="Jumlah beli">
                                        <select class="neu-select" data-cart-unit="${idx}" aria-label="Satuan beli">
                                            ${grupUnits.map((u) => `
                                                <option value="${escapeHtml(u.id)}" ${u.id === satuanBeli?.id ? 'selected' : ''}>${escapeHtml(u.nama)} (${escapeHtml(u.kode)})</option>
                                            `).join('')}
                                        </select>
                                        <strong style="font-size:12px; text-align:right;">${formatRp(calc.subtotal)}</strong>
                                    </div>
                                    <div class="cart-conv-hint">
                                        Harga: ${formatRp(calc.hargaSatuanBeli)}/${escapeHtml(satuanBeli?.kode || '')} · Stok terpakai: -${formatQty(calc.qtyStokTerpakai)} ${escapeHtml(satuanDasar?.kode || '')}
                                    </div>
                                </div>
                            `).join('')}
                        </div>

                        <div class="checkout-summary">
                            <div class="form-row" style="margin-top:4px;">
                                <div class="form-group" style="margin-bottom:0;">
                                    <label class="form-label" for="kasir-diskon">Diskon (Rp)</label>
                                    <input type="number" id="kasir-diskon" min="0" class="neu-input" value="${state.diskon || ''}" placeholder="0">
                                </div>
                                <div class="form-group" style="margin-bottom:0;">
                                    <label class="form-label" for="kasir-metode">Metode Bayar</label>
                                    <select id="kasir-metode" class="neu-select">
                                        <option value="tunai" ${state.metodeBayar === 'tunai' ? 'selected' : ''}>Tunai</option>
                                        <option value="qris" ${state.metodeBayar === 'qris' ? 'selected' : ''}>QRIS</option>
                                        <option value="transfer" ${state.metodeBayar === 'transfer' ? 'selected' : ''}>Transfer</option>
                                    </select>
                                </div>
                            </div>

                            ${state.metodeBayar === 'tunai' ? `
                                <div class="form-group" style="margin-bottom:4px;">
                                    <label class="form-label" for="kasir-bayar">Uang Diterima (Rp)</label>
                                    <input type="number" id="kasir-bayar" min="0" class="neu-input" value="${escapeHtml(state.jumlahBayar)}" placeholder="${totalAkhir}">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
                                        <button type="button" class="btn btn-sm" data-quick-pay="${totalAkhir}">Uang Pas</button>
                                        <button type="button" class="btn btn-sm" data-quick-pay="20000">20rb</button>
                                        <button type="button" class="btn btn-sm" data-quick-pay="50000">50rb</button>
                                        <button type="button" class="btn btn-sm" data-quick-pay="100000">100rb</button>
                                    </div>
                                </div>
                            ` : ''}

                            <div class="sum-row"><span>Subtotal</span><span>${formatRp(subtotalAll)}</span></div>
                            ${diskon > 0 ? `<div class="sum-row"><span>Diskon</span><span>-${formatRp(diskon)}</span></div>` : ''}
                            <div class="sum-row total"><span>Total Bayar</span><span>${formatRp(totalAkhir)}</span></div>
                            ${state.metodeBayar === 'tunai' ? `<div class="sum-row"><span>Kembalian</span><strong style="color:var(--success);">${formatRp(kembalian)}</strong></div>` : ''}

                            <button type="button" id="btn-checkout" class="btn btn-primary btn-block" data-action="checkout" style="margin-top:6px;">
                                ${svg('check', 16)}
                                <span>Simpan &amp; Selesaikan Transaksi</span>
                            </button>
                        </div>`
                    }
                </div>
            </div>
        `;
    }

    async function handleCheckout(btn) {
        if (state.cart.length === 0) {
            showToast('Keranjang belanja masih kosong.', 'error');
            return;
        }

        let subtotalAll = 0;
        const preparedItems = [];
        for (const item of state.cart) {
            const produk = state.products.find((p) => p.id === item.produkId);
            const satuanDasar = state.units.find((u) => u.id === produk?.satuan_dasar_id);
            const satuanBeli = state.units.find((u) => u.id === item.satuanBeliId) || satuanDasar;
            if (!produk || !satuanBeli) continue;

            const qtyBeli = Number(item.qtyBeli);
            if (!qtyBeli || qtyBeli <= 0) {
                showToast(`Jumlah beli ${produk.nama} harus lebih dari 0.`, 'error');
                return;
            }
            const calc = hitungKonversi(produk, satuanDasar, satuanBeli, qtyBeli);
            subtotalAll += calc.subtotal;
            preparedItems.push({
                produk_id: produk.id,
                nama_produk: produk.nama,
                satuan_beli_id: satuanBeli.id,
                nama_satuan_beli: satuanBeli.kode || satuanBeli.nama,
                qty_beli: qtyBeli,
                faktor_konversi: calc.faktorKonversi,
                qty_stok_terpakai: calc.qtyStokTerpakai,
                harga_satuan_beli: calc.hargaSatuanBeli,
                subtotal: calc.subtotal
            });
        }

        const diskon = Math.max(0, Number(state.diskon) || 0);
        const totalAkhir = Math.max(0, Math.round(subtotalAll - diskon));
        const jumlahBayar = state.metodeBayar === 'tunai'
            ? (state.jumlahBayar === '' ? totalAkhir : Number(state.jumlahBayar))
            : totalAkhir;

        if (state.metodeBayar === 'tunai' && jumlahBayar < totalAkhir) {
            const bayarInput = document.getElementById('kasir-bayar');
            if (bayarInput) {
                bayarInput.classList.add('input-error');
                bayarInput.focus();
            }
            showToast('Uang diterima kurang dari total bayar.', 'error');
            return;
        }

        const kembalian = state.metodeBayar === 'tunai' ? Math.max(0, jumlahBayar - totalAkhir) : 0;
        const txId = generateUlid();
        const clientUuid = generateUuid();
        const tanggal = nowDateTimeSQL();
        const dateTag = todayISO().replace(/-/g, '');
        const seq = String(state.transactions.filter((t) => String(t.tanggal || '').startsWith(todayISO())).length + 1).padStart(4, '0');

        const txRecord = {
            id: txId,
            client_uuid: clientUuid,
            nomor_nota: `KH-${dateTag}-${seq}`,
            tanggal,
            metode_bayar: state.metodeBayar,
            total_item: preparedItems.length,
            subtotal: subtotalAll,
            diskon,
            total_akhir: totalAkhir,
            jumlah_bayar: jumlahBayar,
            kembalian,
            catatan: null,
            items: preparedItems
        };

        await withButtonLoading(btn, async () => {
            // Simpan transaksi lokal & kurangi stok lokal di IndexedDB secara atomik
            await db.transaction('rw', db.transactions, db.products, async () => {
                await db.transactions.put(txRecord);
                for (const d of preparedItems) {
                    const p = await db.products.get(d.produk_id);
                    if (p) {
                        p.stok = Math.max(0, Math.round((Number(p.stok || 0) - d.qty_stok_terpakai) * 10000) / 10000);
                        await db.products.put(p);
                    }
                }
            });

            // Kirim ke MySQL (atau antrekan jika offline)
            const res = await apiRequest('create_transaction', 'POST', txRecord);
            if (!res.ok) {
                await Sync.enqueue('transaction', 'create_transaction', txRecord);
                showToast('Transaksi tersimpan offline & akan disinkronkan.', 'info');
            } else {
                if (res.data) {
                    await db.transactions.put(res.data);
                    txRecord.nomor_nota = res.data.nomor_nota;
                }
                showToast('Transaksi berhasil disimpan.', 'success');
            }

            state.cart = [];
            state.diskon = 0;
            state.jumlahBayar = '';
            await loadLocalData();
            renderApp();
            openReceiptModal(txRecord);
        });
    }

    // =========================================================================
    // View 3: Produk, Kategori & Master Satuan
    // =========================================================================
    function renderProdukView(container) {
        const q = state.produkSearch.trim().toLowerCase();

        container.innerHTML = `
            <div class="seg-tabs" role="tablist">
                <button type="button" class="seg-tab ${state.produkTab === 'produk' ? 'active' : ''}" data-ptab="produk">Produk</button>
                <button type="button" class="seg-tab ${state.produkTab === 'kategori' ? 'active' : ''}" data-ptab="kategori">Kategori</button>
                <button type="button" class="seg-tab ${state.produkTab === 'satuan' ? 'active' : ''}" data-ptab="satuan">Satuan</button>
            </div>

            <div class="section-header">
                <h2 class="section-title">
                    ${state.produkTab === 'produk' ? 'Daftar Produk' : (state.produkTab === 'kategori' ? 'Master Kategori' : 'Master Satuan & Konversi')}
                </h2>
                <button type="button" class="btn btn-primary btn-sm" data-open-form="${state.produkTab}">
                    ${svg('plus', 15)}
                    <span>Tambah</span>
                </button>
            </div>

            ${state.produkTab === 'produk' ? `
                <div class="search-box">
                    ${svg('search', 15)}
                    <input type="search" id="produk-search-input" class="neu-input" placeholder="Cari produk..." value="${escapeHtml(state.produkSearch)}">
                </div>
                <div class="list-stack">
                    ${state.products
                        .filter((p) => !q || String(p.nama).toLowerCase().includes(q))
                        .map((p) => `
                            <div class="neu-card item-card">
                                <div class="item-info">
                                    <div class="item-title">${escapeHtml(p.nama)}</div>
                                    <div class="item-meta">
                                        ${escapeHtml(p.kategori_nama || 'Tanpa Kategori')} · ${formatRp(p.harga_jual)} / ${escapeHtml(p.satuan_kode || p.satuan_nama || '')} · Stok: ${formatQty(p.stok)}
                                    </div>
                                </div>
                                <div class="item-right">
                                    <button type="button" class="btn btn-sm" data-edit-produk="${escapeHtml(p.id)}" aria-label="Edit produk">${svg('edit', 14)}</button>
                                    <button type="button" class="btn btn-sm btn-danger" data-del-entity="product" data-del-id="${escapeHtml(p.id)}" data-del-name="${escapeHtml(p.nama)}" aria-label="Hapus produk">${svg('trash', 14)}</button>
                                </div>
                            </div>
                        `).join('') || '<div class="empty-state">Belum ada produk.</div>'}
                </div>
            ` : ''}

            ${state.produkTab === 'kategori' ? `
                <div class="list-stack">
                    ${state.categories.map((c) => `
                        <div class="neu-card item-card">
                            <div class="item-info">
                                <div class="item-title">${escapeHtml(c.nama)}</div>
                                <div class="item-meta">${escapeHtml(c.keterangan || '-')}</div>
                            </div>
                            <div class="item-right">
                                <button type="button" class="btn btn-sm" data-edit-kategori="${escapeHtml(c.id)}" aria-label="Edit kategori">${svg('edit', 14)}</button>
                                <button type="button" class="btn btn-sm btn-danger" data-del-entity="category" data-del-id="${escapeHtml(c.id)}" data-del-name="${escapeHtml(c.nama)}" aria-label="Hapus kategori">${svg('trash', 14)}</button>
                            </div>
                        </div>
                    `).join('') || '<div class="empty-state">Belum ada kategori.</div>'}
                </div>
            ` : ''}

            ${state.produkTab === 'satuan' ? `
                <div class="list-stack">
                    ${state.units.map((u) => `
                        <div class="neu-card item-card">
                            <div class="item-info">
                                <div class="item-title">${escapeHtml(u.nama)} (${escapeHtml(u.kode)})</div>
                                <div class="item-meta">Grup: ${escapeHtml(u.grup)} · Faktor Dasar: ${formatQty(u.faktor_dasar)}</div>
                            </div>
                            <div class="item-right">
                                <button type="button" class="btn btn-sm" data-edit-satuan="${escapeHtml(u.id)}" aria-label="Edit satuan">${svg('edit', 14)}</button>
                                <button type="button" class="btn btn-sm btn-danger" data-del-entity="unit" data-del-id="${escapeHtml(u.id)}" data-del-name="${escapeHtml(u.nama)}" aria-label="Hapus satuan">${svg('trash', 14)}</button>
                            </div>
                        </div>
                    `).join('') || '<div class="empty-state">Belum ada satuan.</div>'}
                </div>
            ` : ''}
        `;
    }

    // =========================================================================
    // View 4: Riwayat Transaksi
    // =========================================================================
    function renderRiwayatView(container) {
        const q = state.riwayatSearch.trim().toLowerCase();
        const filtered = state.transactions.filter((tx) => {
            if (!q) return true;
            if (String(tx.nomor_nota || '').toLowerCase().includes(q)) return true;
            return (tx.items || []).some((it) => String(it.nama_produk || '').toLowerCase().includes(q));
        });

        container.innerHTML = `
            <div class="section-header">
                <h2 class="section-title">Riwayat Transaksi</h2>
                <span class="badge">${filtered.length} nota</span>
            </div>
            <div class="search-box">
                ${svg('search', 15)}
                <input type="search" id="riwayat-search-input" class="neu-input" placeholder="Cari nomor nota atau nama produk..." value="${escapeHtml(state.riwayatSearch)}">
            </div>
            <div class="list-stack">
                ${filtered.map((tx) => `
                    <div class="neu-card item-card" style="cursor:pointer;" data-view-tx="${escapeHtml(tx.id)}">
                        <div class="item-info">
                            <div class="item-title">${escapeHtml(tx.nomor_nota)}</div>
                            <div class="item-meta">${escapeHtml(tx.tanggal)} · ${tx.total_item || (tx.items || []).length} item · ${escapeHtml(tx.metode_bayar)}</div>
                        </div>
                        <div class="item-right">
                            <strong style="color:var(--accent);">${formatRp(tx.total_akhir)}</strong>
                        </div>
                    </div>
                `).join('') || '<div class="empty-state">Belum ada riwayat transaksi.</div>'}
            </div>
        `;
    }

    // =========================================================================
    // Modal Forms & Struk
    // =========================================================================
    function closeModal() {
        const mr = document.getElementById('modal-root');
        if (mr) mr.innerHTML = '';
    }

    function openModal(html) {
        const mr = document.getElementById('modal-root');
        if (!mr) return;
        mr.innerHTML = `<div class="modal-overlay" data-modal-backdrop="1"><div class="modal-card">${html}</div></div>`;
    }

    function openKategoriModal(existing = null) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${existing ? 'Ubah Kategori' : 'Tambah Kategori'}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-kategori" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(existing?.id || '')}">
                <div class="form-group">
                    <label class="form-label" for="kat-nama">Nama Kategori *</label>
                    <input type="text" id="kat-nama" name="nama" class="neu-input" value="${escapeHtml(existing?.nama || '')}" placeholder="Contoh: Sembako">
                </div>
                <div class="form-group">
                    <label class="form-label" for="kat-ket">Keterangan</label>
                    <input type="text" id="kat-ket" name="keterangan" class="neu-input" value="${escapeHtml(existing?.keterangan || '')}" placeholder="Opsional">
                </div>
                <button type="submit" class="btn btn-primary btn-block">Simpan Kategori</button>
            </form>
        `);
        document.getElementById('kat-nama')?.focus();
    }

    function openSatuanModal(existing = null) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${existing ? 'Ubah Satuan' : 'Tambah Satuan'}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-satuan" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(existing?.id || '')}">
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="sat-nama">Nama Satuan *</label>
                        <input type="text" id="sat-nama" name="nama" class="neu-input" value="${escapeHtml(existing?.nama || '')}" placeholder="Contoh: Ons">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="sat-kode">Kode *</label>
                        <input type="text" id="sat-kode" name="kode" class="neu-input" value="${escapeHtml(existing?.kode || '')}" placeholder="ons">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="sat-grup">Grup Konversi *</label>
                        <select id="sat-grup" name="grup" class="neu-select">
                            <option value="berat" ${existing?.grup === 'berat' ? 'selected' : ''}>Berat (gr, ons, kg)</option>
                            <option value="jumlah" ${existing?.grup === 'jumlah' ? 'selected' : ''}>Jumlah (pcs, lusin, kodi)</option>
                            <option value="volume" ${existing?.grup === 'volume' ? 'selected' : ''}>Volume (ml, L)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="sat-faktor">Faktor Dasar *</label>
                        <input type="number" step="any" id="sat-faktor" name="faktor_dasar" class="neu-input" value="${escapeHtml(existing?.faktor_dasar ?? '')}" placeholder="Contoh: 100">
                    </div>
                </div>
                <div class="item-meta" style="margin-bottom:10px;">
                    Faktor dasar adalah nilai terhadap unit terkecil grup (misal: gram = 1, ons = 100, kg = 1000).
                </div>
                <button type="submit" class="btn btn-primary btn-block">Simpan Satuan</button>
            </form>
        `);
        document.getElementById('sat-nama')?.focus();
    }

    function openProdukModal(existing = null) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${existing ? 'Ubah Produk' : 'Tambah Produk'}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-produk" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(existing?.id || '')}">
                <div class="form-group">
                    <label class="form-label" for="prd-nama">Nama Produk *</label>
                    <input type="text" id="prd-nama" name="nama" class="neu-input" value="${escapeHtml(existing?.nama || '')}" placeholder="Contoh: Gula Pasir">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="prd-kat">Kategori *</label>
                        <select id="prd-kat" name="kategori_id" class="neu-select">
                            <option value="">-- Pilih Kategori --</option>
                            ${state.categories.map((c) => `<option value="${escapeHtml(c.id)}" ${existing?.kategori_id === c.id ? 'selected' : ''}>${escapeHtml(c.nama)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="prd-sat">Satuan Dasar *</label>
                        <select id="prd-sat" name="satuan_dasar_id" class="neu-select">
                            <option value="">-- Pilih Satuan --</option>
                            ${state.units.map((u) => `<option value="${escapeHtml(u.id)}" ${existing?.satuan_dasar_id === u.id ? 'selected' : ''}>${escapeHtml(u.nama)} (${escapeHtml(u.kode)})</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="prd-harga">Harga Jual (per Satuan Dasar) *</label>
                        <input type="number" step="any" id="prd-harga" name="harga_jual" class="neu-input" value="${escapeHtml(existing?.harga_jual ?? '')}" placeholder="18000">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="prd-modal">Harga Modal</label>
                        <input type="number" step="any" id="prd-modal" name="harga_modal" class="neu-input" value="${escapeHtml(existing?.harga_modal ?? '0')}">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="prd-stok">Stok (dalam Satuan Dasar) *</label>
                        <input type="number" step="any" id="prd-stok" name="stok" class="neu-input" value="${escapeHtml(existing?.stok ?? '0')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="prd-min">Stok Minimum</label>
                        <input type="number" step="any" id="prd-min" name="stok_minimum" class="neu-input" value="${escapeHtml(existing?.stok_minimum ?? '1')}">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label" for="prd-kode">Kode / SKU (Opsional)</label>
                    <input type="text" id="prd-kode" name="kode" class="neu-input" value="${escapeHtml(existing?.kode || '')}" placeholder="SKU-001">
                </div>
                <button type="submit" class="btn btn-primary btn-block">Simpan Produk</button>
            </form>
        `);
        document.getElementById('prd-nama')?.focus();
    }

    function openDeleteConfirmModal(entity, id, name) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">Konfirmasi Hapus</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <p style="margin:0 0 14px; color:var(--text-secondary);">
                Apakah Anda yakin ingin menghapus <strong>${escapeHtml(name)}</strong>?
            </p>
            <div style="display:flex; gap:8px; justify-content:flex-end;">
                <button type="button" class="btn" data-close-modal="1">Batal</button>
                <button type="button" class="btn btn-danger" data-confirm-delete="${escapeHtml(entity)}" data-confirm-id="${escapeHtml(id)}">Ya, Hapus</button>
            </div>
        `);
    }

    function openReceiptModal(tx) {
        if (!tx) return;
        global.__LAST_RECEIPT_TX__ = tx;
        openModal(`
            <div class="section-header">
                <h3 class="section-title">Detail Nota ${escapeHtml(tx.nomor_nota)}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <div class="item-meta" style="margin-bottom:8px;">
                ${escapeHtml(tx.tanggal)} · Metode: ${escapeHtml(tx.metode_bayar)}
            </div>
            <div class="list-stack" style="margin-bottom:10px;">
                ${(tx.items || []).map((it) => `
                    <div class="neu-card-in" style="padding:8px;">
                        <div style="display:flex; justify-content:space-between;">
                            <strong>${escapeHtml(it.nama_produk)}</strong>
                            <strong>${formatRp(it.subtotal)}</strong>
                        </div>
                        <div class="item-meta">
                            ${formatQty(it.qty_beli)} ${escapeHtml(it.nama_satuan_beli)} x ${formatRp(it.harga_satuan_beli)} (stok -${formatQty(it.qty_stok_terpakai)})
                        </div>
                    </div>
                `).join('')}
            </div>
            <div class="checkout-summary" style="margin-bottom:12px;">
                <div class="sum-row"><span>Subtotal</span><span>${formatRp(tx.subtotal)}</span></div>
                ${Number(tx.diskon) > 0 ? `<div class="sum-row"><span>Diskon</span><span>-${formatRp(tx.diskon)}</span></div>` : ''}
                <div class="sum-row total"><span>Total</span><span>${formatRp(tx.total_akhir)}</span></div>
                <div class="sum-row"><span>Bayar</span><span>${formatRp(tx.jumlah_bayar)}</span></div>
                <div class="sum-row"><span>Kembalian</span><span>${formatRp(tx.kembalian)}</span></div>
            </div>
            <div class="form-row">
                <button type="button" class="btn btn-primary" data-print-paper="58mm">${svg('printer', 15)}<span>Cetak 58mm</span></button>
                <button type="button" class="btn" data-print-paper="80mm">${svg('printer', 15)}<span>Cetak 80mm</span></button>
            </div>
        `);
    }

    function openSettingsModal() {
        const s = state.settings;
        openModal(`
            <div class="section-header">
                <h3 class="section-title">Pengaturan Aplikasi</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>

            <div class="settings-logo-box">
                <img id="settings-logo-img" class="settings-logo-preview" src="${escapeHtml(s.app_logo_url || 'icons/icon.png')}" alt="Preview Logo">
                <div style="flex:1; min-width:0;">
                    <div class="form-label" style="margin-bottom:4px;">Logo Aplikasi (PNG/JPG/WebP, maks 2MB)</div>
                    <input type="file" id="settings-logo-file" accept="image/png,image/jpeg,image/webp" class="neu-input" style="padding:5px 8px; min-height:34px; font-size:12px;">
                </div>
            </div>
            <div class="settings-btn-row" style="margin-bottom:14px;">
                <button type="button" class="btn btn-primary btn-sm" data-action="upload-logo">Simpan Logo</button>
                <button type="button" class="btn btn-sm" data-action="reset-logo">Reset Default</button>
            </div>

            <form id="form-settings" novalidate>
                <div class="form-group">
                    <label class="form-label" for="set-app-name">Nama Aplikasi / Toko *</label>
                    <input type="text" id="set-app-name" name="app_name" class="neu-input" value="${escapeHtml(s.app_name || '')}" placeholder="Kasir Heidy">
                </div>
                <div class="form-group">
                    <label class="form-label" for="set-app-subtitle">Subjudul / Tagline</label>
                    <input type="text" id="set-app-subtitle" name="app_subtitle" class="neu-input" value="${escapeHtml(s.app_subtitle || '')}" placeholder="Aplikasi Kasir Offline-First">
                </div>
                <div class="form-group">
                    <label class="form-label" for="set-receipt-footer">Catatan Kaki Struk</label>
                    <input type="text" id="set-receipt-footer" name="receipt_footer" class="neu-input" value="${escapeHtml(s.receipt_footer || '')}" placeholder="Terima kasih telah berbelanja">
                </div>
                <button type="submit" class="btn btn-primary btn-block">Simpan Identitas</button>
            </form>
        `);
    }

    async function handleUploadLogo(btn) {
        const fileInput = document.getElementById('settings-logo-file');
        const file = fileInput && fileInput.files ? fileInput.files[0] : null;
        if (!file) {
            showToast('Pilih file gambar logo terlebih dahulu.', 'error');
            if (fileInput) fileInput.focus();
            return;
        }
        const fd = new FormData();
        fd.append('logo', file);
        await withButtonLoading(btn, async () => {
            const res = await apiUpload('upload_logo', fd);
            if (!res.ok || !res.data) {
                showToast(res.message || 'Gagal mengunggah logo.', 'error');
                return;
            }
            state.settings = Object.assign({}, DEFAULT_SETTINGS, res.data);
            await setPref('settings', state.settings);
            const preview = document.getElementById('settings-logo-img');
            if (preview) preview.src = state.settings.app_logo_url + '?v=' + Date.now();
            renderApp();
            showToast('Logo berhasil diperbarui.', 'success');
        });
    }

    async function handleResetLogo(btn) {
        await withButtonLoading(btn, async () => {
            const res = await apiRequest('reset_logo', 'POST', {});
            if (!res.ok || !res.data) {
                showToast(res.message || 'Gagal mereset logo.', 'error');
                return;
            }
            state.settings = Object.assign({}, DEFAULT_SETTINGS, res.data);
            await setPref('settings', state.settings);
            const preview = document.getElementById('settings-logo-img');
            if (preview) preview.src = state.settings.app_logo_url;
            renderApp();
            showToast('Logo dikembalikan ke default.', 'success');
        });
    }

    // =========================================================================
    // Event Handlers (Delegated)
    // =========================================================================
    function bindGlobalEvents() {
        document.addEventListener('click', async (e) => {
            const navBtn = e.target.closest('[data-nav]');
            if (navBtn) {
                state.view = navBtn.getAttribute('data-nav');
                renderApp();
                return;
            }

            const ptabBtn = e.target.closest('[data-ptab]');
            if (ptabBtn) {
                state.produkTab = ptabBtn.getAttribute('data-ptab');
                renderApp();
                return;
            }

            const actionBtn = e.target.closest('[data-action]');
            if (actionBtn) {
                const act = actionBtn.getAttribute('data-action');
                if (act === 'toggle-theme') toggleTheme();
                else if (act === 'open-settings') openSettingsModal();
                else if (act === 'upload-logo') handleUploadLogo(actionBtn);
                else if (act === 'reset-logo') handleResetLogo(actionBtn);
                else if (act === 'sync-now') syncNow(false);
                else if (act === 'clear-cart') { state.cart = []; renderApp(); }
                else if (act === 'checkout') handleCheckout(actionBtn);
                return;
            }

            const addCartBtn = e.target.closest('[data-add-cart]');
            if (addCartBtn) {
                const produkId = addCartBtn.getAttribute('data-add-cart');
                const produk = state.products.find((p) => p.id === produkId);
                if (!produk) return;
                const existing = state.cart.find((c) => c.produkId === produkId && c.satuanBeliId === produk.satuan_dasar_id);
                if (existing) {
                    existing.qtyBeli = Number(existing.qtyBeli) + 1;
                } else {
                    state.cart.push({ produkId, satuanBeliId: produk.satuan_dasar_id, qtyBeli: 1 });
                }
                renderApp();
                return;
            }

            const rmCartBtn = e.target.closest('[data-remove-cart]');
            if (rmCartBtn) {
                const idx = Number(rmCartBtn.getAttribute('data-remove-cart'));
                state.cart.splice(idx, 1);
                renderApp();
                return;
            }

            const quickPayBtn = e.target.closest('[data-quick-pay]');
            if (quickPayBtn) {
                state.jumlahBayar = quickPayBtn.getAttribute('data-quick-pay');
                renderApp();
                return;
            }

            const openFormBtn = e.target.closest('[data-open-form]');
            if (openFormBtn) {
                const type = openFormBtn.getAttribute('data-open-form');
                if (type === 'kategori') openKategoriModal();
                else if (type === 'satuan') openSatuanModal();
                else openProdukModal();
                return;
            }

            const editKat = e.target.closest('[data-edit-kategori]');
            if (editKat) {
                openKategoriModal(state.categories.find((c) => c.id === editKat.getAttribute('data-edit-kategori')));
                return;
            }

            const editSat = e.target.closest('[data-edit-satuan]');
            if (editSat) {
                openSatuanModal(state.units.find((u) => u.id === editSat.getAttribute('data-edit-satuan')));
                return;
            }

            const editPrd = e.target.closest('[data-edit-produk]');
            if (editPrd) {
                openProdukModal(state.products.find((p) => p.id === editPrd.getAttribute('data-edit-produk')));
                return;
            }

            const delBtn = e.target.closest('[data-del-entity]');
            if (delBtn) {
                openDeleteConfirmModal(
                    delBtn.getAttribute('data-del-entity'),
                    delBtn.getAttribute('data-del-id'),
                    delBtn.getAttribute('data-del-name')
                );
                return;
            }

            const confirmDel = e.target.closest('[data-confirm-delete]');
            if (confirmDel) {
                const entity = confirmDel.getAttribute('data-confirm-delete');
                const id = confirmDel.getAttribute('data-confirm-id');
                await withButtonLoading(confirmDel, async () => {
                    const tableMap = { category: 'categories', unit: 'units', product: 'products' };
                    const actionMap = { category: 'delete_category', unit: 'delete_unit', product: 'delete_product' };
                    await db[tableMap[entity]].delete(id);
                    const res = await apiRequest(actionMap[entity], 'POST', { id });
                    if (!res.ok) await Sync.enqueue(entity, actionMap[entity], { id });
                    await loadLocalData();
                    closeModal();
                    renderApp();
                    showToast('Data berhasil dihapus.', 'success');
                });
                return;
            }

            const viewTx = e.target.closest('[data-view-tx]');
            if (viewTx) {
                const tx = state.transactions.find((t) => t.id === viewTx.getAttribute('data-view-tx'));
                openReceiptModal(tx);
                return;
            }

            const printBtn = e.target.closest('[data-print-paper]');
            if (printBtn && global.__LAST_RECEIPT_TX__) {
                printStruk(global.__LAST_RECEIPT_TX__, printBtn.getAttribute('data-print-paper'), state.settings);
                return;
            }

            if (e.target.closest('[data-close-modal]') || e.target.hasAttribute('data-modal-backdrop')) {
                closeModal();
            }
        });

        document.addEventListener('input', (e) => {
            if (e.target.id === 'kasir-search-input') {
                state.kasirSearch = e.target.value;
                renderKasirView(document.getElementById('app-main'));
                const el = document.getElementById('kasir-search-input');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            } else if (e.target.id === 'produk-search-input') {
                state.produkSearch = e.target.value;
                renderProdukView(document.getElementById('app-main'));
                const el = document.getElementById('produk-search-input');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            } else if (e.target.id === 'riwayat-search-input') {
                state.riwayatSearch = e.target.value;
                renderRiwayatView(document.getElementById('app-main'));
                const el = document.getElementById('riwayat-search-input');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            } else if (e.target.id === 'kasir-diskon') {
                state.diskon = Number(e.target.value) || 0;
                renderApp();
            } else if (e.target.id === 'kasir-bayar') {
                state.jumlahBayar = e.target.value;
                renderApp();
                const el = document.getElementById('kasir-bayar');
                if (el) el.focus();
            }
        });

        document.addEventListener('change', (e) => {
            if (e.target.id === 'kasir-cat-filter') {
                state.kasirCatFilter = e.target.value;
                renderApp();
            } else if (e.target.id === 'kasir-metode') {
                state.metodeBayar = e.target.value;
                renderApp();
            } else if (e.target.hasAttribute('data-cart-qty')) {
                const idx = Number(e.target.getAttribute('data-cart-qty'));
                if (state.cart[idx]) {
                    state.cart[idx].qtyBeli = Math.max(0.01, Number(e.target.value) || 1);
                    renderApp();
                }
            } else if (e.target.hasAttribute('data-cart-unit')) {
                const idx = Number(e.target.getAttribute('data-cart-unit'));
                if (state.cart[idx]) {
                    state.cart[idx].satuanBeliId = e.target.value;
                    renderApp();
                }
            }
        });

        document.addEventListener('submit', async (e) => {
            const form = e.target;
            if (!['form-kategori', 'form-satuan', 'form-produk', 'form-settings'].includes(form.id)) return;
            e.preventDefault();
            clearFormErrors(form);

            const fd = new FormData(form);
            const raw = Object.fromEntries(fd.entries());
            const submitBtn = form.querySelector('button[type="submit"]');

            if (form.id === 'form-kategori') {
                if (!raw.nama.trim()) {
                    showFormErrors(form, { nama: ['Nama kategori wajib diisi.'] });
                    return;
                }
                const record = {
                    id: raw.id || generateUlid(),
                    nama: raw.nama.trim(),
                    keterangan: raw.keterangan.trim() || null
                };
                await withButtonLoading(submitBtn, async () => {
                    await db.categories.put(record);
                    const res = await apiRequest('save_category', 'POST', record);
                    if (!res.ok) await Sync.enqueue('category', 'save_category', record);
                    await loadLocalData();
                    closeModal();
                    renderApp();
                    showToast('Kategori berhasil disimpan.', 'success');
                });
            } else if (form.id === 'form-satuan') {
                const errs = {};
                if (!raw.nama.trim()) errs.nama = ['Nama satuan wajib diisi.'];
                if (!raw.kode.trim()) errs.kode = ['Kode satuan wajib diisi.'];
                if (!raw.faktor_dasar || Number(raw.faktor_dasar) <= 0) errs.faktor_dasar = ['Faktor dasar harus lebih dari 0.'];
                if (Object.keys(errs).length) {
                    showFormErrors(form, errs);
                    return;
                }
                const record = {
                    id: raw.id || generateUlid(),
                    nama: raw.nama.trim(),
                    kode: raw.kode.trim(),
                    grup: raw.grup,
                    faktor_dasar: Number(raw.faktor_dasar)
                };
                await withButtonLoading(submitBtn, async () => {
                    await db.units.put(record);
                    const res = await apiRequest('save_unit', 'POST', record);
                    if (!res.ok) await Sync.enqueue('unit', 'save_unit', record);
                    await loadLocalData();
                    closeModal();
                    renderApp();
                    showToast('Satuan berhasil disimpan.', 'success');
                });
            } else if (form.id === 'form-produk') {
                const errs = {};
                if (!raw.nama.trim()) errs.nama = ['Nama produk wajib diisi.'];
                if (!raw.kategori_id) errs.kategori_id = ['Kategori produk wajib dipilih.'];
                if (!raw.satuan_dasar_id) errs.satuan_dasar_id = ['Satuan dasar wajib dipilih.'];
                if (raw.harga_jual === '' || Number(raw.harga_jual) < 0) errs.harga_jual = ['Harga jual wajib diisi.'];
                if (raw.stok === '' || Number(raw.stok) < 0) errs.stok = ['Stok wajib diisi.'];
                if (Object.keys(errs).length) {
                    showFormErrors(form, errs);
                    return;
                }

                const kat = state.categories.find((c) => c.id === raw.kategori_id);
                const sat = state.units.find((u) => u.id === raw.satuan_dasar_id);
                const record = {
                    id: raw.id || generateUlid(),
                    kategori_id: raw.kategori_id,
                    satuan_dasar_id: raw.satuan_dasar_id,
                    kode: raw.kode.trim() || null,
                    nama: raw.nama.trim(),
                    harga_jual: Number(raw.harga_jual),
                    harga_modal: Number(raw.harga_modal || 0),
                    stok: Number(raw.stok),
                    stok_minimum: Number(raw.stok_minimum || 0),
                    aktif: 1,
                    kategori_nama: kat?.nama || '',
                    satuan_nama: sat?.nama || '',
                    satuan_kode: sat?.kode || '',
                    satuan_grup: sat?.grup || '',
                    satuan_faktor: sat?.faktor_dasar || 1
                };
                await withButtonLoading(submitBtn, async () => {
                    await db.products.put(record);
                    const res = await apiRequest('save_product', 'POST', record);
                    if (!res.ok) await Sync.enqueue('product', 'save_product', record);
                    await loadLocalData();
                    closeModal();
                    renderApp();
                    showToast('Produk berhasil disimpan.', 'success');
                });
            } else if (form.id === 'form-settings') {
                if (!raw.app_name.trim()) {
                    showFormErrors(form, { app_name: ['Nama aplikasi wajib diisi.'] });
                    return;
                }
                const payload = {
                    app_name: raw.app_name.trim(),
                    app_subtitle: raw.app_subtitle.trim(),
                    receipt_footer: raw.receipt_footer.trim()
                };
                await withButtonLoading(submitBtn, async () => {
                    state.settings = Object.assign({}, state.settings, payload);
                    await setPref('settings', state.settings);
                    const res = await apiRequest('save_settings', 'POST', payload);
                    if (!res.ok) {
                        await Sync.enqueue('settings', 'save_settings', payload);
                        showToast('Identitas tersimpan offline & akan disinkronkan.', 'info');
                    } else {
                        if (res.data) state.settings = Object.assign({}, DEFAULT_SETTINGS, res.data);
                        await setPref('settings', state.settings);
                        showToast('Identitas aplikasi berhasil disimpan.', 'success');
                    }
                    closeModal();
                    renderApp();
                });
            }
        });
    }

    // =========================================================================
    // Bootstrap Aplikasi
    // =========================================================================
    async function init() {
        initNativePwaGuards();
        const savedTheme = await getPref('theme', null);
        if (savedTheme) applyTheme(savedTheme);
        bindGlobalEvents();
        await loadLocalData();
        renderApp();
        startSyncWatcher();
        syncNow(true);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
