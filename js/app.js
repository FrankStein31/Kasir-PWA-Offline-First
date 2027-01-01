/**
 * Aplikasi Kasir - Heidy (Offline-First PWA + MySQL Sync + Bilingual ID/EN)
 */
(function (global) {
    'use strict';

    const APP_VERSION = (global.__KASIR_BOOTSTRAP__ && global.__KASIR_BOOTSTRAP__.appVersion) || '1.0.2';
    const { svg } = global.KasirIcons;
    const { t, setLang, getLang } = global.KasirI18n;
    const { getDb, initTenantDb, generateUlid, generateUuid, getPref, setPref } = global.KasirDB;
    const { request: apiRequest, upload: apiUpload, setAuthToken, clearAuthToken } = global.KasirAPI;
    const Sync = global.KasirSync;
    const { getSatuanSeGrup, hitungKonversi, clampQtyToStock } = global.KasirKonversi;
    const { printStruk } = global.KasirPrint;

    const AUTH_CACHE_KEY = 'kasir_cached_auth';
    const BOOTSTRAP = global.__KASIR_BOOTSTRAP__ || {};
    const BOOT_AUTH = BOOTSTRAP.auth || { authenticated: false, role: null, tenant: null, adminUsername: null };

    const DEFAULT_SETTINGS = {
        app_name: 'Kasir PWA',
        app_subtitle: 'Aplikasi Kasir Offline-First',
        app_logo_url: 'icons/icon.png',
        receipt_footer: 'Terima kasih telah berbelanja'
    };

    const state = {
        authRole: BOOT_AUTH.authenticated ? BOOT_AUTH.role : null, // 'tenant' | 'admin' | null
        currentTenant: BOOT_AUTH.tenant || null,
        adminUsername: BOOT_AUTH.adminUsername || '311202',
        authTab: 'login',       // 'login' | 'register'
        adminTenants: [],
        adminSearch: '',
        adminRevealedIds: new Set(),
        adminActiveTenant: null,
        view: 'view-dashboard', // 'view-dashboard' | 'view-kasir' | 'view-produk' | 'view-riwayat'
        produkTab: 'produk',    // 'produk' | 'kategori' | 'satuan'
        settingsTab: 'store',   // 'store' | 'account'
        categories: [],
        units: [],
        products: [],
        transactions: [],
        settings: Object.assign({}, DEFAULT_SETTINGS, BOOTSTRAP.settings || {}),
        featureFlags: Object.assign({}, BOOTSTRAP.featureFlags || {}),
        adminFeatures: [],
        cart: [],               // [{ produkId, satuanBeliId, qtyBeli }]
        kasirSearch: '',
        kasirCatFilter: 'all',
        kasirMobileTab: 'catalog', // 'catalog' | 'cart'
        produkSearch: '',
        produkCatFilter: 'all',
        satuanGrupFilter: 'all',
        riwayatSearch: '',
        riwayatPeriod: 'weekly', // 'all' | 'weekly' | 'monthly'
        riwayatMethod: 'all',    // 'all' | 'tunai' | 'qris' | 'transfer'
        metodeBayar: 'tunai',
        diskon: 0,
        jumlahBayar: '',
        pendingCount: 0,
        isOnline: navigator.onLine,
        isSyncing: false,
        themePref: localStorage.getItem('kasir_theme') || 'auto',
        chartInstance: null,
        riwayatChartInstance: null
    };

    function cacheAuthState() {
        try {
            if (state.authRole === 'tenant' && state.currentTenant) {
                localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify({
                    role: 'tenant',
                    tenant: state.currentTenant
                }));
            } else {
                localStorage.removeItem(AUTH_CACHE_KEY);
            }
        } catch (_) {}
    }

    function getCachedAuthState() {
        try {
            const raw = localStorage.getItem(AUTH_CACHE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
    }

    function handleUnauthorized() {
        clearAuthToken();
        state.authRole = null;
        state.currentTenant = null;
        state.authTab = 'login';
        state.cart = [];
        cacheAuthState();
        closeModal();
        renderApp(true);
    }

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
        btn.innerHTML = `<span class="btn-spinner"></span><span>${escapeHtml(t('processing'))}</span>`;
        try {
            return await fn();
        } catch (err) {
            showToast(t('err_generic'), 'error');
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
        const db = getDb();
        const [categories, units, products, transactions, pendingCount, savedSettings, savedFlags, savedLang] = await Promise.all([
            db.categories.orderBy('nama').toArray(),
            db.units.toArray(),
            db.products.orderBy('nama').toArray(),
            db.transactions.orderBy('tanggal').reverse().toArray(),
            Sync.getPendingCount(),
            getPref('settings', null),
            getPref('feature_flags', null),
            getPref('language', null)
        ]);
        state.categories = categories;
        state.units = units;
        state.products = products;
        state.transactions = transactions;
        state.pendingCount = pendingCount;
        if (savedSettings && typeof savedSettings === 'object') {
            state.settings = Object.assign({}, DEFAULT_SETTINGS, savedSettings);
        }
        if (savedFlags && typeof savedFlags === 'object') {
            state.featureFlags = Object.assign({}, state.featureFlags, savedFlags);
        }
        if (savedLang) {
            setLang(savedLang);
        }
    }

    function isFeatureEnabled(code) {
        if (!code) return true;
        return state.featureFlags[code] !== false;
    }

    function handleFeatureDisabledResponse(res) {
        if (res && res.status === 403 && res.data && res.data.feature_disabled) {
            if (res.data.feature_code) {
                state.featureFlags[res.data.feature_code] = false;
                setPref('feature_flags', state.featureFlags).catch(() => {});
            }
            openFeatureDisabledModal();
            return true;
        }
        return false;
    }

    let aboutLogoClicks = 0;
    let aboutLogoTimer = null;

    function resetAboutLogoCounter() {
        aboutLogoClicks = 0;
        if (aboutLogoTimer) {
            clearTimeout(aboutLogoTimer);
            aboutLogoTimer = null;
        }
    }

    async function syncNow(silent = true) {
        if (state.authRole !== 'tenant') return;
        if (state.isSyncing) return;
        state.isSyncing = true;
        updateStatusPill();
        try {
            const res = await Sync.syncAll();
            if (res.unauthorized) {
                handleUnauthorized();
                return;
            }
            state.isOnline = !res.offline;
            await loadLocalData();
            renderApp();

            if (res.appVersion && res.appVersion !== APP_VERSION) {
                const guardKey = `kasir_updating_${res.appVersion}`;
                if (!sessionStorage.getItem(guardKey)) {
                    sessionStorage.setItem(guardKey, '1');
                    showToast(t('update_found_reloading'), 'info');
                    if (typeof global.applyAppUpdateHardRefresh === 'function') {
                        setTimeout(() => global.applyAppUpdateHardRefresh(), 900);
                    }
                    return;
                }
            }

            if (!res.ok && res.isHtmlSessionExpired && navigator.onLine) {
                const lastReload = Number(sessionStorage.getItem('kasir_nav_refresh_ts') || '0');
                if (Date.now() - lastReload > 60000) {
                    sessionStorage.setItem('kasir_nav_refresh_ts', String(Date.now()));
                    window.location.reload();
                    return;
                }
            }

            if (!silent) {
                if (res.ok) {
                    showToast(t('sync_done'), 'success');
                } else {
                    showToast(t('server_unavailable'), 'info');
                }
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
            pill.innerHTML = `<span class="status-dot"></span><span>${escapeHtml(t('status_offline'))}${state.pendingCount ? ` (${state.pendingCount})` : ''}</span>`;
        } else if (state.pendingCount > 0) {
            pill.classList.add('is-pending');
            pill.innerHTML = `<span class="status-dot"></span><span>${escapeHtml(t('status_queue'))}: ${state.pendingCount}</span>`;
        } else {
            pill.innerHTML = `<span class="status-dot"></span><span>${escapeHtml(state.isSyncing ? t('status_syncing') : t('status_online'))}</span>`;
        }
    }

    // =========================================================================
    // Render Auth (Login / Register) & Panel Admin Multi-Tenant
    // =========================================================================
    function renderAuthView(root) {
        const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
        const lang = getLang();
        document.title = 'Kasir PWA Offline-First';

        root.innerHTML = `
            <div class="auth-shell">
                <div class="auth-topbar">
                    <div class="seg-tabs" style="margin-bottom:0; width:auto;">
                        <button type="button" class="seg-tab ${lang === 'id' ? 'active' : ''}" data-set-lang="id" style="padding:5px 12px;">ID</button>
                        <button type="button" class="seg-tab ${lang === 'en' ? 'active' : ''}" data-set-lang="en" style="padding:5px 12px;">EN</button>
                    </div>
                    <button type="button" class="btn btn-icon" data-action="toggle-theme" aria-label="Theme">
                        ${svg(isDark ? 'sun' : 'moon', 17)}
                    </button>
                </div>

                <div class="auth-card">
                    <div class="auth-brand">
                        <img src="icons/icon.png" alt="Logo">
                        <div>
                            <h1 class="auth-brand-title">Kasir PWA</h1>
                            <p class="auth-brand-sub">Aplikasi Kasir Offline-First</p>
                        </div>
                    </div>

                    <div class="seg-tabs" role="tablist">
                        <button type="button" class="seg-tab ${state.authTab === 'login' ? 'active' : ''}" data-auth-tab="login">${escapeHtml(t('auth_tab_login'))}</button>
                        <button type="button" class="seg-tab ${state.authTab === 'register' ? 'active' : ''}" data-auth-tab="register">${escapeHtml(t('auth_tab_register'))}</button>
                    </div>

                    ${state.authTab === 'login' ? `
                        <form id="form-auth-login" novalidate>
                            <div class="form-group">
                                <label class="form-label" for="auth-login-usn">${escapeHtml(t('auth_username'))}</label>
                                <input type="text" id="auth-login-usn" name="username" class="neu-input" autocomplete="username" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="${escapeHtml(t('auth_username_placeholder'))}">
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="auth-login-pw">${escapeHtml(t('auth_password'))}</label>
                                <div class="pw-wrap">
                                    <input type="password" id="auth-login-pw" name="password" class="neu-input" autocomplete="current-password" placeholder="${escapeHtml(t('auth_password_placeholder'))}">
                                    <button type="button" class="pw-toggle" data-toggle-pw="auth-login-pw" aria-label="Toggle Password">${svg('eye', 16)}</button>
                                </div>
                            </div>
                            <button type="submit" class="btn btn-primary btn-block" style="margin-top:6px;">
                                ${svg('lock', 15)}<span>${escapeHtml(t('auth_login_btn'))}</span>
                            </button>
                        </form>
                    ` : `
                        <form id="form-auth-register" novalidate>
                            <div class="form-group">
                                <label class="form-label" for="auth-reg-toko">${escapeHtml(t('auth_store_name'))}</label>
                                <input type="text" id="auth-reg-toko" name="nama_toko" class="neu-input" placeholder="${escapeHtml(t('auth_store_placeholder'))}">
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="auth-reg-usn">${escapeHtml(t('auth_username'))}</label>
                                <input type="text" id="auth-reg-usn" name="username" class="neu-input" autocomplete="username" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="${escapeHtml(t('auth_username_placeholder'))}">
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="auth-reg-pw">${escapeHtml(t('auth_password'))}</label>
                                <div class="pw-wrap">
                                    <input type="password" id="auth-reg-pw" name="password" class="neu-input" autocomplete="new-password" placeholder="${escapeHtml(t('auth_password_placeholder'))}">
                                    <button type="button" class="pw-toggle" data-toggle-pw="auth-reg-pw" aria-label="Toggle Password">${svg('eye', 16)}</button>
                                </div>
                            </div>
                            <button type="submit" class="btn btn-primary btn-block" style="margin-top:6px;">
                                ${svg('plus', 15)}<span>${escapeHtml(t('auth_register_btn'))}</span>
                            </button>
                        </form>
                    `}
                </div>
            </div>
        `;
    }

    function renderAdminTenantRowsHtml() {
        const q = state.adminSearch.trim().toLowerCase();
        const filtered = state.adminTenants.filter((tn) => {
            if (!q) return true;
            return String(tn.nama_toko || '').toLowerCase().includes(q)
                || String(tn.username || '').toLowerCase().includes(q);
        });

        if (filtered.length === 0) {
            return `<div class="empty-state">${escapeHtml(t('admin_no_tenant'))}</div>`;
        }

        return filtered.map((tn) => {
            const revealed = state.adminRevealedIds.has(tn.id);
            const pwVal = tn.password || '';
            const pwDisplay = revealed ? (pwVal || '-') : '••••••••';
            return `
                <div class="tenant-card-row" data-tenant-row="${escapeHtml(tn.id)}">
                    <div class="tenant-top">
                        <div style="min-width:0;">
                            <div class="tenant-title">${escapeHtml(tn.nama_toko)}</div>
                            <div class="item-meta">@${escapeHtml(tn.username)}</div>
                        </div>
                        <span class="badge ${Number(tn.fitur_aktif_count) < Number(tn.fitur_total_count) ? 'badge-warn' : 'badge-success'}" style="white-space:nowrap;">
                            ${Number(tn.fitur_aktif_count)}/${Number(tn.fitur_total_count)} ${escapeHtml(t('admin_stat_features'))}
                        </span>
                    </div>

                    <div class="tenant-cred-box">
                        <span class="tenant-cred-pair">
                            ${svg('user', 13)}
                            <span>USN:</span>
                            <span class="tenant-cred-val">${escapeHtml(tn.username)}</span>
                        </span>
                        <span class="tenant-cred-pair">
                            ${svg('key', 13)}
                            <span>PW:</span>
                            <span class="tenant-cred-val" data-pw-val="${escapeHtml(tn.id)}">${escapeHtml(pwDisplay)}</span>
                        </span>
                        <span class="tenant-cred-actions">
                            <button type="button" class="btn btn-icon btn-sm" data-admin-toggle-pw="${escapeHtml(tn.id)}" title="Tampilkan / Sembunyikan">
                                ${svg(revealed ? 'eyeOff' : 'eye', 14)}
                            </button>
                            <button type="button" class="btn btn-icon btn-sm" data-admin-copy-pw="${escapeHtml(tn.id)}" title="Salin Password">
                                ${svg('copy', 14)}
                            </button>
                        </span>
                    </div>

                    <div class="tenant-meta-row">
                        <span class="item-meta">${Number(tn.produk_count)} ${escapeHtml(t('admin_stat_products'))} · ${Number(tn.transaksi_count)} ${escapeHtml(t('admin_stat_tx'))}</span>
                        <div class="tenant-actions">
                            <button type="button" class="btn btn-sm btn-primary" data-admin-open-features="${escapeHtml(tn.id)}">
                                ${svg('sliders', 13)}<span>${escapeHtml(t('admin_feat_btn'))}</span>
                            </button>
                            <button type="button" class="btn btn-sm" data-admin-edit-tenant="${escapeHtml(tn.id)}">
                                ${svg('edit', 13)}<span>${escapeHtml(t('admin_edit_btn'))}</span>
                            </button>
                            <button type="button" class="btn btn-sm btn-danger" data-admin-del-tenant="${escapeHtml(tn.id)}">
                                ${svg('trash', 13)}<span>${escapeHtml(t('admin_del_btn'))}</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderAdminMultiTenantBody() {
        return `
            <div class="section-header" style="margin-bottom:8px;">
                <h2 class="section-title">${svg('users', 16)} ${escapeHtml(t('admin_tenants_title'))} (${state.adminTenants.length})</h2>
                <button type="button" class="btn btn-sm" data-action="admin-refresh-tenants">${svg('sync', 13)}<span>${escapeHtml(t('admin_refresh_btn'))}</span></button>
            </div>
            <div class="search-box">
                ${svg('search', 15)}
                <input type="search" id="admin-search-input" class="neu-input" placeholder="${escapeHtml(t('admin_search_tenant'))}" value="${escapeHtml(state.adminSearch)}">
            </div>
            <div id="admin-tenant-list" class="neu-card" style="margin-bottom:14px; padding:4px 12px;">
                ${renderAdminTenantRowsHtml()}
            </div>

            <div class="neu-card" style="margin-bottom:12px;">
                <form id="form-admin-password" novalidate>
                    <div class="admin-group-title" style="margin-top:0;">${escapeHtml(t('admin_account_title'))} (@${escapeHtml(state.adminUsername || '311202')})</div>
                    <div class="form-group">
                        <label class="form-label" for="admin-new-usn">${escapeHtml(t('admin_new_usn'))}</label>
                        <input type="text" id="admin-new-usn" name="new_username" class="neu-input" placeholder="${escapeHtml(state.adminUsername || '311202')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="admin-old-pass">${escapeHtml(t('admin_old_pass'))}</label>
                        <input type="password" id="admin-old-pass" name="old_password" class="neu-input" autocomplete="current-password">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="admin-new-pass">${escapeHtml(t('admin_new_pass'))}</label>
                        <input type="password" id="admin-new-pass" name="new_password" class="neu-input" autocomplete="new-password">
                    </div>
                    <button type="submit" class="btn btn-block">${escapeHtml(t('admin_pass_save_btn'))}</button>
                </form>
            </div>

            <button type="button" class="btn btn-danger btn-block" data-action="admin-logout">${svg('logout', 15)}<span>${escapeHtml(t('admin_logout_full'))}</span></button>
        `;
    }

    function renderAdminDashboardView(root) {
        const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
        document.title = t('admin_panel_title');

        root.innerHTML = `
            <header class="app-header">
                <div class="brand-row">
                    <img class="brand-logo" src="icons/icon.png" alt="Logo">
                    <div class="brand-wrap">
                        <h1 class="brand-title">Panel Admin</h1>
                        <span class="brand-sub">${escapeHtml(t('admin_tenants_title'))}</span>
                    </div>
                </div>
                <div class="header-actions">
                    <button type="button" class="btn btn-icon" data-action="toggle-theme" aria-label="Theme">
                        ${svg(isDark ? 'sun' : 'moon', 17)}
                    </button>
                </div>
            </header>
            <main id="app-main" class="app-main">
                <div class="admin-shell">
                    ${renderAdminMultiTenantBody()}
                </div>
            </main>
        `;
    }

    async function loadAdminTenantsAndRefresh() {
        const res = await apiRequest('admin_tenants', 'GET');
        if (res.offline || res.serverDown) {
            showToast(t('admin_offline_err'), 'error');
            return false;
        }
        if (res.status === 401) {
            handleUnauthorized();
            return false;
        }
        if (res.ok && res.data) {
            state.adminTenants = res.data.tenants || [];
            if (res.data.admin_username) state.adminUsername = res.data.admin_username;
            return true;
        }
        return false;
    }

    // =========================================================================
    // Render Shell & Navigasi
    // =========================================================================
    function renderApp(resetScroll = false) {
        const root = document.getElementById('app-root');
        if (!root) return;

        if (!state.authRole) {
            renderAuthView(root);
            return;
        }
        if (state.authRole === 'admin') {
            renderAdminDashboardView(root);
            return;
        }

        const prevMain = document.getElementById('app-main');
        const prevScroll = (!resetScroll && prevMain) ? prevMain.scrollTop : 0;

        const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
        const appName = state.settings.app_name || 'Kasir PWA';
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
                    <button type="button" id="sync-status-pill" class="status-pill" data-action="sync-now">
                        <span class="status-dot"></span>
                        <span>${escapeHtml(t('status_online'))}</span>
                    </button>
                    <button type="button" class="btn btn-icon" data-action="toggle-theme" aria-label="Tema">
                        ${svg(isDark ? 'sun' : 'moon', 17)}
                    </button>
                    <button type="button" class="btn btn-icon" data-action="open-settings" aria-label="${escapeHtml(t('settings_title'))}">
                        ${svg('settings', 17)}
                    </button>
                </div>
            </header>

            <main id="app-main" class="app-main"></main>

            <nav class="bottom-nav" aria-label="Navigasi utama">
                <button type="button" class="nav-btn ${state.view === 'view-dashboard' ? 'active' : ''}" data-nav="view-dashboard">
                    ${svg('dashboard', 18)}
                    <span>${escapeHtml(t('nav_dashboard'))}</span>
                </button>
                <button type="button" class="nav-btn ${state.view === 'view-kasir' ? 'active' : ''}" data-nav="view-kasir">
                    ${svg('cashier', 18)}
                    <span>${escapeHtml(t('nav_kasir'))}${state.cart.length ? ` (${state.cart.length})` : ''}</span>
                </button>
                <button type="button" class="nav-btn ${state.view === 'view-produk' ? 'active' : ''}" data-nav="view-produk">
                    ${svg('box', 18)}
                    <span>${escapeHtml(t('nav_produk'))}</span>
                </button>
                <button type="button" class="nav-btn ${state.view === 'view-riwayat' ? 'active' : ''}" data-nav="view-riwayat">
                    ${svg('history', 18)}
                    <span>${escapeHtml(t('nav_riwayat'))}</span>
                </button>
            </nav>
        `;

        updateStatusPill();
        const main = document.getElementById('app-main');
        if (state.view === 'view-dashboard') renderDashboardView(main);
        else if (state.view === 'view-kasir') renderKasirView(main);
        else if (state.view === 'view-produk') renderProdukView(main);
        else if (state.view === 'view-riwayat') renderRiwayatView(main);

        if (!resetScroll && prevScroll > 0 && main) {
            main.scrollTop = prevScroll;
        }
    }

    // =========================================================================
    // View 1: Dashboard
    // =========================================================================
    function formatDeltaText(cur, prev, suffix) {
        if (prev <= 0 && cur <= 0) return { text: `0% ${suffix}`, cls: '' };
        if (prev <= 0 && cur > 0) return { text: `+100% ${suffix}`, cls: 'up' };
        const pct = Math.round(((cur - prev) / prev) * 100);
        if (pct > 0) return { text: `+${pct}% ${suffix}`, cls: 'up' };
        if (pct < 0) return { text: `${pct}% ${suffix}`, cls: 'down' };
        return { text: `0% ${suffix}`, cls: '' };
    }

    function renderDashboardView(container) {
        const now = new Date();
        const today = todayISO();
        const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        const yesterday = toISODate(yesterdayDate);
        const monthPrefix = today.slice(0, 7);
        const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const prevMonthPrefix = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

        const txToday = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(today));
        const txYesterday = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(yesterday));
        const txMonth = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(monthPrefix));
        const txPrevMonth = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(prevMonthPrefix));

        const incomeToday = txToday.reduce((sum, tx) => sum + Number(tx.total_akhir || 0), 0);
        const incomeYesterday = txYesterday.reduce((sum, tx) => sum + Number(tx.total_akhir || 0), 0);
        const incomeMonth = txMonth.reduce((sum, tx) => sum + Number(tx.total_akhir || 0), 0);
        const incomePrevMonth = txPrevMonth.reduce((sum, tx) => sum + Number(tx.total_akhir || 0), 0);

        const todayDelta = formatDeltaText(incomeToday, incomeYesterday, t('vs_yesterday'));
        const monthDelta = formatDeltaText(incomeMonth, incomePrevMonth, t('vs_last_month'));

        const lowStockProducts = state.products
            .filter((p) => Number(p.stok || 0) <= Number(p.stok_minimum || 0))
            .sort((a, b) => Number(a.stok || 0) - Number(b.stok || 0));

        let week7Sum = 0;
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            week7Sum += state.transactions
                .filter((tx) => String(tx.tanggal || '').startsWith(iso))
                .reduce((acc, tx) => acc + Number(tx.total_akhir || 0), 0);
        }

        container.innerHTML = `
            <div class="kpi-grid">
                <div class="neu-card kpi-card">
                    <span class="kpi-label">${escapeHtml(t('kpi_income_today'))}</span>
                    <span class="kpi-value accent">${formatRp(incomeToday)}</span>
                    <span class="kpi-delta ${todayDelta.cls}">${escapeHtml(todayDelta.text)}</span>
                </div>
                <div class="neu-card kpi-card" style="cursor:pointer;" data-nav="view-riwayat">
                    <span class="kpi-label">${escapeHtml(t('kpi_income_month'))}</span>
                    <span class="kpi-value success">${formatRp(incomeMonth)}</span>
                    <span class="kpi-delta ${monthDelta.cls}">${escapeHtml(monthDelta.text)}</span>
                </div>
                <div class="neu-card kpi-card" style="cursor:pointer;" data-nav="view-riwayat">
                    <span class="kpi-label">${escapeHtml(t('kpi_tx_today'))}</span>
                    <span class="kpi-value">${txToday.length} ${escapeHtml(t('unit_nota'))}</span>
                </div>
                <div class="neu-card kpi-card" style="cursor:pointer;" data-nav="view-produk">
                    <span class="kpi-label">${escapeHtml(t('kpi_low_stock'))}</span>
                    <span class="kpi-value ${lowStockProducts.length > 0 ? 'warning' : ''}">${lowStockProducts.length} ${escapeHtml(t('unit_produk'))}</span>
                </div>
            </div>

            <div class="neu-card" style="margin-bottom: 12px;">
                <div class="section-header">
                    <h2 class="section-title">${escapeHtml(t('chart_title'))}</h2>
                    <span class="badge">${formatRp(week7Sum)}</span>
                </div>
                <div class="chart-wrap">
                    <canvas id="income-chart"></canvas>
                </div>
            </div>

            <div class="neu-card">
                <div class="section-header">
                    <h2 class="section-title">${escapeHtml(t('low_stock_title'))}</h2>
                    ${lowStockProducts.length > 0 ? `<span class="badge badge-warn">${lowStockProducts.length}</span>` : ''}
                </div>
                ${lowStockProducts.length === 0
                    ? `<div class="empty-state">${escapeHtml(t('low_stock_empty'))}</div>`
                    : `<div class="cart-list">
                        ${lowStockProducts.slice(0, 8).map((p) => {
                            const stok = Number(p.stok || 0);
                            const badgeHtml = stok <= 0
                                ? `<span class="badge badge-danger">${escapeHtml(t('stock_empty'))}</span>`
                                : `<span class="badge badge-warn">${escapeHtml(t('low_stock_left'))} ${formatQty(stok)} ${escapeHtml(p.satuan_kode || '')}</span>`;
                            return `
                                <div class="list-row">
                                    <div class="item-info">
                                        <div class="item-title">${escapeHtml(p.nama)}</div>
                                        <div class="item-meta">${escapeHtml(t('low_stock_min'))}: ${formatQty(p.stok_minimum)} ${escapeHtml(p.satuan_kode || '')}</div>
                                    </div>
                                    <div class="item-right">
                                        ${badgeHtml}
                                        <button type="button" class="btn btn-sm btn-primary" data-add-stock="${escapeHtml(p.id)}" aria-label="${escapeHtml(t('modal_add_stock'))}">${svg('plus', 13)}<span>${escapeHtml(t('btn_add_stock'))}</span></button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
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
                    label: t('chart_label'),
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
    // View 2: Kasir
    // =========================================================================
    function renderKasirCatalogRegion() {
        const region = document.getElementById('kasir-catalog-region');
        if (!region) return;
        const q = state.kasirSearch.trim().toLowerCase();
        const filteredProducts = state.products.filter((p) => {
            if (Number(p.aktif) === 0) return false;
            if (state.kasirCatFilter !== 'all' && p.kategori_id !== state.kasirCatFilter) return false;
            if (q && !String(p.nama).toLowerCase().includes(q) && !String(p.kode || '').toLowerCase().includes(q)) return false;
            return true;
        });

        if (filteredProducts.length === 0) {
            region.innerHTML = `<div class="neu-card empty-state">${escapeHtml(t('empty_product_kasir'))}</div>`;
            return;
        }

        region.innerHTML = `<div class="product-grid">
            ${filteredProducts.map((p) => {
                const stok = Number(p.stok || 0);
                const stokMin = Number(p.stok_minimum || 0);
                const isOut = stok <= 0;
                const inCartCount = state.cart.filter((c) => c.produkId === p.id).length;
                const cartQtySum = state.cart
                    .filter((c) => c.produkId === p.id)
                    .reduce((s, c) => s + Number(c.qtyBeli || 0), 0);
                const stockLabel = isOut
                    ? `<span class="badge badge-danger">${escapeHtml(t('stock_empty'))}</span>`
                    : (stok <= stokMin
                        ? `<span class="badge badge-warn">${escapeHtml(t('stock_label'))}: ${formatQty(stok)} ${escapeHtml(p.satuan_kode || '')}</span>`
                        : `${escapeHtml(t('stock_label'))}: ${formatQty(stok)} ${escapeHtml(p.satuan_kode || '')}`);

                return `
                    <button type="button" class="product-tile ${inCartCount > 0 ? 'in-cart' : ''} ${isOut ? 'is-out' : ''}" data-add-cart="${escapeHtml(p.id)}">
                        ${inCartCount > 0 ? `<span class="product-tile-qty-badge">${formatQty(cartQtySum)}x</span>` : ''}
                        <div class="product-tile-name" style="padding-right:${inCartCount > 0 ? '26px' : '0'};">${escapeHtml(p.nama)}</div>
                        <div>
                            <div class="product-tile-price">${formatRp(p.harga_jual)} / ${escapeHtml(p.satuan_kode || p.satuan_nama || '')}</div>
                            <div class="product-tile-stock" style="margin-top:3px;">${stockLabel}</div>
                        </div>
                    </button>
                `;
            }).join('')}
        </div>`;
    }

    function renderKasirView(container) {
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

        const showFloatingBar = state.kasirMobileTab === 'catalog' && state.cart.length > 0;
        container.classList.toggle('has-cart-bar', showFloatingBar);

        container.innerHTML = `
            <div class="seg-tabs kasir-mobile-tabs" role="tablist">
                <button type="button" class="seg-tab ${state.kasirMobileTab === 'catalog' ? 'active' : ''}" data-ktab="catalog">${escapeHtml(t('kasir_tab_catalog'))}</button>
                <button type="button" class="seg-tab ${state.kasirMobileTab === 'cart' ? 'active' : ''}" data-ktab="cart">${escapeHtml(t('kasir_tab_cart'))}${state.cart.length ? ` (${state.cart.length})` : ''}</button>
            </div>

            <div class="kasir-layout">
                <div class="${state.kasirMobileTab !== 'catalog' ? 'kasir-col-hidden' : ''}">
                    <div class="search-box">
                        ${svg('search', 15)}
                        <input type="search" id="kasir-search-input" class="neu-input" placeholder="${escapeHtml(t('search_product_kasir'))}" value="${escapeHtml(state.kasirSearch)}">
                    </div>

                    <div class="pill-scroll" role="tablist" aria-label="${escapeHtml(t('all_categories'))}">
                        <button type="button" class="filter-pill ${state.kasirCatFilter === 'all' ? 'active' : ''}" data-cat-filter="all">${escapeHtml(t('all_categories'))}</button>
                        ${state.categories.map((c) => `
                            <button type="button" class="filter-pill ${state.kasirCatFilter === c.id ? 'active' : ''}" data-cat-filter="${escapeHtml(c.id)}">${escapeHtml(c.nama)}</button>
                        `).join('')}
                    </div>

                    <div id="kasir-catalog-region"></div>
                </div>

                <div class="neu-card ${state.kasirMobileTab !== 'cart' ? 'kasir-col-hidden' : ''}">
                    <div class="section-header">
                        <h2 class="section-title">${escapeHtml(t('cart_title'))}</h2>
                        ${state.cart.length > 0 ? `<button type="button" class="btn btn-sm btn-danger" data-action="clear-cart">${escapeHtml(t('cart_clear'))}</button>` : ''}
                    </div>

                    ${computedCart.length === 0
                        ? `<div class="empty-state">${escapeHtml(t('cart_empty'))}</div>`
                        : `<div class="cart-list">
                            ${computedCart.map(({ idx, item, produk, satuanDasar, satuanBeli, grupUnits, calc }) => `
                                <div class="cart-item">
                                    <div class="cart-item-top">
                                        <strong style="font-size:13px;">${escapeHtml(produk?.nama || '')}</strong>
                                        <div style="display:flex; align-items:center; gap:8px;">
                                            <span class="cart-subtotal">${formatRp(calc.subtotal)}</span>
                                            <button type="button" class="btn btn-sm btn-danger" data-remove-cart="${idx}" aria-label="Hapus item">${svg('trash', 13)}</button>
                                        </div>
                                    </div>
                                    <div class="cart-item-controls">
                                        <div class="qty-stepper">
                                            <button type="button" class="qty-step-btn" data-step-idx="${idx}" data-step-delta="-1" aria-label="Kurangi">${svg('minus', 14)}</button>
                                            <input type="number" step="any" min="0.01" class="qty-step-input" data-cart-qty="${idx}" value="${item.qtyBeli}" aria-label="Qty">
                                            <button type="button" class="qty-step-btn" data-step-idx="${idx}" data-step-delta="1" aria-label="Tambah">${svg('plus', 14)}</button>
                                        </div>
                                        ${grupUnits.length <= 5 ? `
                                            <div class="unit-chips" role="group" aria-label="Satuan">
                                                ${grupUnits.map((u) => `
                                                    <button type="button" class="unit-chip ${u.id === satuanBeli?.id ? 'active' : ''}" data-pick-unit="${idx}" data-unit-id="${escapeHtml(u.id)}">${escapeHtml(u.kode || u.nama)}</button>
                                                `).join('')}
                                            </div>
                                        ` : `
                                            <select class="neu-select" data-cart-unit="${idx}" aria-label="Satuan" style="width:auto; min-height:34px; font-size:12px;">
                                                ${grupUnits.map((u) => `
                                                    <option value="${escapeHtml(u.id)}" ${u.id === satuanBeli?.id ? 'selected' : ''}>${escapeHtml(u.nama)} (${escapeHtml(u.kode)})</option>
                                                `).join('')}
                                            </select>
                                        `}
                                    </div>
                                    <div class="cart-conv-hint">
                                        ${escapeHtml(t('price_label'))}: ${formatRp(calc.hargaSatuanBeli)}/${escapeHtml(satuanBeli?.kode || '')} · ${escapeHtml(t('stock_used'))}: -${formatQty(calc.qtyStokTerpakai)} ${escapeHtml(satuanDasar?.kode || '')}
                                    </div>
                                </div>
                            `).join('')}
                        </div>

                        <div class="checkout-summary">
                            <div class="form-group" style="margin-bottom:4px;">
                                <span class="form-label">${escapeHtml(t('payment_method'))}</span>
                                <div class="seg-tabs" style="margin-bottom:0;">
                                    <button type="button" class="seg-tab ${state.metodeBayar === 'tunai' ? 'active' : ''}" data-set-metode="tunai">${escapeHtml(t('method_tunai'))}</button>
                                    <button type="button" class="seg-tab ${state.metodeBayar === 'qris' ? 'active' : ''}" data-set-metode="qris">${escapeHtml(t('method_qris'))}</button>
                                    <button type="button" class="seg-tab ${state.metodeBayar === 'transfer' ? 'active' : ''}" data-set-metode="transfer">${escapeHtml(t('method_transfer'))}</button>
                                </div>
                            </div>
                            <div class="form-group" style="margin-bottom:4px;">
                                <label class="form-label" for="kasir-diskon">${escapeHtml(t('discount_label'))}</label>
                                <input type="number" id="kasir-diskon" min="0" class="neu-input" value="${state.diskon || ''}" placeholder="0">
                            </div>

                            ${state.metodeBayar === 'tunai' ? `
                                <div class="form-group" style="margin-bottom:4px;">
                                    <label class="form-label" for="kasir-bayar">${escapeHtml(t('cash_received'))}</label>
                                    <input type="number" id="kasir-bayar" min="0" class="neu-input" value="${escapeHtml(state.jumlahBayar)}" placeholder="${totalAkhir}">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
                                        <button type="button" class="btn btn-sm" data-quick-pay="${totalAkhir}">${escapeHtml(t('exact_cash'))}</button>
                                        <button type="button" class="btn btn-sm" data-quick-pay="20000">20rb</button>
                                        <button type="button" class="btn btn-sm" data-quick-pay="50000">50rb</button>
                                        <button type="button" class="btn btn-sm" data-quick-pay="100000">100rb</button>
                                    </div>
                                </div>
                            ` : ''}

                            <div class="sum-row"><span>${escapeHtml(t('subtotal_label'))}</span><span id="kasir-subtotal-val">${formatRp(subtotalAll)}</span></div>
                            <div class="sum-row" id="kasir-diskon-row" style="display:${diskon > 0 ? 'flex' : 'none'};"><span>Diskon</span><span id="kasir-diskon-val">-${formatRp(diskon)}</span></div>
                            <div class="sum-row total"><span>${escapeHtml(t('total_pay'))}</span><span id="kasir-total-val">${formatRp(totalAkhir)}</span></div>
                            ${state.metodeBayar === 'tunai' ? `<div class="sum-row"><span>${escapeHtml(t('change_label'))}</span><strong id="kasir-kembalian-val" style="color:var(--success);">${formatRp(kembalian)}</strong></div>` : ''}

                            <button type="button" id="btn-checkout" class="btn btn-primary btn-block" data-action="checkout" style="margin-top:6px;">
                                ${svg('check', 16)}
                                <span>${escapeHtml(t('checkout_btn'))}</span>
                            </button>
                        </div>`
                    }
                </div>
            </div>

            ${showFloatingBar ? `
                <button type="button" class="floating-cart-bar" data-ktab="cart">
                    <span style="display:flex; align-items:center; gap:8px; font-weight:700; font-size:13px;">
                        ${svg('cart', 16)}
                        <span>${state.cart.length} item · ${formatRp(totalAkhir)}</span>
                    </span>
                    <span style="font-weight:700; font-size:12px;">${escapeHtml(t('kasir_pay_now'))}</span>
                </button>
            ` : ''}
        `;

        renderKasirCatalogRegion();
    }

    function updateKasirTotalsDisplay() {
        let subtotalAll = 0;
        for (const item of state.cart) {
            const produk = state.products.find((p) => p.id === item.produkId);
            const satuanDasar = state.units.find((u) => u.id === produk?.satuan_dasar_id);
            const satuanBeli = state.units.find((u) => u.id === item.satuanBeliId) || satuanDasar;
            if (!produk) continue;
            subtotalAll += hitungKonversi(produk, satuanDasar, satuanBeli, item.qtyBeli).subtotal;
        }
        const diskon = Math.max(0, Number(state.diskon) || 0);
        const totalAkhir = Math.max(0, Math.round(subtotalAll - diskon));
        const bayarNum = state.metodeBayar === 'tunai'
            ? (state.jumlahBayar === '' ? 0 : Number(state.jumlahBayar))
            : totalAkhir;
        const kembalian = state.metodeBayar === 'tunai' ? Math.max(0, bayarNum - totalAkhir) : 0;

        const subEl = document.getElementById('kasir-subtotal-val');
        const diskRow = document.getElementById('kasir-diskon-row');
        const diskEl = document.getElementById('kasir-diskon-val');
        const totEl = document.getElementById('kasir-total-val');
        const kmbEl = document.getElementById('kasir-kembalian-val');
        if (subEl) subEl.textContent = formatRp(subtotalAll);
        if (diskRow) diskRow.style.display = diskon > 0 ? 'flex' : 'none';
        if (diskEl) diskEl.textContent = `-${formatRp(diskon)}`;
        if (totEl) totEl.textContent = formatRp(totalAkhir);
        if (kmbEl) kmbEl.textContent = formatRp(kembalian);
    }

    async function handleCheckout(btn) {
        if (!isFeatureEnabled('transaction_create')) {
            openFeatureDisabledModal();
            return;
        }
        if (state.cart.length === 0) {
            showToast(t('err_cart_empty'), 'error');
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
                showToast(t('err_qty_zero', { name: produk.nama }), 'error');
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
            showToast(t('err_cash_less'), 'error');
            return;
        }

        const kembalian = state.metodeBayar === 'tunai' ? Math.max(0, jumlahBayar - totalAkhir) : 0;
        const txId = generateUlid();
        const clientUuid = generateUuid();
        const tanggal = nowDateTimeSQL();
        const dateTag = todayISO().replace(/-/g, '');
        const seq = String(state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(todayISO())).length + 1).padStart(4, '0');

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
            const res = await apiRequest('create_transaction', 'POST', txRecord);
            if (handleFeatureDisabledResponse(res)) {
                return;
            }
            if (!res.ok && !res.offline) {
                showToast(res.message || t('err_generic'), 'error');
                return;
            }

            const db = getDb();
            await db.transaction('rw', db.transactions, db.products, async () => {
                await db.transactions.put(res.data || txRecord);
                for (const d of preparedItems) {
                    const p = await db.products.get(d.produk_id);
                    if (p) {
                        p.stok = Math.max(0, Math.round((Number(p.stok || 0) - d.qty_stok_terpakai) * 10000) / 10000);
                        await db.products.put(p);
                    }
                }
            });

            if (res.offline) {
                await Sync.enqueue('transaction', 'create_transaction', txRecord);
                showToast(t('tx_saved_offline'), 'info');
            } else {
                if (res.data) {
                    txRecord.nomor_nota = res.data.nomor_nota;
                }
                showToast(t('tx_saved_ok'), 'success');
            }

            state.cart = [];
            state.diskon = 0;
            state.jumlahBayar = '';
            state.kasirMobileTab = 'catalog';
            await loadLocalData();
            renderApp();
            openReceiptModal(txRecord);
        });
    }

    // =========================================================================
    // View 3: Produk, Kategori & Master Satuan
    // =========================================================================
    function formatUnitEquiv(u) {
        const baseMap = { berat: 'gr', jumlah: 'pcs', volume: 'ml' };
        const baseUnit = baseMap[u.grup] || '';
        const factor = Number(u.faktor_dasar || 1);
        if (!baseUnit || factor === 1) return `${t('unit_group')}: ${u.grup} (${t('unit_factor')}: 1)`;
        return `1 ${u.kode || u.nama} = ${factor.toLocaleString('id-ID')} ${baseUnit}`;
    }

    function renderProdukRowHtml(p) {
        const stok = Number(p.stok || 0);
        const stokMin = Number(p.stok_minimum || 0);
        const stokBadge = stok <= 0
            ? `<span class="badge badge-danger">${escapeHtml(t('stock_empty'))}</span>`
            : (stok <= stokMin
                ? `<span class="badge badge-warn">${escapeHtml(t('stock_label'))}: ${formatQty(stok)} ${escapeHtml(p.satuan_kode || '')}</span>`
                : `<span class="badge">${escapeHtml(t('stock_label'))}: ${formatQty(stok)} ${escapeHtml(p.satuan_kode || '')}</span>`);
        return `
            <div class="list-row prod-row">
                <div class="prod-row-head">
                    <span class="prod-row-title">${escapeHtml(p.nama)}</span>
                    ${stokBadge}
                </div>
                <div class="prod-row-foot">
                    <div class="item-info">
                        <div class="item-price">${formatRp(p.harga_jual)} / ${escapeHtml(p.satuan_kode || p.satuan_nama || '')}</div>
                        <div class="item-meta">${escapeHtml(p.kategori_nama || t('no_category'))}${p.kode ? ` · ${escapeHtml(p.kode)}` : ''}</div>
                    </div>
                    <div class="item-right">
                        <button type="button" class="btn btn-sm ${stok <= stokMin ? 'btn-primary' : ''}" data-add-stock="${escapeHtml(p.id)}" aria-label="${escapeHtml(t('modal_add_stock'))}">${svg('plus', 13)}<span>${escapeHtml(t('btn_add_stock'))}</span></button>
                        <button type="button" class="btn btn-sm" data-edit-produk="${escapeHtml(p.id)}" aria-label="Edit">${svg('edit', 14)}</button>
                        <button type="button" class="btn btn-sm btn-danger" data-del-entity="product" data-del-id="${escapeHtml(p.id)}" data-del-name="${escapeHtml(p.nama)}" aria-label="Delete">${svg('trash', 14)}</button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderProdukListRegion() {
        const region = document.getElementById('produk-list-region');
        if (!region) return;
        const q = state.produkSearch.trim().toLowerCase();

        if (state.produkTab === 'produk') {
            const filtered = state.products.filter((p) => {
                if (state.produkCatFilter !== 'all' && p.kategori_id !== state.produkCatFilter) return false;
                if (q && !String(p.nama).toLowerCase().includes(q) && !String(p.kode || '').toLowerCase().includes(q)) return false;
                return true;
            });

            if (filtered.length === 0) {
                region.innerHTML = `<div class="neu-card empty-state">${escapeHtml(t('empty_produk'))}</div>`;
                return;
            }

            const restockList = filtered
                .filter((p) => Number(p.stok || 0) <= Number(p.stok_minimum || 0))
                .sort((a, b) => Number(a.stok || 0) - Number(b.stok || 0));
            const safeList = filtered.filter((p) => Number(p.stok || 0) > Number(p.stok_minimum || 0));

            region.innerHTML = `
                ${restockList.length > 0 ? `
                    <div style="margin-bottom:12px;">
                        <div class="section-header" style="margin-bottom:6px;">
                            <span class="form-label" style="color:var(--warning); margin:0;">${escapeHtml(t('prod_sec_restock'))}</span>
                            <span class="badge badge-warn">${restockList.length}</span>
                        </div>
                        <div class="neu-card list-card">
                            ${restockList.map(renderProdukRowHtml).join('')}
                        </div>
                    </div>
                ` : ''}
                ${safeList.length > 0 ? `
                    <div>
                        ${restockList.length > 0 ? `
                            <div class="section-header" style="margin-bottom:6px;">
                                <span class="form-label" style="margin:0;">${escapeHtml(t('prod_sec_safe'))}</span>
                                <span class="badge">${safeList.length}</span>
                            </div>
                        ` : ''}
                        <div class="neu-card list-card">
                            ${safeList.map(renderProdukRowHtml).join('')}
                        </div>
                    </div>
                ` : ''}
            `;
        } else if (state.produkTab === 'kategori') {
            const filtered = state.categories.filter((c) => {
                if (!q) return true;
                return String(c.nama).toLowerCase().includes(q) || String(c.keterangan || '').toLowerCase().includes(q);
            });
            region.innerHTML = filtered.length === 0
                ? `<div class="neu-card empty-state">${escapeHtml(t('empty_kategori'))}</div>`
                : `<div class="neu-card list-card">
                    ${filtered.map((c) => {
                        const prodCount = state.products.filter((p) => p.kategori_id === c.id).length;
                        return `
                            <div class="list-row item-card">
                                <div class="item-info">
                                    <div style="display:flex; align-items:center; gap:6px;">
                                        <span class="item-title">${escapeHtml(c.nama)}</span>
                                        <span class="badge">${prodCount} ${escapeHtml(t('unit_produk'))}</span>
                                    </div>
                                    <div class="item-meta">${escapeHtml(c.keterangan || '-')}</div>
                                </div>
                                <div class="item-right">
                                    <button type="button" class="btn btn-sm" data-edit-kategori="${escapeHtml(c.id)}" aria-label="Edit">${svg('edit', 14)}</button>
                                    <button type="button" class="btn btn-sm btn-danger" data-del-entity="category" data-del-id="${escapeHtml(c.id)}" data-del-name="${escapeHtml(c.nama)}" aria-label="Delete">${svg('trash', 14)}</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>`;
        } else if (state.produkTab === 'satuan') {
            const filtered = state.units.filter((u) => {
                if (state.satuanGrupFilter !== 'all' && u.grup !== state.satuanGrupFilter) return false;
                if (q && !String(u.nama).toLowerCase().includes(q) && !String(u.kode).toLowerCase().includes(q)) return false;
                return true;
            });
            region.innerHTML = filtered.length === 0
                ? `<div class="neu-card empty-state">${escapeHtml(t('empty_satuan'))}</div>`
                : `<div class="neu-card list-card">
                    ${filtered.map((u) => {
                        const prodCount = state.products.filter((p) => p.satuan_dasar_id === u.id).length;
                        return `
                            <div class="list-row item-card">
                                <div class="item-info">
                                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                                        <span class="item-title">${escapeHtml(u.nama)} (${escapeHtml(u.kode)})</span>
                                        <span class="badge">${escapeHtml(u.grup)}</span>
                                        ${prodCount > 0 ? `<span class="badge badge-success">${prodCount} ${escapeHtml(t('unit_produk'))}</span>` : ''}
                                    </div>
                                    <div class="item-meta">${escapeHtml(formatUnitEquiv(u))}</div>
                                </div>
                                <div class="item-right">
                                    <button type="button" class="btn btn-sm" data-edit-satuan="${escapeHtml(u.id)}" aria-label="Edit">${svg('edit', 14)}</button>
                                    <button type="button" class="btn btn-sm btn-danger" data-del-entity="unit" data-del-id="${escapeHtml(u.id)}" data-del-name="${escapeHtml(u.nama)}" aria-label="Delete">${svg('trash', 14)}</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>`;
        }
    }

    function renderProdukView(container) {
        const searchPlaceholder = state.produkTab === 'produk'
            ? t('search_product')
            : (state.produkTab === 'kategori' ? t('search_category') : t('search_unit'));

        container.innerHTML = `
            <div class="seg-tabs" role="tablist">
                <button type="button" class="seg-tab ${state.produkTab === 'produk' ? 'active' : ''}" data-ptab="produk">${escapeHtml(t('tab_produk'))}</button>
                <button type="button" class="seg-tab ${state.produkTab === 'kategori' ? 'active' : ''}" data-ptab="kategori">${escapeHtml(t('tab_kategori'))}</button>
                <button type="button" class="seg-tab ${state.produkTab === 'satuan' ? 'active' : ''}" data-ptab="satuan">${escapeHtml(t('tab_satuan'))}</button>
            </div>

            <div class="section-header">
                <h2 class="section-title">
                    ${escapeHtml(state.produkTab === 'produk' ? t('title_produk') : (state.produkTab === 'kategori' ? t('title_kategori') : t('title_satuan')))}
                </h2>
                <button type="button" class="btn btn-primary btn-sm" data-open-form="${state.produkTab}">
                    ${svg('plus', 15)}
                    <span>${escapeHtml(t('btn_add'))}</span>
                </button>
            </div>

            <div class="search-box">
                ${svg('search', 15)}
                <input type="search" id="produk-search-input" class="neu-input" placeholder="${escapeHtml(searchPlaceholder)}" value="${escapeHtml(state.produkSearch)}">
            </div>

            ${state.produkTab === 'produk' ? `
                <div class="pill-scroll" role="tablist" aria-label="${escapeHtml(t('all_categories'))}">
                    <button type="button" class="filter-pill ${state.produkCatFilter === 'all' ? 'active' : ''}" data-pcat-filter="all">${escapeHtml(t('all_categories'))}</button>
                    ${state.categories.map((c) => `
                        <button type="button" class="filter-pill ${state.produkCatFilter === c.id ? 'active' : ''}" data-pcat-filter="${escapeHtml(c.id)}">${escapeHtml(c.nama)}</button>
                    `).join('')}
                </div>
            ` : ''}

            ${state.produkTab === 'satuan' ? `
                <div class="pill-scroll" role="tablist" aria-label="${escapeHtml(t('all_groups'))}">
                    <button type="button" class="filter-pill ${state.satuanGrupFilter === 'all' ? 'active' : ''}" data-sgrp-filter="all">${escapeHtml(t('all_groups'))}</button>
                    <button type="button" class="filter-pill ${state.satuanGrupFilter === 'berat' ? 'active' : ''}" data-sgrp-filter="berat">${escapeHtml(t('group_berat'))}</button>
                    <button type="button" class="filter-pill ${state.satuanGrupFilter === 'jumlah' ? 'active' : ''}" data-sgrp-filter="jumlah">${escapeHtml(t('group_jumlah'))}</button>
                    <button type="button" class="filter-pill ${state.satuanGrupFilter === 'volume' ? 'active' : ''}" data-sgrp-filter="volume">${escapeHtml(t('group_volume'))}</button>
                </div>
            ` : ''}

            <div id="produk-list-region"></div>
        `;
        renderProdukListRegion();
    }

    // =========================================================================
    // View 4: Riwayat Transaksi & Perbandingan Mingguan / Bulanan
    // =========================================================================
    function getStartOfWeek(d) {
        const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const day = copy.getDay();
        const diff = day === 0 ? -6 : 1 - day; // Senin sebagai awal minggu
        copy.setDate(copy.getDate() + diff);
        return copy;
    }

    function toISODate(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function computePeriodComparison(mode) {
        const now = new Date();
        if (mode === 'monthly') {
            const curPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

            const curList = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(curPrefix));
            const prevList = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(prevPrefix));

            const curSum = curList.reduce((s, tx) => s + Number(tx.total_akhir || 0), 0);
            const prevSum = prevList.reduce((s, tx) => s + Number(tx.total_akhir || 0), 0);

            // 4 minggu dalam bulan (M1..M4)
            const labels = ['M1 (1-7)', 'M2 (8-14)', 'M3 (15-21)', 'M4 (22+)'];
            const curBuckets = [0, 0, 0, 0];
            const prevBuckets = [0, 0, 0, 0];
            curList.forEach((tx) => {
                const dayNum = Number(String(tx.tanggal || '').slice(8, 10)) || 1;
                const idx = Math.min(3, Math.floor((dayNum - 1) / 7));
                curBuckets[idx] += Number(tx.total_akhir || 0);
            });
            prevList.forEach((tx) => {
                const dayNum = Number(String(tx.tanggal || '').slice(8, 10)) || 1;
                const idx = Math.min(3, Math.floor((dayNum - 1) / 7));
                prevBuckets[idx] += Number(tx.total_akhir || 0);
            });

            return {
                title: t('cmp_monthly_title'),
                curLabel: t('cmp_this_month'),
                prevLabel: t('cmp_last_month'),
                curSum,
                prevSum,
                curCount: curList.length,
                prevCount: prevList.length,
                labels,
                curBuckets,
                prevBuckets
            };
        }

        // Mingguan (Senin-Minggu)
        const startThisWeek = getStartOfWeek(now);
        const startLastWeek = new Date(startThisWeek);
        startLastWeek.setDate(startLastWeek.getDate() - 7);

        const dayNames = getLang() === 'en'
            ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            : ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

        const curBuckets = [0, 0, 0, 0, 0, 0, 0];
        const prevBuckets = [0, 0, 0, 0, 0, 0, 0];
        let curCount = 0;
        let prevCount = 0;

        for (let i = 0; i < 7; i++) {
            const dCur = new Date(startThisWeek);
            dCur.setDate(dCur.getDate() + i);
            const isoCur = toISODate(dCur);
            const txsCur = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(isoCur));
            curCount += txsCur.length;
            curBuckets[i] = txsCur.reduce((s, tx) => s + Number(tx.total_akhir || 0), 0);

            const dPrev = new Date(startLastWeek);
            dPrev.setDate(dPrev.getDate() + i);
            const isoPrev = toISODate(dPrev);
            const txsPrev = state.transactions.filter((tx) => String(tx.tanggal || '').startsWith(isoPrev));
            prevCount += txsPrev.length;
            prevBuckets[i] = txsPrev.reduce((s, tx) => s + Number(tx.total_akhir || 0), 0);
        }

        return {
            title: t('cmp_weekly_title'),
            curLabel: t('cmp_this_week'),
            prevLabel: t('cmp_last_week'),
            curSum: curBuckets.reduce((a, b) => a + b, 0),
            prevSum: prevBuckets.reduce((a, b) => a + b, 0),
            curCount,
            prevCount,
            labels: dayNames,
            curBuckets,
            prevBuckets
        };
    }

    function renderRiwayatListRegion() {
        const region = document.getElementById('riwayat-list-region');
        if (!region) return;
        const q = state.riwayatSearch.trim().toLowerCase();

        const now = new Date();
        const startWeekISO = toISODate(getStartOfWeek(now));
        const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

        const filtered = state.transactions.filter((tx) => {
            const tgl = String(tx.tanggal || '');
            if (state.riwayatPeriod === 'weekly' && tgl.slice(0, 10) < startWeekISO) return false;
            if (state.riwayatPeriod === 'monthly' && !tgl.startsWith(monthPrefix)) return false;
            if (state.riwayatMethod !== 'all' && tx.metode_bayar !== state.riwayatMethod) return false;
            if (q) {
                const matchNota = String(tx.nomor_nota || '').toLowerCase().includes(q);
                const matchItem = (tx.items || []).some((it) => String(it.nama_produk || '').toLowerCase().includes(q));
                if (!matchNota && !matchItem) return false;
            }
            return true;
        });

        const countBadge = document.getElementById('riwayat-count-badge');
        if (countBadge) countBadge.textContent = `${filtered.length} ${t('unit_nota')}`;

        region.innerHTML = filtered.length === 0
            ? `<div class="neu-card empty-state">${escapeHtml(t('empty_history'))}</div>`
            : `<div class="neu-card list-card">
                ${filtered.map((tx) => {
                    const firstItem = (tx.items && tx.items[0]) ? `${tx.items[0].nama_produk} (${formatQty(tx.items[0].qty_beli)} ${tx.items[0].nama_satuan_beli})` : '';
                    const extraCount = (tx.items || []).length > 1 ? ` +${tx.items.length - 1}` : '';
                    const metodeLabel = {
                        tunai: t('method_tunai'),
                        qris: t('method_qris'),
                        transfer: t('method_transfer')
                    }[tx.metode_bayar] || tx.metode_bayar;
                    return `
                        <div class="list-row item-card" style="cursor:pointer;" data-view-tx="${escapeHtml(tx.id)}">
                            <div class="item-info">
                                <div style="display:flex; align-items:center; gap:6px;">
                                    <span class="item-title">${escapeHtml(tx.nomor_nota)}</span>
                                    <span class="badge">${escapeHtml(metodeLabel)}</span>
                                </div>
                                <div class="item-meta">${escapeHtml(tx.tanggal)}${firstItem ? ` · ${escapeHtml(firstItem)}${extraCount}` : ''}</div>
                            </div>
                            <div class="item-right">
                                <strong class="tx-amount" style="color:var(--accent);">${formatRp(tx.total_akhir)}</strong>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>`;
    }

    function renderRiwayatComparisonChart(cmp) {
        const canvas = document.getElementById('riwayat-cmp-chart');
        if (!canvas || typeof global.Chart === 'undefined') return;
        if (state.riwayatChartInstance) {
            state.riwayatChartInstance.destroy();
            state.riwayatChartInstance = null;
        }

        const isDark = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark';
        const textColor = isDark ? '#CBD5E1' : '#475569';
        const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(148,163,184,0.22)';

        state.riwayatChartInstance = new global.Chart(canvas.getContext('2d'), {
            type: 'bar',
            data: {
                labels: cmp.labels,
                datasets: [
                    {
                        label: cmp.curLabel,
                        data: cmp.curBuckets,
                        backgroundColor: isDark ? 'rgba(56, 189, 248, 0.85)' : 'rgba(14, 165, 233, 0.85)',
                        borderRadius: 5,
                        maxBarThickness: 18
                    },
                    {
                        label: cmp.prevLabel,
                        data: cmp.prevBuckets,
                        backgroundColor: isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(148, 163, 184, 0.45)',
                        borderRadius: 5,
                        maxBarThickness: 18
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        labels: { color: textColor, boxWidth: 10, font: { size: 11 } }
                    },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => `${ctx.dataset.label}: ${formatRp(ctx.raw)}`
                        }
                    }
                },
                scales: {
                    x: { ticks: { color: textColor, font: { size: 10 } }, grid: { display: false } },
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

    function renderRiwayatView(container) {
        const cmpMode = state.riwayatPeriod === 'monthly' ? 'monthly' : 'weekly';
        const cmp = computePeriodComparison(cmpMode);
        let deltaPct = 0;
        if (cmp.prevSum > 0) {
            deltaPct = Math.round(((cmp.curSum - cmp.prevSum) / cmp.prevSum) * 100);
        } else if (cmp.curSum > 0) {
            deltaPct = 100;
        }
        const deltaBadgeClass = deltaPct > 0 ? 'badge-success' : (deltaPct < 0 ? 'badge-danger' : '');
        const deltaSign = deltaPct > 0 ? '+' : '';

        container.innerHTML = `
            <div class="seg-tabs" role="tablist">
                <button type="button" class="seg-tab ${state.riwayatPeriod === 'weekly' ? 'active' : ''}" data-rperiod="weekly">${escapeHtml(t('hist_tab_weekly'))}</button>
                <button type="button" class="seg-tab ${state.riwayatPeriod === 'monthly' ? 'active' : ''}" data-rperiod="monthly">${escapeHtml(t('hist_tab_monthly'))}</button>
                <button type="button" class="seg-tab ${state.riwayatPeriod === 'all' ? 'active' : ''}" data-rperiod="all">${escapeHtml(t('hist_tab_all'))}</button>
            </div>

            ${state.riwayatPeriod !== 'all' ? `
                <div class="neu-card" style="margin-bottom:12px;">
                    <div class="section-header" style="margin-bottom:8px;">
                        <h2 class="section-title">${escapeHtml(cmp.title)}</h2>
                        <span class="badge ${deltaBadgeClass}">${deltaSign}${deltaPct}%</span>
                    </div>
                    <div class="cmp-grid">
                        <div class="cmp-box">
                            <span class="kpi-label">${escapeHtml(cmp.curLabel)}</span>
                            <span class="cmp-val" style="color:var(--accent);">${formatRp(cmp.curSum)}</span>
                            <span class="item-meta">${cmp.curCount} ${escapeHtml(t('unit_nota'))}</span>
                        </div>
                        <div class="cmp-box">
                            <span class="kpi-label">${escapeHtml(cmp.prevLabel)}</span>
                            <span class="cmp-val">${formatRp(cmp.prevSum)}</span>
                            <span class="item-meta">${cmp.prevCount} ${escapeHtml(t('unit_nota'))}</span>
                        </div>
                    </div>
                    <div class="chart-wrap" style="height:175px;">
                        <canvas id="riwayat-cmp-chart"></canvas>
                    </div>
                </div>
            ` : ''}

            <div class="section-header">
                <h2 class="section-title">${escapeHtml(t('history_title'))}</h2>
                <span id="riwayat-count-badge" class="badge">0 ${escapeHtml(t('unit_nota'))}</span>
            </div>
            <div class="search-box">
                ${svg('search', 15)}
                <input type="search" id="riwayat-search-input" class="neu-input" placeholder="${escapeHtml(t('search_history'))}" value="${escapeHtml(state.riwayatSearch)}">
            </div>
            <div class="pill-scroll" role="tablist" aria-label="${escapeHtml(t('payment_method'))}">
                <button type="button" class="filter-pill ${state.riwayatMethod === 'all' ? 'active' : ''}" data-rmethod="all">${escapeHtml(t('all_methods'))}</button>
                <button type="button" class="filter-pill ${state.riwayatMethod === 'tunai' ? 'active' : ''}" data-rmethod="tunai">${escapeHtml(t('method_tunai'))}</button>
                <button type="button" class="filter-pill ${state.riwayatMethod === 'qris' ? 'active' : ''}" data-rmethod="qris">${escapeHtml(t('method_qris'))}</button>
                <button type="button" class="filter-pill ${state.riwayatMethod === 'transfer' ? 'active' : ''}" data-rmethod="transfer">${escapeHtml(t('method_transfer'))}</button>
            </div>
            <div id="riwayat-list-region"></div>
        `;

        renderRiwayatListRegion();
        if (state.riwayatPeriod !== 'all') {
            renderRiwayatComparisonChart(cmp);
        }
    }

    // =========================================================================
    // Modals: CRUD, Struk, Pengaturan, Tentang Aplikasi
    // =========================================================================
    function closeModal() {
        resetAboutLogoCounter();
        const mr = document.getElementById('modal-root');
        if (!mr) return;
        const overlay = mr.querySelector('.modal-overlay');
        if (overlay) {
            overlay.classList.remove('is-open');
            setTimeout(() => { mr.innerHTML = ''; }, 200);
        } else {
            mr.innerHTML = '';
        }
    }

    function openModal(html) {
        const mr = document.getElementById('modal-root');
        if (!mr) return;
        const existingOverlay = mr.querySelector('.modal-overlay');
        if (existingOverlay) {
            const card = existingOverlay.querySelector('.modal-card');
            if (card) {
                card.innerHTML = html;
                return;
            }
        }
        mr.innerHTML = `<div class="modal-overlay" data-modal-backdrop="1"><div class="modal-card">${html}</div></div>`;
        requestAnimationFrame(() => {
            const ov = mr.querySelector('.modal-overlay');
            if (ov) ov.classList.add('is-open');
        });
    }

    function openKategoriModal(existing = null) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(existing ? t('modal_cat_edit') : t('modal_cat_add'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-kategori" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(existing?.id || '')}">
                <div class="form-group">
                    <label class="form-label" for="kat-nama">${escapeHtml(t('cat_name_label'))}</label>
                    <input type="text" id="kat-nama" name="nama" class="neu-input" value="${escapeHtml(existing?.nama || '')}" placeholder="Sembako">
                </div>
                <div class="form-group">
                    <label class="form-label" for="kat-ket">${escapeHtml(t('cat_desc_label'))}</label>
                    <input type="text" id="kat-ket" name="keterangan" class="neu-input" value="${escapeHtml(existing?.keterangan || '')}">
                </div>
                <button type="submit" class="btn btn-primary btn-block">${escapeHtml(t('cat_save_btn'))}</button>
            </form>
        `);
        document.getElementById('kat-nama')?.focus();
    }

    function updateSatuanPreview() {
        const previewEl = document.getElementById('sat-live-preview');
        if (!previewEl) return;
        const kode = (document.getElementById('sat-kode')?.value || '').trim() || 'satuan';
        const grup = document.getElementById('sat-grup')?.value || 'berat';
        const faktor = Number(document.getElementById('sat-faktor')?.value || 0);
        const baseMap = { berat: 'gr', jumlah: 'pcs', volume: 'ml' };
        const baseUnit = baseMap[grup] || 'unit';
        previewEl.textContent = faktor > 0
            ? `${t('unit_preview_prefix')}: 1 ${kode} = ${faktor.toLocaleString('id-ID')} ${baseUnit}`
            : t('unit_factor_hint');
    }

    function openSatuanModal(existing = null) {
        const grupVal = existing?.grup || 'berat';
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(existing ? t('modal_unit_edit') : t('modal_unit_add'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-satuan" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(existing?.id || '')}">
                <input type="hidden" id="sat-grup" name="grup" value="${escapeHtml(grupVal)}">
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="sat-nama">${escapeHtml(t('unit_name_label'))}</label>
                        <input type="text" id="sat-nama" name="nama" class="neu-input" value="${escapeHtml(existing?.nama || '')}" placeholder="Ons">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="sat-kode">${escapeHtml(t('unit_code_label'))}</label>
                        <input type="text" id="sat-kode" name="kode" class="neu-input" value="${escapeHtml(existing?.kode || '')}" placeholder="ons">
                    </div>
                </div>
                <div class="form-group">
                    <span class="form-label">${escapeHtml(t('unit_group_label'))}</span>
                    <div class="seg-tabs" style="margin-bottom:0;">
                        <button type="button" class="seg-tab ${grupVal === 'berat' ? 'active' : ''}" data-pick-grup="berat">${escapeHtml(t('group_berat'))}</button>
                        <button type="button" class="seg-tab ${grupVal === 'jumlah' ? 'active' : ''}" data-pick-grup="jumlah">${escapeHtml(t('group_jumlah'))}</button>
                        <button type="button" class="seg-tab ${grupVal === 'volume' ? 'active' : ''}" data-pick-grup="volume">${escapeHtml(t('group_volume'))}</button>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label" for="sat-faktor">${escapeHtml(t('unit_factor_label'))}</label>
                    <input type="number" step="any" inputmode="decimal" id="sat-faktor" name="faktor_dasar" class="neu-input" value="${escapeHtml(existing?.faktor_dasar ?? '')}" placeholder="100">
                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:5px;">
                        <button type="button" class="btn btn-sm" data-quick-factor="1">1</button>
                        <button type="button" class="btn btn-sm" data-quick-factor="12">12</button>
                        <button type="button" class="btn btn-sm" data-quick-factor="100">100</button>
                        <button type="button" class="btn btn-sm" data-quick-factor="1000">1000</button>
                    </div>
                </div>
                <div id="sat-live-preview" class="neu-card-in item-meta" style="margin-bottom:10px; padding:8px 10px;"></div>
                <button type="submit" class="btn btn-primary btn-block">${escapeHtml(t('unit_save_btn'))}</button>
            </form>
        `);
        updateSatuanPreview();
        document.getElementById('sat-nama')?.focus();
    }

    function openProdukModal(existing = null) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(existing ? t('modal_prod_edit') : t('modal_prod_add'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-produk" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(existing?.id || '')}">
                <div class="form-group">
                    <label class="form-label" for="prd-nama">${escapeHtml(t('prod_name_label'))}</label>
                    <input type="text" id="prd-nama" name="nama" class="neu-input" value="${escapeHtml(existing?.nama || '')}" placeholder="Gula Pasir">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="prd-kat">${escapeHtml(t('prod_cat_label'))}</label>
                        <select id="prd-kat" name="kategori_id" class="neu-select">
                            <option value="">${escapeHtml(t('prod_cat_pick'))}</option>
                            ${state.categories.map((c) => `<option value="${escapeHtml(c.id)}" ${existing?.kategori_id === c.id ? 'selected' : ''}>${escapeHtml(c.nama)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="prd-sat">${escapeHtml(t('prod_unit_label'))}</label>
                        <select id="prd-sat" name="satuan_dasar_id" class="neu-select">
                            <option value="">${escapeHtml(t('prod_unit_pick'))}</option>
                            ${state.units.map((u) => `<option value="${escapeHtml(u.id)}" ${existing?.satuan_dasar_id === u.id ? 'selected' : ''}>${escapeHtml(u.nama)} (${escapeHtml(u.kode)})</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="prd-harga">${escapeHtml(t('prod_price_label'))}</label>
                        <input type="number" step="any" id="prd-harga" name="harga_jual" class="neu-input" value="${escapeHtml(existing?.harga_jual ?? '')}" placeholder="18000">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="prd-modal">${escapeHtml(t('prod_cost_label'))}</label>
                        <input type="number" step="any" id="prd-modal" name="harga_modal" class="neu-input" value="${escapeHtml(existing?.harga_modal ?? '0')}">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label class="form-label" for="prd-stok">${escapeHtml(t('prod_stock_label'))}</label>
                        <input type="number" step="any" id="prd-stok" name="stok" class="neu-input" value="${escapeHtml(existing?.stok ?? '0')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="prd-min">${escapeHtml(t('prod_min_label'))}</label>
                        <input type="number" step="any" id="prd-min" name="stok_minimum" class="neu-input" value="${escapeHtml(existing?.stok_minimum ?? '1')}">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label" for="prd-kode">${escapeHtml(t('prod_sku_label'))}</label>
                    <input type="text" id="prd-kode" name="kode" class="neu-input" value="${escapeHtml(existing?.kode || '')}" placeholder="SKU-001">
                </div>
                <button type="submit" class="btn btn-primary btn-block">${escapeHtml(t('prod_save_btn'))}</button>
            </form>
        `);
        document.getElementById('prd-nama')?.focus();
    }

    function updateAddStockPreview(stokLama, satuanKode) {
        const prevEl = document.getElementById('add-stock-preview');
        if (!prevEl) return;
        const tambah = Math.max(0, Number(document.getElementById('add-stock-qty')?.value || 0));
        const total = Math.round((stokLama + tambah) * 10000) / 10000;
        prevEl.textContent = `${t('stock_after_preview')}: ${formatQty(stokLama)} + ${formatQty(tambah)} = ${formatQty(total)} ${satuanKode}`;
    }

    function openAddStockModal(produk) {
        if (!produk) return;
        const stokLama = Number(produk.stok || 0);
        const satuanKode = produk.satuan_kode || produk.satuan_nama || '';
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('modal_add_stock'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-add-stock" data-stok-lama="${stokLama}" data-satuan-kode="${escapeHtml(satuanKode)}" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(produk.id)}">
                <div class="neu-card-in" style="margin-bottom:10px; padding:9px 10px;">
                    <div class="item-title">${escapeHtml(produk.nama)}</div>
                    <div class="item-meta">${escapeHtml(t('stock_current'))}: <strong>${formatQty(stokLama)} ${escapeHtml(satuanKode)}</strong></div>
                </div>
                <div class="form-group">
                    <label class="form-label" for="add-stock-qty">${escapeHtml(t('stock_add_label'))} (${escapeHtml(satuanKode)})</label>
                    <input type="number" step="any" inputmode="decimal" id="add-stock-qty" name="qty_tambah" class="neu-input" placeholder="5">
                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
                        <button type="button" class="btn btn-sm" data-quick-stock="1">+1</button>
                        <button type="button" class="btn btn-sm" data-quick-stock="5">+5</button>
                        <button type="button" class="btn btn-sm" data-quick-stock="10">+10</button>
                        <button type="button" class="btn btn-sm" data-quick-stock="25">+25</button>
                    </div>
                </div>
                <div id="add-stock-preview" class="neu-card-in item-meta" style="margin-bottom:12px; padding:8px 10px; font-weight:600; color:var(--accent);"></div>
                <button type="submit" class="btn btn-primary btn-block">${escapeHtml(t('stock_add_btn'))}</button>
            </form>
        `);
        updateAddStockPreview(stokLama, satuanKode);
        document.getElementById('add-stock-qty')?.focus();
    }

    function openDeleteConfirmModal(entity, id, name) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('confirm_del_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <p style="margin:0 0 14px; color:var(--text-secondary);">
                ${escapeHtml(t('confirm_del_msg'))} <strong>${escapeHtml(name)}</strong>?
            </p>
            <div style="display:flex; gap:8px; justify-content:flex-end;">
                <button type="button" class="btn" data-close-modal="1">${escapeHtml(t('btn_cancel'))}</button>
                <button type="button" class="btn btn-danger" data-confirm-delete="${escapeHtml(entity)}" data-confirm-id="${escapeHtml(id)}">${escapeHtml(t('btn_yes_del'))}</button>
            </div>
        `);
    }

    function openReceiptModal(tx) {
        if (!tx) return;
        global.__LAST_RECEIPT_TX__ = tx;
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('receipt_title'))} ${escapeHtml(tx.nomor_nota)}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <div class="item-meta" style="margin-bottom:8px;">
                ${escapeHtml(tx.tanggal)} · ${escapeHtml(t('receipt_method'))}: ${escapeHtml(tx.metode_bayar)}
            </div>
            <div class="list-stack" style="margin-bottom:10px;">
                ${(tx.items || []).map((it) => `
                    <div class="neu-card-in" style="padding:8px;">
                        <div style="display:flex; justify-content:space-between;">
                            <strong>${escapeHtml(it.nama_produk)}</strong>
                            <strong>${formatRp(it.subtotal)}</strong>
                        </div>
                        <div class="item-meta">
                            ${formatQty(it.qty_beli)} ${escapeHtml(it.nama_satuan_beli)} x ${formatRp(it.harga_satuan_beli)} (${escapeHtml(t('stock_label'))} -${formatQty(it.qty_stok_terpakai)})
                        </div>
                    </div>
                `).join('')}
            </div>
            <div class="checkout-summary" style="margin-bottom:12px;">
                <div class="sum-row"><span>${escapeHtml(t('subtotal_label'))}</span><span>${formatRp(tx.subtotal)}</span></div>
                ${Number(tx.diskon) > 0 ? `<div class="sum-row"><span>Diskon</span><span>-${formatRp(tx.diskon)}</span></div>` : ''}
                <div class="sum-row total"><span>Total</span><span>${formatRp(tx.total_akhir)}</span></div>
                <div class="sum-row"><span>${escapeHtml(t('receipt_pay'))}</span><span>${formatRp(tx.jumlah_bayar)}</span></div>
                <div class="sum-row"><span>${escapeHtml(t('change_label'))}</span><span>${formatRp(tx.kembalian)}</span></div>
            </div>
            <div class="form-row" style="margin-bottom:8px;">
                <button type="button" class="btn btn-primary" data-print-paper="58mm">${svg('printer', 15)}<span>${escapeHtml(t('receipt_print_58'))}</span></button>
                <button type="button" class="btn" data-print-paper="80mm">${svg('printer', 15)}<span>${escapeHtml(t('receipt_print_80'))}</span></button>
            </div>
            <button type="button" class="btn btn-block" data-close-modal="1">${svg('check', 15)}<span>${escapeHtml(t('receipt_done'))}</span></button>
        `);
    }

    function openSettingsModal() {
        const s = state.settings;
        const lang = getLang();
        const tab = state.settingsTab === 'account' ? 'account' : 'store';

        const storeTabHtml = `
            <div class="form-group">
                <span class="form-label">${escapeHtml(t('settings_lang_label'))}</span>
                <div class="seg-tabs" style="margin-bottom:0;">
                    <button type="button" class="seg-tab ${lang === 'id' ? 'active' : ''}" data-set-lang="id">Indonesia</button>
                    <button type="button" class="seg-tab ${lang === 'en' ? 'active' : ''}" data-set-lang="en">English</button>
                </div>
            </div>

            <div class="settings-logo-box" style="margin-bottom:12px;">
                <img id="settings-logo-img" class="settings-logo-preview" src="${escapeHtml(s.app_logo_url || 'icons/icon.png')}" alt="Logo">
                <div style="flex:1; min-width:0;">
                    <div class="form-label" style="margin-bottom:6px;">${escapeHtml(t('settings_logo_label'))}</div>
                    <input type="file" id="settings-logo-file" accept="image/png,image/jpeg,image/webp" hidden>
                    <div class="settings-logo-actions">
                        <label for="settings-logo-file" class="btn btn-sm" style="cursor:pointer;">${escapeHtml(t('settings_logo_pick'))}</label>
                        <button type="button" class="btn btn-sm" data-action="upload-logo">${escapeHtml(t('settings_logo_short'))}</button>
                        <button type="button" class="btn btn-sm" data-action="reset-logo">${escapeHtml(t('settings_logo_reset_short'))}</button>
                    </div>
                    <span id="settings-logo-filename" class="item-meta" style="display:block; margin-top:4px;"></span>
                </div>
            </div>

            <form id="form-settings" novalidate>
                <div class="form-group">
                    <label class="form-label" for="set-app-name">${escapeHtml(t('settings_app_name'))}</label>
                    <input type="text" id="set-app-name" name="app_name" class="neu-input" value="${escapeHtml(s.app_name || '')}" placeholder="Kasir PWA">
                </div>
                <div class="form-group">
                    <label class="form-label" for="set-app-subtitle">${escapeHtml(t('settings_app_sub'))}</label>
                    <input type="text" id="set-app-subtitle" name="app_subtitle" class="neu-input" value="${escapeHtml(s.app_subtitle || '')}" placeholder="Aplikasi Kasir Offline-First">
                </div>
                <div class="form-group">
                    <label class="form-label" for="set-receipt-footer">${escapeHtml(t('settings_receipt_footer'))}</label>
                    <input type="text" id="set-receipt-footer" name="receipt_footer" class="neu-input" value="${escapeHtml(s.receipt_footer || '')}" placeholder="Terima kasih telah berbelanja">
                </div>
                <button type="submit" class="btn btn-primary btn-block">${escapeHtml(t('settings_save_btn'))}</button>
            </form>
        `;

        const accountTabHtml = `
            ${state.currentTenant ? `
                <div class="settings-account-banner">
                    <span class="settings-account-id">
                        ${svg('user', 14)}
                        <span>${escapeHtml(t('settings_logged_in_as'))}</span>
                    </span>
                    <span class="settings-account-pill">@${escapeHtml(state.currentTenant.username || '')}</span>
                </div>

                <form id="form-tenant-account" novalidate>
                    <div class="form-group">
                        <label class="form-label" for="set-account-usn">${escapeHtml(t('auth_username'))}</label>
                        <input type="text" id="set-account-usn" name="username" class="neu-input" value="${escapeHtml(state.currentTenant.username || '')}" autocomplete="username" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="${escapeHtml(t('auth_username_placeholder'))}">
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="set-account-pw">${escapeHtml(t('admin_new_pass_optional'))}</label>
                        <div class="pw-wrap">
                            <input type="password" id="set-account-pw" name="password" class="neu-input" autocomplete="new-password" placeholder="${escapeHtml(t('auth_password_placeholder'))}">
                            <button type="button" class="pw-toggle" data-toggle-pw="set-account-pw" aria-label="Toggle Password">${svg('eye', 16)}</button>
                        </div>
                    </div>
                    <button type="submit" class="btn btn-primary btn-block">${svg('key', 15)}<span>${escapeHtml(t('settings_save_account'))}</span></button>
                </form>
            ` : ''}

            <div class="settings-footer-grid">
                <button type="button" class="btn" data-action="open-about">
                    ${svg('info', 15)}
                    <span>${escapeHtml(t('settings_about_btn'))}</span>
                </button>
                <button type="button" class="btn btn-danger" data-action="open-logout-confirm">
                    ${svg('logout', 15)}
                    <span>${escapeHtml(t('auth_logout_btn'))}</span>
                </button>
            </div>
        `;

        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('settings_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>

            <div class="seg-tabs" role="tablist" style="margin-bottom:12px;">
                <button type="button" class="seg-tab ${tab === 'store' ? 'active' : ''}" data-stab="store">${escapeHtml(t('settings_tab_store'))}</button>
                <button type="button" class="seg-tab ${tab === 'account' ? 'active' : ''}" data-stab="account">${escapeHtml(t('settings_tab_account'))}</button>
            </div>

            ${tab === 'store' ? storeTabHtml : accountTabHtml}
        `);
    }

    function openLogoutConfirmModal() {
        const storeName = state.currentTenant ? `${state.currentTenant.nama_toko} (@${state.currentTenant.username})` : (state.settings.app_name || '');
        const warnHtml = state.pendingCount > 0
            ? `<div class="disabled-banner" style="margin-bottom:12px;">${svg('alert', 16)}<span>${escapeHtml(t('auth_logout_offline_warn', { count: state.pendingCount }))}</span></div>`
            : '';
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('auth_logout_confirm_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            ${warnHtml}
            <p style="margin:0 0 14px; color:var(--text-secondary);">
                ${escapeHtml(t('auth_logout_confirm_msg'))} <strong>${escapeHtml(storeName)}</strong>?
            </p>
            <div style="display:flex; gap:8px; justify-content:flex-end;">
                <button type="button" class="btn" data-close-modal="1">${escapeHtml(t('btn_cancel'))}</button>
                <button type="button" class="btn btn-danger" data-action="confirm-logout">${escapeHtml(t('auth_logout_yes'))}</button>
            </div>
        `);
    }

    function renderDevAttributionHtml() {
        return `
            <div class="about-dev-block">
                <p class="about-dev-label">${escapeHtml(t('about_created_by'))}</p>
                <p class="about-dev-name">Frankie Steinlie, S.Tr.Kom</p>
                <p class="about-dev-org">Steinlie.tech &amp; Steinliejoki</p>
                <a class="about-dev-email" href="mailto:frankie.steinlie@gmail.com">
                    ${svg('mail', 13)}<span>frankie.steinlie@gmail.com</span>
                </a>
                <div class="about-dev-links">
                    <a class="about-dev-link" href="https://frankie-steinlie.page.gd/" target="_blank" rel="noopener noreferrer">
                        ${svg('globe', 13)}<span>${escapeHtml(t('about_meet_dev'))}</span>
                    </a>
                    <a class="about-dev-link" href="https://steinliejoki.page.gd/" target="_blank" rel="noopener noreferrer">
                        ${svg('externalLink', 13)}<span>${escapeHtml(t('about_projects'))}</span>
                    </a>
                </div>
            </div>
        `;
    }

    function openFeatureDisabledModal() {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('feature_disabled_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <div class="disabled-banner">
                ${svg('lock', 18)}
                <span>${escapeHtml(t('feature_disabled_desc'))}</span>
            </div>
            ${renderDevAttributionHtml()}
            <button type="button" class="btn btn-primary btn-block" data-close-modal="1">${escapeHtml(t('receipt_done'))}</button>
        `);
    }

    function openAdminLoginModal() {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('admin_login_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-admin-login" novalidate>
                <div class="form-group">
                    <label class="form-label" for="admin-login-pass">${escapeHtml(t('admin_password_label'))}</label>
                    <input type="password" id="admin-login-pass" name="password" class="neu-input" autocomplete="current-password" placeholder="••••••">
                </div>
                <button type="submit" class="btn btn-primary btn-block">${svg('shield', 15)}<span>${escapeHtml(t('admin_login_btn'))}</span></button>
            </form>
        `);
        document.getElementById('admin-login-pass')?.focus();
    }

    function openAdminPanelModal(tenants = null) {
        if (Array.isArray(tenants)) {
            state.adminTenants = tenants;
        }
        state.adminActiveTenant = null;
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('admin_panel_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            ${renderAdminMultiTenantBody()}
        `);
    }

    function openAdminTenantFeaturesModal(tenant, features) {
        state.adminActiveTenant = tenant;
        const list = Array.isArray(features) && features.length ? features : [];
        state.adminFeatures = list;

        const groupTitles = {
            produk: t('tab_produk'),
            kategori: t('tab_kategori'),
            satuan: t('tab_satuan'),
            transaksi: t('history_title'),
            pengaturan: t('settings_title')
        };

        const grouped = {};
        list.forEach((f) => {
            const g = f.grup || 'lainnya';
            if (!grouped[g]) grouped[g] = [];
            grouped[g].push(f);
        });

        const groupsHtml = Object.entries(grouped).map(([grup, items]) => `
            <div class="admin-group-title">${escapeHtml(groupTitles[grup] || grup)}</div>
            <div class="admin-feat-list">
                ${items.map((f) => `
                    <div class="admin-feat-row">
                        <span class="admin-feat-label">${escapeHtml(f.label)}</span>
                        <label class="neu-switch" aria-label="${escapeHtml(f.label)}">
                            <input type="checkbox" data-feat-toggle="${escapeHtml(f.kode)}" ${Number(f.aktif) === 1 ? 'checked' : ''}>
                            <span class="neu-switch-track"></span>
                        </label>
                    </div>
                `).join('')}
            </div>
        `).join('');

        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('admin_control_for'))} ${escapeHtml(tenant.nama_toko)}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <div class="item-meta" style="margin-bottom:10px;">@${escapeHtml(tenant.username)}</div>

            <div class="settings-btn-row" style="margin-bottom:8px;">
                <button type="button" class="btn btn-sm" data-action="admin-enable-all">${escapeHtml(t('admin_enable_all'))}</button>
                <button type="button" class="btn btn-sm btn-danger" data-action="admin-disable-all">${escapeHtml(t('admin_disable_all'))}</button>
            </div>

            ${groupsHtml}

            <button type="button" class="btn btn-primary btn-block" data-action="admin-save-features" data-tenant-id="${escapeHtml(tenant.id)}" style="margin:14px 0 8px;">
                ${svg('check', 15)}<span>${escapeHtml(t('admin_save_features'))}</span>
            </button>
            <button type="button" class="btn btn-block" data-action="admin-back-list" data-close-mode="${state.authRole === 'admin' ? 'close' : 'modal'}">
                ${escapeHtml(t('admin_back_to_list'))}
            </button>
        `);
    }

    function openAdminEditTenantModal(tenant) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('admin_edit_tenant_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <form id="form-admin-edit-tenant" novalidate>
                <input type="hidden" name="id" value="${escapeHtml(tenant.id)}">
                <div class="form-group">
                    <label class="form-label" for="adm-edit-toko">${escapeHtml(t('auth_store_name'))}</label>
                    <input type="text" id="adm-edit-toko" name="nama_toko" class="neu-input" value="${escapeHtml(tenant.nama_toko || '')}">
                </div>
                <div class="form-group">
                    <label class="form-label" for="adm-edit-usn">${escapeHtml(t('auth_username'))}</label>
                    <input type="text" id="adm-edit-usn" name="username" class="neu-input" value="${escapeHtml(tenant.username || '')}">
                </div>
                <div class="form-group">
                    <label class="form-label" for="adm-edit-pw">${escapeHtml(t('admin_new_pass_optional'))}</label>
                    <input type="text" id="adm-edit-pw" name="password" class="neu-input" placeholder="${escapeHtml(tenant.password || '')}">
                </div>
                <button type="submit" class="btn btn-primary btn-block" style="margin-bottom:8px;">${escapeHtml(t('cat_save_btn'))}</button>
                <button type="button" class="btn btn-block" data-action="admin-back-list" data-close-mode="${state.authRole === 'admin' ? 'close' : 'modal'}">${escapeHtml(t('btn_cancel'))}</button>
            </form>
        `);
        document.getElementById('adm-edit-toko')?.focus();
    }

    function openAdminDeleteTenantModal(tenant) {
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('admin_del_tenant_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>
            <p style="margin:0 0 14px; color:var(--text-secondary);">
                ${escapeHtml(t('admin_del_tenant_msg'))} <strong>${escapeHtml(tenant.nama_toko)} (@${escapeHtml(tenant.username)})</strong>?
            </p>
            <div style="display:flex; gap:8px; justify-content:flex-end;">
                <button type="button" class="btn" data-action="admin-back-list" data-close-mode="${state.authRole === 'admin' ? 'close' : 'modal'}">${escapeHtml(t('btn_cancel'))}</button>
                <button type="button" class="btn btn-danger" data-admin-confirm-del="${escapeHtml(tenant.id)}">${escapeHtml(t('btn_yes_del'))}</button>
            </div>
        `);
    }

    function openAboutModal() {
        const s = state.settings;
        resetAboutLogoCounter();
        openModal(`
            <div class="section-header">
                <h3 class="section-title">${escapeHtml(t('about_title'))}</h3>
                <button type="button" class="btn btn-icon btn-sm" data-close-modal="1">${svg('close', 16)}</button>
            </div>

            <div class="settings-logo-box" style="margin-bottom:12px;">
                <img id="about-secret-logo" class="settings-logo-preview" src="${escapeHtml(s.app_logo_url || 'icons/icon.png')}" alt="Logo" style="cursor:pointer;">
                <div>
                    <div style="font-size:15px; font-weight:700; color:var(--text-primary);">${escapeHtml(s.app_name || 'Kasir Heidy')}</div>
                    <div class="item-meta">${escapeHtml(s.app_subtitle || 'Aplikasi Kasir Offline-First')}</div>
                    <span class="badge" style="margin-top:4px;">${escapeHtml(t('about_version'))} ${escapeHtml(APP_VERSION)}</span>
                </div>
            </div>

            ${renderDevAttributionHtml()}

            <p style="margin:0 0 12px; color:var(--text-secondary); line-height:1.5;">
                ${escapeHtml(t('about_desc'))}
            </p>

            <div class="neu-card-in" style="margin-bottom:12px;">
                <div class="form-label" style="margin-bottom:6px;">${escapeHtml(t('about_features_title'))}</div>
                <ul style="margin:0; padding-left:18px; color:var(--text-secondary); font-size:12px; display:flex; flex-direction:column; gap:4px;">
                    <li>${escapeHtml(t('about_feat_1'))}</li>
                    <li>${escapeHtml(t('about_feat_2'))}</li>
                    <li>${escapeHtml(t('about_feat_3'))}</li>
                    <li>${escapeHtml(t('about_feat_4'))}</li>
                </ul>
            </div>

            <div class="neu-card-in" style="margin-bottom:10px;">
                <div class="form-label" style="margin-bottom:4px;">${escapeHtml(t('install_title'))}</div>
                <div class="item-meta" style="margin-bottom:8px;">
                    ${escapeHtml(typeof global.isStandalonePwa === 'function' && global.isStandalonePwa() ? t('install_already') : t('install_desc'))}
                </div>
                ${typeof global.isStandalonePwa === 'function' && global.isStandalonePwa()
                    ? ''
                    : `<button type="button" class="btn btn-primary btn-block" data-action="install-pwa">${svg('download', 15)}<span>${escapeHtml(t('install_btn'))}</span></button>`
                }
            </div>

            <button type="button" id="btn-check-update" class="btn btn-block" data-action="check-update">
                ${svg('sync', 15)}
                <span>${escapeHtml(t('check_update_btn'))}</span>
            </button>
        `);
    }

    async function handleCheckUpdate(btn) {
        if (!navigator.onLine) {
            showToast(t('update_offline'), 'info');
            return;
        }
        await withButtonLoading(btn, async () => {
            const pingRes = await apiRequest('ping', 'GET');
            if (!pingRes.ok || pingRes.serverDown) {
                showToast(t('server_unavailable'), 'info');
                return;
            }
            const serverVer = pingRes.data && pingRes.data.app_version;
            const hasSwUpdate = typeof global.checkForAppUpdate === 'function'
                ? await global.checkForAppUpdate()
                : false;
            if ((serverVer && serverVer !== APP_VERSION) || hasSwUpdate) {
                showToast(t('update_found_reloading'), 'info');
                if (typeof global.applyAppUpdateHardRefresh === 'function') {
                    setTimeout(() => global.applyAppUpdateHardRefresh(), 800);
                }
            } else {
                showToast(t('update_latest'), 'success');
            }
        });
    }

    async function handleUploadLogo(btn) {
        if (!isFeatureEnabled('settings_edit')) {
            openFeatureDisabledModal();
            return;
        }
        const fileInput = document.getElementById('settings-logo-file');
        const file = fileInput && fileInput.files ? fileInput.files[0] : null;
        if (!file) {
            showToast(t('err_logo_pick'), 'error');
            if (fileInput) fileInput.focus();
            return;
        }
        const fd = new FormData();
        fd.append('logo', file);
        await withButtonLoading(btn, async () => {
            const res = await apiUpload('upload_logo', fd);
            if (handleFeatureDisabledResponse(res)) {
                return;
            }
            if (!res.ok || !res.data) {
                showToast(res.message || t('err_logo_upload'), 'error');
                return;
            }
            state.settings = Object.assign({}, DEFAULT_SETTINGS, res.data);
            await setPref('settings', state.settings);
            const preview = document.getElementById('settings-logo-img');
            if (preview) preview.src = state.settings.app_logo_url + '?v=' + Date.now();
            renderApp();
            showToast(t('logo_updated'), 'success');
        });
    }

    async function handleResetLogo(btn) {
        if (!isFeatureEnabled('settings_edit')) {
            openFeatureDisabledModal();
            return;
        }
        await withButtonLoading(btn, async () => {
            const res = await apiRequest('reset_logo', 'POST', {});
            if (handleFeatureDisabledResponse(res)) {
                return;
            }
            if (!res.ok || !res.data) {
                showToast(res.message || t('err_logo_upload'), 'error');
                return;
            }
            state.settings = Object.assign({}, DEFAULT_SETTINGS, res.data);
            await setPref('settings', state.settings);
            const preview = document.getElementById('settings-logo-img');
            if (preview) preview.src = state.settings.app_logo_url;
            renderApp();
            showToast(t('logo_reset_ok'), 'success');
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
                renderApp(true);
                return;
            }

            const ptabBtn = e.target.closest('[data-ptab]');
            if (ptabBtn) {
                state.produkTab = ptabBtn.getAttribute('data-ptab');
                state.produkSearch = '';
                renderApp();
                return;
            }

            const rperiodBtn = e.target.closest('[data-rperiod]');
            if (rperiodBtn) {
                state.riwayatPeriod = rperiodBtn.getAttribute('data-rperiod');
                renderApp();
                return;
            }

            const rmethodBtn = e.target.closest('[data-rmethod]');
            if (rmethodBtn) {
                state.riwayatMethod = rmethodBtn.getAttribute('data-rmethod');
                document.querySelectorAll('[data-rmethod]').forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-rmethod') === state.riwayatMethod);
                });
                renderRiwayatListRegion();
                return;
            }

            const langBtn = e.target.closest('[data-set-lang]');
            if (langBtn) {
                const newLang = langBtn.getAttribute('data-set-lang');
                setLang(newLang);
                await setPref('language', newLang);
                renderApp();
                openSettingsModal();
                return;
            }

            const catFilterBtn = e.target.closest('[data-cat-filter]');
            if (catFilterBtn) {
                state.kasirCatFilter = catFilterBtn.getAttribute('data-cat-filter');
                document.querySelectorAll('[data-cat-filter]').forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-cat-filter') === state.kasirCatFilter);
                });
                renderKasirCatalogRegion();
                return;
            }

            const ktabBtn = e.target.closest('[data-ktab]');
            if (ktabBtn) {
                state.kasirMobileTab = ktabBtn.getAttribute('data-ktab');
                renderApp();
                return;
            }

            const pcatFilterBtn = e.target.closest('[data-pcat-filter]');
            if (pcatFilterBtn) {
                state.produkCatFilter = pcatFilterBtn.getAttribute('data-pcat-filter');
                document.querySelectorAll('[data-pcat-filter]').forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-pcat-filter') === state.produkCatFilter);
                });
                renderProdukListRegion();
                return;
            }

            const pickGrupBtn = e.target.closest('[data-pick-grup]');
            if (pickGrupBtn) {
                const grup = pickGrupBtn.getAttribute('data-pick-grup');
                const hidden = document.getElementById('sat-grup');
                if (hidden) hidden.value = grup;
                document.querySelectorAll('[data-pick-grup]').forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-pick-grup') === grup);
                });
                updateSatuanPreview();
                return;
            }

            const sgrpFilterBtn = e.target.closest('[data-sgrp-filter]');
            if (sgrpFilterBtn) {
                state.satuanGrupFilter = sgrpFilterBtn.getAttribute('data-sgrp-filter');
                document.querySelectorAll('[data-sgrp-filter]').forEach((b) => {
                    b.classList.toggle('active', b.getAttribute('data-sgrp-filter') === state.satuanGrupFilter);
                });
                renderProdukListRegion();
                return;
            }

            const quickFactorBtn = e.target.closest('[data-quick-factor]');
            if (quickFactorBtn) {
                const fInput = document.getElementById('sat-faktor');
                if (fInput) {
                    fInput.value = quickFactorBtn.getAttribute('data-quick-factor');
                    updateSatuanPreview();
                }
                return;
            }

            const stepBtn = e.target.closest('[data-step-idx]');
            if (stepBtn) {
                const idx = Number(stepBtn.getAttribute('data-step-idx'));
                const delta = Number(stepBtn.getAttribute('data-step-delta'));
                if (state.cart[idx]) {
                    const item = state.cart[idx];
                    const produk = state.products.find((p) => p.id === item.produkId);
                    const satuanDasar = state.units.find((u) => u.id === produk?.satuan_dasar_id);
                    const satuanBeli = state.units.find((u) => u.id === item.satuanBeliId) || satuanDasar;
                    const desired = Math.max(0.1, Math.round((Number(item.qtyBeli) + delta) * 100) / 100);
                    const res = clampQtyToStock(produk, satuanDasar, satuanBeli, desired);
                    item.qtyBeli = res.qty;
                    if (res.clamped) {
                        showToast(t('stock_clamped', {
                            name: produk.nama,
                            avail: `${formatQty(produk.stok)} ${satuanDasar?.kode || ''}`,
                            qty: `${formatQty(res.qty)} ${satuanBeli?.kode || ''}`
                        }), 'info');
                    }
                    renderApp();
                }
                return;
            }

            const pickUnitBtn = e.target.closest('[data-pick-unit]');
            if (pickUnitBtn) {
                const idx = Number(pickUnitBtn.getAttribute('data-pick-unit'));
                const unitId = pickUnitBtn.getAttribute('data-unit-id');
                if (state.cart[idx] && unitId) {
                    const item = state.cart[idx];
                    item.satuanBeliId = unitId;
                    const produk = state.products.find((p) => p.id === item.produkId);
                    const satuanDasar = state.units.find((u) => u.id === produk?.satuan_dasar_id);
                    const satuanBeli = state.units.find((u) => u.id === unitId) || satuanDasar;
                    const res = clampQtyToStock(produk, satuanDasar, satuanBeli, item.qtyBeli);
                    if (res.clamped) {
                        item.qtyBeli = res.qty;
                        showToast(t('stock_clamped', {
                            name: produk.nama,
                            avail: `${formatQty(produk.stok)} ${satuanDasar?.kode || ''}`,
                            qty: `${formatQty(res.qty)} ${satuanBeli?.kode || ''}`
                        }), 'info');
                    }
                    renderApp();
                }
                return;
            }

            const metodeBtn = e.target.closest('[data-set-metode]');
            if (metodeBtn) {
                state.metodeBayar = metodeBtn.getAttribute('data-set-metode');
                renderApp();
                return;
            }

            if (e.target.closest('#about-secret-logo')) {
                aboutLogoClicks += 1;
                if (aboutLogoTimer) clearTimeout(aboutLogoTimer);
                aboutLogoTimer = setTimeout(resetAboutLogoCounter, 4000);
                if (aboutLogoClicks === 4) {
                    showToast(t('admin_tap_once_more'), 'info');
                } else if (aboutLogoClicks >= 5) {
                    resetAboutLogoCounter();
                    openAdminLoginModal();
                }
                return;
            }

            const stabBtn = e.target.closest('[data-stab]');
            if (stabBtn) {
                state.settingsTab = stabBtn.getAttribute('data-stab');
                openSettingsModal();
                return;
            }

            const authTabBtn = e.target.closest('[data-auth-tab]');
            if (authTabBtn) {
                state.authTab = authTabBtn.getAttribute('data-auth-tab');
                renderApp(true);
                return;
            }

            const pwToggleBtn = e.target.closest('[data-toggle-pw]');
            if (pwToggleBtn) {
                const targetId = pwToggleBtn.getAttribute('data-toggle-pw');
                const inp = document.getElementById(targetId);
                if (inp) {
                    const show = inp.type === 'password';
                    inp.type = show ? 'text' : 'password';
                    pwToggleBtn.innerHTML = svg(show ? 'eyeOff' : 'eye', 16);
                }
                return;
            }

            const admTogglePw = e.target.closest('[data-admin-toggle-pw]');
            if (admTogglePw) {
                const tid = admTogglePw.getAttribute('data-admin-toggle-pw');
                if (state.adminRevealedIds.has(tid)) {
                    state.adminRevealedIds.delete(tid);
                } else {
                    state.adminRevealedIds.add(tid);
                }
                const listEl = document.getElementById('admin-tenant-list');
                if (listEl) listEl.innerHTML = renderAdminTenantRowsHtml();
                return;
            }

            const admCopyPw = e.target.closest('[data-admin-copy-pw]');
            if (admCopyPw) {
                const tid = admCopyPw.getAttribute('data-admin-copy-pw');
                const tenant = state.adminTenants.find((x) => x.id === tid);
                const pw = tenant ? (tenant.password || '') : '';
                if (pw && navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(pw).then(() => showToast(t('admin_copied'), 'success')).catch(() => {});
                } else if (pw) {
                    showToast(pw, 'info');
                }
                return;
            }

            const admOpenFeat = e.target.closest('[data-admin-open-features]');
            if (admOpenFeat) {
                const tid = admOpenFeat.getAttribute('data-admin-open-features');
                const tenant = state.adminTenants.find((x) => x.id === tid);
                if (!tenant) return;
                await withButtonLoading(admOpenFeat, async () => {
                    const res = await apiRequest('admin_get_features', 'GET', null, 15000, { tenant_id: tid });
                    if (res.offline || res.serverDown) {
                        showToast(t('admin_offline_err'), 'error');
                        return;
                    }
                    if (res.status === 401) {
                        handleUnauthorized();
                        return;
                    }
                    if (res.ok && res.data) {
                        openAdminTenantFeaturesModal(tenant, res.data.features || []);
                    }
                });
                return;
            }

            const admEditBtn = e.target.closest('[data-admin-edit-tenant]');
            if (admEditBtn) {
                const tenant = state.adminTenants.find((x) => x.id === admEditBtn.getAttribute('data-admin-edit-tenant'));
                if (tenant) openAdminEditTenantModal(tenant);
                return;
            }

            const admDelBtn = e.target.closest('[data-admin-del-tenant]');
            if (admDelBtn) {
                const tenant = state.adminTenants.find((x) => x.id === admDelBtn.getAttribute('data-admin-del-tenant'));
                if (tenant) openAdminDeleteTenantModal(tenant);
                return;
            }

            const admConfirmDel = e.target.closest('[data-admin-confirm-del]');
            if (admConfirmDel) {
                const tid = admConfirmDel.getAttribute('data-admin-confirm-del');
                await withButtonLoading(admConfirmDel, async () => {
                    const res = await apiRequest('admin_delete_tenant', 'POST', { id: tid });
                    if (res.offline || res.serverDown) {
                        showToast(t('admin_offline_err'), 'error');
                        return;
                    }
                    if (res.status === 401) {
                        handleUnauthorized();
                        return;
                    }
                    if (!res.ok) {
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    showToast(t('admin_tenant_deleted'), 'success');
                    await loadAdminTenantsAndRefresh();
                    if (state.authRole === 'admin') {
                        closeModal();
                        renderApp();
                    } else {
                        openAdminPanelModal();
                    }
                });
                return;
            }

            const actionBtn = e.target.closest('[data-action]');
            if (actionBtn) {
                const act = actionBtn.getAttribute('data-action');
                if (act === 'toggle-theme') toggleTheme();
                else if (act === 'open-settings') openSettingsModal();
                else if (act === 'open-about') openAboutModal();
                else if (act === 'open-logout-confirm') openLogoutConfirmModal();
                else if (act === 'confirm-logout') {
                    await withButtonLoading(actionBtn, async () => {
                        await apiRequest('logout', 'POST', {});
                        handleUnauthorized();
                        showToast(t('auth_logged_out_ok'), 'info');
                    });
                }
                else if (act === 'check-update') handleCheckUpdate(actionBtn);
                else if (act === 'install-pwa') {
                    const installed = typeof global.triggerInstallPrompt === 'function'
                        ? await global.triggerInstallPrompt()
                        : false;
                    if (!installed) {
                        showToast(t('install_manual_hint'), 'info');
                    }
                }
                else if (act === 'upload-logo') handleUploadLogo(actionBtn);
                else if (act === 'reset-logo') handleResetLogo(actionBtn);
                else if (act === 'sync-now') syncNow(false);
                else if (act === 'clear-cart') { state.cart = []; renderApp(); }
                else if (act === 'checkout') handleCheckout(actionBtn);
                else if (act === 'admin-refresh-tenants') {
                    await withButtonLoading(actionBtn, async () => {
                        const ok = await loadAdminTenantsAndRefresh();
                        if (ok) {
                            const listEl = document.getElementById('admin-tenant-list');
                            if (listEl) listEl.innerHTML = renderAdminTenantRowsHtml();
                            if (state.authRole === 'admin') renderApp();
                        }
                    });
                }
                else if (act === 'admin-back-list') {
                    if (actionBtn.getAttribute('data-close-mode') === 'close') {
                        closeModal();
                    } else {
                        openAdminPanelModal();
                    }
                }
                else if (act === 'admin-enable-all') {
                    document.querySelectorAll('[data-feat-toggle]').forEach((cb) => { cb.checked = true; });
                }
                else if (act === 'admin-disable-all') {
                    document.querySelectorAll('[data-feat-toggle]').forEach((cb) => { cb.checked = false; });
                }
                else if (act === 'admin-save-features') {
                    const targetTenantId = actionBtn.getAttribute('data-tenant-id') || (state.adminActiveTenant && state.adminActiveTenant.id) || (state.currentTenant && state.currentTenant.id) || '';
                    const flags = {};
                    document.querySelectorAll('[data-feat-toggle]').forEach((cb) => {
                        flags[cb.getAttribute('data-feat-toggle')] = cb.checked;
                    });
                    await withButtonLoading(actionBtn, async () => {
                        const res = await apiRequest('admin_save_features', 'POST', { tenant_id: targetTenantId, flags });
                        if (res.offline || res.serverDown) {
                            showToast(t('admin_offline_err'), 'error');
                            return;
                        }
                        if (res.status === 401) {
                            handleUnauthorized();
                            return;
                        }
                        if (!res.ok) {
                            showToast(res.message || t('err_generic'), 'error');
                            return;
                        }
                        if (res.data && res.data.feature_flags && state.currentTenant && state.currentTenant.id === targetTenantId) {
                            state.featureFlags = res.data.feature_flags;
                            await setPref('feature_flags', state.featureFlags);
                        }
                        if (res.data && Array.isArray(res.data.features)) {
                            state.adminFeatures = res.data.features;
                        }
                        await loadAdminTenantsAndRefresh();
                        showToast(t('admin_features_saved'), 'success');
                        if (state.authRole === 'admin') {
                            closeModal();
                            renderApp();
                        } else {
                            openAdminPanelModal();
                        }
                    });
                }
                else if (act === 'admin-logout') {
                    await withButtonLoading(actionBtn, async () => {
                        await apiRequest('admin_logout', 'POST', {});
                        if (state.authRole === 'admin') {
                            handleUnauthorized();
                        } else {
                            closeModal();
                        }
                    });
                }
                return;
            }

            const addCartBtn = e.target.closest('[data-add-cart]');
            if (addCartBtn) {
                const produkId = addCartBtn.getAttribute('data-add-cart');
                const produk = state.products.find((p) => p.id === produkId);
                if (!produk) return;
                if (Number(produk.stok || 0) <= 0) {
                    showToast(t('err_out_of_stock', { name: produk.nama }), 'error');
                    return;
                }
                const satuanDasar = state.units.find((u) => u.id === produk.satuan_dasar_id);
                const existing = state.cart.find((c) => c.produkId === produkId && c.satuanBeliId === produk.satuan_dasar_id);
                if (existing) {
                    const desired = Number(existing.qtyBeli) + 1;
                    const res = clampQtyToStock(produk, satuanDasar, satuanDasar, desired);
                    existing.qtyBeli = res.qty;
                    if (res.clamped) {
                        showToast(t('stock_clamped', {
                            name: produk.nama,
                            avail: `${formatQty(produk.stok)} ${satuanDasar?.kode || ''}`,
                            qty: `${formatQty(res.qty)} ${satuanDasar?.kode || ''}`
                        }), 'info');
                    }
                } else {
                    const res = clampQtyToStock(produk, satuanDasar, satuanDasar, 1);
                    state.cart.push({ produkId, satuanBeliId: produk.satuan_dasar_id, qtyBeli: res.qty });
                    if (res.clamped) {
                        showToast(t('stock_clamped', {
                            name: produk.nama,
                            avail: `${formatQty(produk.stok)} ${satuanDasar?.kode || ''}`,
                            qty: `${formatQty(res.qty)} ${satuanDasar?.kode || ''}`
                        }), 'info');
                    }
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
                const bayarInput = document.getElementById('kasir-bayar');
                if (bayarInput) bayarInput.value = state.jumlahBayar;
                updateKasirTotalsDisplay();
                return;
            }

            const openFormBtn = e.target.closest('[data-open-form]');
            if (openFormBtn) {
                const type = openFormBtn.getAttribute('data-open-form');
                const createCode = type === 'kategori' ? 'category_create' : (type === 'satuan' ? 'unit_create' : 'product_create');
                if (!isFeatureEnabled(createCode)) {
                    openFeatureDisabledModal();
                    return;
                }
                if (type === 'kategori') openKategoriModal();
                else if (type === 'satuan') openSatuanModal();
                else openProdukModal();
                return;
            }

            const editKat = e.target.closest('[data-edit-kategori]');
            if (editKat) {
                if (!isFeatureEnabled('category_edit')) {
                    openFeatureDisabledModal();
                    return;
                }
                openKategoriModal(state.categories.find((c) => c.id === editKat.getAttribute('data-edit-kategori')));
                return;
            }

            const editSat = e.target.closest('[data-edit-satuan]');
            if (editSat) {
                if (!isFeatureEnabled('unit_edit')) {
                    openFeatureDisabledModal();
                    return;
                }
                openSatuanModal(state.units.find((u) => u.id === editSat.getAttribute('data-edit-satuan')));
                return;
            }

            const addStockBtn = e.target.closest('[data-add-stock]');
            if (addStockBtn) {
                if (!isFeatureEnabled('product_restock')) {
                    openFeatureDisabledModal();
                    return;
                }
                openAddStockModal(state.products.find((p) => p.id === addStockBtn.getAttribute('data-add-stock')));
                return;
            }

            const quickStockBtn = e.target.closest('[data-quick-stock]');
            if (quickStockBtn) {
                const inp = document.getElementById('add-stock-qty');
                const form = document.getElementById('form-add-stock');
                if (inp && form) {
                    const cur = Number(inp.value || 0);
                    inp.value = String(cur + Number(quickStockBtn.getAttribute('data-quick-stock')));
                    updateAddStockPreview(Number(form.getAttribute('data-stok-lama') || 0), form.getAttribute('data-satuan-kode') || '');
                }
                return;
            }

            const editPrd = e.target.closest('[data-edit-produk]');
            if (editPrd) {
                if (!isFeatureEnabled('product_edit')) {
                    openFeatureDisabledModal();
                    return;
                }
                openProdukModal(state.products.find((p) => p.id === editPrd.getAttribute('data-edit-produk')));
                return;
            }

            const delBtn = e.target.closest('[data-del-entity]');
            if (delBtn) {
                const entity = delBtn.getAttribute('data-del-entity');
                const delCode = entity === 'category' ? 'category_delete' : (entity === 'unit' ? 'unit_delete' : 'product_delete');
                if (!isFeatureEnabled(delCode)) {
                    openFeatureDisabledModal();
                    return;
                }
                openDeleteConfirmModal(
                    entity,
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
                    const res = await apiRequest(actionMap[entity], 'POST', { id });
                    if (handleFeatureDisabledResponse(res)) {
                        return;
                    }
                    if (!res.ok && !res.offline) {
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    const db = getDb();
                    await db[tableMap[entity]].delete(id);
                    if (res.offline) {
                        await Sync.enqueue(entity, actionMap[entity], { id });
                        showToast(t('saved_offline'), 'info');
                    } else {
                        showToast(t('data_deleted'), 'success');
                    }
                    await loadLocalData();
                    closeModal();
                    renderApp();
                });
                return;
            }

            const viewTx = e.target.closest('[data-view-tx]');
            if (viewTx) {
                const tx = state.transactions.find((item) => item.id === viewTx.getAttribute('data-view-tx'));
                openReceiptModal(tx);
                return;
            }

            const printBtn = e.target.closest('[data-print-paper]');
            if (printBtn && global.__LAST_RECEIPT_TX__) {
                if (!isFeatureEnabled('receipt_print')) {
                    openFeatureDisabledModal();
                    return;
                }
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
                renderKasirCatalogRegion();
            } else if (e.target.id === 'produk-search-input') {
                state.produkSearch = e.target.value;
                renderProdukListRegion();
            } else if (e.target.id === 'sat-kode' || e.target.id === 'sat-faktor') {
                updateSatuanPreview();
            } else if (e.target.id === 'add-stock-qty') {
                const form = document.getElementById('form-add-stock');
                if (form) {
                    updateAddStockPreview(Number(form.getAttribute('data-stok-lama') || 0), form.getAttribute('data-satuan-kode') || '');
                }
            } else if (e.target.id === 'riwayat-search-input') {
                state.riwayatSearch = e.target.value;
                renderRiwayatListRegion();
            } else if (e.target.id === 'admin-search-input') {
                state.adminSearch = e.target.value;
                const listEl = document.getElementById('admin-tenant-list');
                if (listEl) listEl.innerHTML = renderAdminTenantRowsHtml();
            } else if (e.target.id === 'kasir-diskon') {
                state.diskon = Number(e.target.value) || 0;
                updateKasirTotalsDisplay();
            } else if (e.target.id === 'kasir-bayar') {
                state.jumlahBayar = e.target.value;
                updateKasirTotalsDisplay();
            }
        });

        document.addEventListener('change', (e) => {
            if (e.target.id === 'settings-logo-file') {
                const file = e.target.files && e.target.files[0];
                const nameEl = document.getElementById('settings-logo-filename');
                const preview = document.getElementById('settings-logo-img');
                if (!file) return;
                if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
                    showToast(t('settings_logo_invalid'), 'error');
                    e.target.value = '';
                    if (nameEl) nameEl.textContent = '';
                    return;
                }
                if (nameEl) nameEl.textContent = file.name;
                if (preview) preview.src = URL.createObjectURL(file);
            } else if (e.target.hasAttribute('data-cart-qty')) {
                const idx = Number(e.target.getAttribute('data-cart-qty'));
                if (state.cart[idx]) {
                    const item = state.cart[idx];
                    const produk = state.products.find((p) => p.id === item.produkId);
                    const satuanDasar = state.units.find((u) => u.id === produk?.satuan_dasar_id);
                    const satuanBeli = state.units.find((u) => u.id === item.satuanBeliId) || satuanDasar;
                    const desired = Math.max(0.01, Number(e.target.value) || 0.01);
                    const res = clampQtyToStock(produk, satuanDasar, satuanBeli, desired);
                    item.qtyBeli = res.qty;
                    if (res.clamped) {
                        showToast(t('stock_clamped', {
                            name: produk.nama,
                            avail: `${formatQty(produk.stok)} ${satuanDasar?.kode || ''}`,
                            qty: `${formatQty(res.qty)} ${satuanBeli?.kode || ''}`
                        }), 'info');
                    }
                    renderApp();
                }
            } else if (e.target.hasAttribute('data-cart-unit')) {
                const idx = Number(e.target.getAttribute('data-cart-unit'));
                if (state.cart[idx]) {
                    const item = state.cart[idx];
                    item.satuanBeliId = e.target.value;
                    const produk = state.products.find((p) => p.id === item.produkId);
                    const satuanDasar = state.units.find((u) => u.id === produk?.satuan_dasar_id);
                    const satuanBeli = state.units.find((u) => u.id === item.satuanBeliId) || satuanDasar;
                    const res = clampQtyToStock(produk, satuanDasar, satuanBeli, item.qtyBeli);
                    if (res.clamped) {
                        item.qtyBeli = res.qty;
                        showToast(t('stock_clamped', {
                            name: produk.nama,
                            avail: `${formatQty(produk.stok)} ${satuanDasar?.kode || ''}`,
                            qty: `${formatQty(res.qty)} ${satuanBeli?.kode || ''}`
                        }), 'info');
                    }
                    renderApp();
                }
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeModal();
            }
        });

        document.addEventListener('submit', async (e) => {
            const form = e.target;
            const formId = form && form.getAttribute ? form.getAttribute('id') : '';
            if (!['form-auth-login', 'form-auth-register', 'form-tenant-account', 'form-kategori', 'form-satuan', 'form-produk', 'form-add-stock', 'form-settings', 'form-admin-login', 'form-admin-password', 'form-admin-edit-tenant'].includes(formId)) return;
            e.preventDefault();
            clearFormErrors(form);

            const fd = new FormData(form);
            const raw = Object.fromEntries(fd.entries());
            const submitBtn = form.querySelector('button[type="submit"]');

            if (formId === 'form-auth-login') {
                const errs = {};
                if (!raw.username.trim()) errs.username = [t('err_usn_req')];
                if (!raw.password) errs.password = [t('err_admin_pass_req')];
                if (Object.keys(errs).length) {
                    showFormErrors(form, errs);
                    return;
                }
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('login', 'POST', {
                        username: raw.username.trim(),
                        password: raw.password
                    });
                    if (res.offline || res.serverDown) {
                        showToast(t('auth_offline_login'), 'error');
                        return;
                    }
                    if (!res.ok || !res.data) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    if (res.data.remember_token) setAuthToken(res.data.remember_token);
                    state.authRole = res.data.role;
                    state.currentTenant = res.data.tenant || null;
                    if (res.data.admin_username) state.adminUsername = res.data.admin_username;
                    state.cart = [];
                    state.view = 'view-dashboard';
                    cacheAuthState();
                    showToast(t('auth_logged_in_ok'), 'success');
                    if (state.authRole === 'admin') {
                        await loadAdminTenantsAndRefresh();
                        renderApp(true);
                    } else if (state.currentTenant) {
                        initTenantDb(state.currentTenant.id);
                        await loadLocalData();
                        renderApp(true);
                        await syncNow(true);
                    }
                });
                return;
            } else if (formId === 'form-auth-register') {
                const errs = {};
                if (!raw.nama_toko.trim()) errs.nama_toko = [t('err_store_req')];
                if (!raw.username.trim()) errs.username = [t('err_usn_req')];
                if (!raw.password || raw.password.length < 4) errs.password = [t('err_pw_min')];
                if (Object.keys(errs).length) {
                    showFormErrors(form, errs);
                    return;
                }
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('register', 'POST', {
                        nama_toko: raw.nama_toko.trim(),
                        username: raw.username.trim(),
                        password: raw.password
                    });
                    if (res.offline || res.serverDown) {
                        showToast(t('auth_offline_login'), 'error');
                        return;
                    }
                    if (!res.ok || !res.data) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    if (res.data.remember_token) setAuthToken(res.data.remember_token);
                    state.authRole = 'tenant';
                    state.currentTenant = res.data.tenant;
                    state.cart = [];
                    state.view = 'view-dashboard';
                    cacheAuthState();
                    initTenantDb(state.currentTenant.id);
                    showToast(t('auth_registered_ok'), 'success');
                    await syncNow(true);
                });
                return;
            } else if (formId === 'form-admin-edit-tenant') {
                const errs = {};
                if (!raw.nama_toko.trim()) errs.nama_toko = [t('err_store_req')];
                if (!raw.username.trim()) errs.username = [t('err_usn_req')];
                if (raw.password && raw.password.length < 4) errs.password = [t('err_pw_min')];
                if (Object.keys(errs).length) {
                    showFormErrors(form, errs);
                    return;
                }
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('admin_update_tenant', 'POST', {
                        id: raw.id,
                        nama_toko: raw.nama_toko.trim(),
                        username: raw.username.trim(),
                        password: raw.password || ''
                    });
                    if (res.offline || res.serverDown) {
                        showToast(t('admin_offline_err'), 'error');
                        return;
                    }
                    if (res.status === 401) {
                        handleUnauthorized();
                        return;
                    }
                    if (!res.ok) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    showToast(t('admin_tenant_saved'), 'success');
                    await loadAdminTenantsAndRefresh();
                    if (state.authRole === 'admin') {
                        closeModal();
                        renderApp();
                    } else {
                        openAdminPanelModal();
                    }
                });
                return;
            } else if (formId === 'form-tenant-account') {
                const username = String(raw.username || '').trim();
                const password = String(raw.password || '');
                const errs = {};
                if (!username) errs.username = [t('err_usn_req')];
                if (password && password.length < 4) errs.password = [t('err_pw_min')];
                if (Object.keys(errs).length) {
                    showFormErrors(form, errs);
                    return;
                }
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('update_account', 'POST', { username, password });
                    if (res.offline || res.serverDown) {
                        showToast(t('settings_account_offline'), 'error');
                        return;
                    }
                    if (res.status === 401) {
                        handleUnauthorized();
                        return;
                    }
                    if (!res.ok || !res.data || !res.data.tenant) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    state.currentTenant = res.data.tenant;
                    cacheAuthState();
                    showToast(t('settings_account_saved'), 'success');
                    openSettingsModal();
                });
                return;
            }

            if (formId === 'form-kategori') {
                if (!raw.nama.trim()) {
                    showFormErrors(form, { nama: [t('err_cat_name')] });
                    return;
                }
                const record = {
                    id: raw.id || generateUlid(),
                    nama: raw.nama.trim(),
                    keterangan: raw.keterangan.trim() || null
                };
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('save_category', 'POST', record);
                    if (handleFeatureDisabledResponse(res)) {
                        return;
                    }
                    if (!res.ok && !res.offline) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    const db = getDb();
                    await db.categories.put(res.data || record);
                    if (res.offline) {
                        await Sync.enqueue('category', 'save_category', record);
                        showToast(t('saved_offline'), 'info');
                    } else {
                        showToast(t('cat_saved'), 'success');
                    }
                    await loadLocalData();
                    closeModal();
                    renderApp();
                });
            } else if (formId === 'form-satuan') {
                const errs = {};
                if (!raw.nama.trim()) errs.nama = [t('err_unit_name')];
                if (!raw.kode.trim()) errs.kode = [t('err_unit_code')];
                if (!raw.faktor_dasar || Number(raw.faktor_dasar) <= 0) errs.faktor_dasar = [t('err_unit_factor')];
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
                    const res = await apiRequest('save_unit', 'POST', record);
                    if (handleFeatureDisabledResponse(res)) {
                        return;
                    }
                    if (!res.ok && !res.offline) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    const db = getDb();
                    await db.units.put(res.data || record);
                    if (res.offline) {
                        await Sync.enqueue('unit', 'save_unit', record);
                        showToast(t('saved_offline'), 'info');
                    } else {
                        showToast(t('unit_saved'), 'success');
                    }
                    await loadLocalData();
                    closeModal();
                    renderApp();
                });
            } else if (formId === 'form-produk') {
                const errs = {};
                if (!raw.nama.trim()) errs.nama = [t('err_prod_name')];
                if (!raw.kategori_id) errs.kategori_id = [t('err_prod_cat')];
                if (!raw.satuan_dasar_id) errs.satuan_dasar_id = [t('err_prod_unit')];
                if (raw.harga_jual === '' || Number(raw.harga_jual) < 0) errs.harga_jual = [t('err_prod_price')];
                if (raw.stok === '' || Number(raw.stok) < 0) errs.stok = [t('err_prod_stock')];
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
                    const res = await apiRequest('save_product', 'POST', record);
                    if (handleFeatureDisabledResponse(res)) {
                        return;
                    }
                    if (!res.ok && !res.offline) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    const db = getDb();
                    await db.products.put(Object.assign({}, record, res.data || {}));
                    if (res.offline) {
                        await Sync.enqueue('product', 'save_product', record);
                        showToast(t('saved_offline'), 'info');
                    } else {
                        showToast(t('prod_saved'), 'success');
                    }
                    await loadLocalData();
                    closeModal();
                    renderApp();
                });
            } else if (formId === 'form-add-stock') {
                const qtyTambah = Number(raw.qty_tambah || 0);
                if (!raw.qty_tambah || qtyTambah <= 0) {
                    showFormErrors(form, { qty_tambah: [t('err_stock_add')] });
                    return;
                }
                const payload = { id: raw.id, qty_tambah: qtyTambah };
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('add_stock', 'POST', payload);
                    if (handleFeatureDisabledResponse(res)) {
                        return;
                    }
                    if (!res.ok && !res.offline) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    const db = getDb();
                    const existing = await db.products.get(raw.id);
                    if (existing) {
                        existing.stok = res.data && res.data.stok !== undefined
                            ? Number(res.data.stok)
                            : Math.round((Number(existing.stok || 0) + qtyTambah) * 10000) / 10000;
                        await db.products.put(existing);
                    }
                    if (res.offline) {
                        await Sync.enqueue('product', 'add_stock', payload);
                        showToast(t('saved_offline'), 'info');
                    } else {
                        showToast(t('stock_added_ok'), 'success');
                    }
                    await loadLocalData();
                    closeModal();
                    renderApp();
                });
            } else if (formId === 'form-settings') {
                if (!isFeatureEnabled('settings_edit')) {
                    openFeatureDisabledModal();
                    return;
                }
                if (!raw.app_name.trim()) {
                    showFormErrors(form, { app_name: [t('err_app_name')] });
                    return;
                }
                const payload = {
                    app_name: raw.app_name.trim(),
                    app_subtitle: raw.app_subtitle.trim(),
                    receipt_footer: raw.receipt_footer.trim()
                };
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('save_settings', 'POST', payload);
                    if (handleFeatureDisabledResponse(res)) {
                        return;
                    }
                    state.settings = Object.assign({}, state.settings, payload);
                    await setPref('settings', state.settings);
                    if (!res.ok) {
                        await Sync.enqueue('settings', 'save_settings', payload);
                        showToast(t('settings_saved_offline'), 'info');
                    } else {
                        if (res.data) state.settings = Object.assign({}, DEFAULT_SETTINGS, res.data);
                        await setPref('settings', state.settings);
                        showToast(t('settings_saved_ok'), 'success');
                    }
                    closeModal();
                    renderApp();
                });
            } else if (formId === 'form-admin-login') {
                const password = String(raw.password || '');
                if (!password) {
                    showFormErrors(form, { password: [t('err_admin_pass_req')] });
                    return;
                }
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('admin_login', 'POST', { password });
                    if (res.offline || res.serverDown) {
                        showToast(t('admin_offline_err'), 'error');
                        return;
                    }
                    if (!res.ok) {
                        showFormErrors(form, res.errors && Object.keys(res.errors).length ? res.errors : { password: [res.message || t('err_generic')] });
                        return;
                    }
                    if (res.data && res.data.feature_flags && state.currentTenant) {
                        state.featureFlags = res.data.feature_flags;
                        await setPref('feature_flags', state.featureFlags);
                    }
                    if (res.data && res.data.admin_username) {
                        state.adminUsername = res.data.admin_username;
                    }
                    openAdminPanelModal((res.data && res.data.tenants) || []);
                });
            } else if (formId === 'form-admin-password') {
                const oldPass = String(raw.old_password || '');
                const newUsn = String(raw.new_username || '').trim();
                const newPass = String(raw.new_password || '');
                const errs = {};
                if (!oldPass) errs.old_password = [t('err_admin_old_pass_req')];
                if (!newUsn && newPass.length < 4) errs.new_password = [t('err_admin_new_pass_min')];
                if (newPass && newPass.length < 4) errs.new_password = [t('err_admin_new_pass_min')];
                if (Object.keys(errs).length) {
                    showFormErrors(form, errs);
                    return;
                }
                await withButtonLoading(submitBtn, async () => {
                    const res = await apiRequest('admin_change_password', 'POST', {
                        old_password: oldPass,
                        new_username: newUsn,
                        new_password: newPass
                    });
                    if (res.offline || res.serverDown) {
                        showToast(t('admin_offline_err'), 'error');
                        return;
                    }
                    if (res.status === 401) {
                        handleUnauthorized();
                        return;
                    }
                    if (!res.ok) {
                        if (res.errors && Object.keys(res.errors).length) showFormErrors(form, res.errors);
                        showToast(res.message || t('err_generic'), 'error');
                        return;
                    }
                    if (res.data && res.data.admin_username) {
                        state.adminUsername = res.data.admin_username;
                    }
                    form.reset();
                    showToast(t('admin_account_saved'), 'success');
                    if (state.authRole === 'admin') {
                        renderApp();
                    }
                });
            }
        });
    }

    // =========================================================================
    // Bootstrap Aplikasi
    // =========================================================================
    async function init() {
        initNativePwaGuards();
        bindGlobalEvents();

        if (!state.authRole && BOOTSTRAP.forceClearAuth && navigator.onLine) {
            clearAuthToken();
            try { localStorage.removeItem(AUTH_CACHE_KEY); } catch (_) {}
        }

        // Fallback offline auth dari cache lokal bila server belum merespons
        if (!state.authRole && !navigator.onLine) {
            const cached = getCachedAuthState();
            if (cached && cached.role === 'tenant' && cached.tenant && cached.tenant.id) {
                state.authRole = 'tenant';
                state.currentTenant = cached.tenant;
            }
        }

        if (state.authRole === 'tenant' && state.currentTenant) {
            cacheAuthState();
            initTenantDb(state.currentTenant.id);
            const savedTheme = await getPref('theme', null);
            if (savedTheme) applyTheme(savedTheme);
            await loadLocalData();
            renderApp();
            startSyncWatcher();
            syncNow(true);
        } else if (state.authRole === 'admin') {
            renderApp();
            await loadAdminTenantsAndRefresh();
            renderApp();
        } else {
            renderApp();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
