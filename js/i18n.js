/**
 * Kamus Bahasa Indonesia (id) & English (en) untuk Kasir Heidy
 */
(function (global) {
    'use strict';

    const DICT = {
        id: {
            nav_dashboard: 'Dashboard',
            nav_kasir: 'Kasir',
            nav_produk: 'Produk',
            nav_riwayat: 'Riwayat',
            status_online: 'Online',
            status_offline: 'Offline',
            status_queue: 'Antrean',
            status_syncing: 'Menyinkronkan...',
            sync_done: 'Data berhasil disinkronkan dengan server.',
            processing: 'Memproses...',

            // Dashboard
            kpi_income_today: 'Omzet Hari Ini',
            kpi_income_month: 'Omzet Bulan Ini',
            kpi_tx_today: 'Transaksi Hari Ini',
            kpi_low_stock: 'Stok Menipis',
            unit_nota: 'nota',
            unit_produk: 'produk',
            chart_title: 'Grafik Pemasukan 7 Hari Terakhir',
            chart_label: 'Omzet',
            low_stock_title: 'Peringatan Stok Menipis',
            low_stock_empty: 'Semua stok produk dalam kondisi aman.',
            low_stock_min: 'Minimum',
            low_stock_left: 'Sisa',

            // Kasir
            search_product_kasir: 'Cari nama atau kode produk...',
            all_categories: 'Semua Kategori',
            empty_product_kasir: 'Belum ada produk yang cocok. Tambahkan produk di menu Produk.',
            stock_label: 'Stok',
            cart_title: 'Keranjang Belanja',
            cart_clear: 'Kosongkan',
            cart_empty: 'Ketuk produk di sebelah untuk menambahkan ke keranjang.',
            price_label: 'Harga',
            stock_used: 'Stok terpakai',
            discount_label: 'Diskon (Rp)',
            payment_method: 'Metode Bayar',
            method_tunai: 'Tunai',
            method_qris: 'QRIS',
            method_transfer: 'Transfer',
            cash_received: 'Uang Diterima (Rp)',
            exact_cash: 'Uang Pas',
            subtotal_label: 'Subtotal',
            total_pay: 'Total Bayar',
            change_label: 'Kembalian',
            checkout_btn: 'Simpan & Selesaikan Transaksi',
            err_cart_empty: 'Keranjang belanja masih kosong.',
            err_qty_zero: 'Jumlah beli {name} harus lebih dari 0.',
            err_cash_less: 'Uang diterima kurang dari total bayar.',
            tx_saved_offline: 'Transaksi tersimpan offline & akan disinkronkan.',
            tx_saved_ok: 'Transaksi berhasil disimpan.',

            // Produk / Kategori / Satuan
            tab_produk: 'Produk',
            tab_kategori: 'Kategori',
            tab_satuan: 'Satuan',
            title_produk: 'Daftar Produk',
            title_kategori: 'Master Kategori',
            title_satuan: 'Master Satuan & Konversi',
            btn_add: 'Tambah',
            search_product: 'Cari produk...',
            no_category: 'Tanpa Kategori',
            empty_produk: 'Belum ada produk.',
            empty_kategori: 'Belum ada kategori.',
            empty_satuan: 'Belum ada satuan.',
            unit_group: 'Grup',
            unit_factor: 'Faktor Dasar',

            // Riwayat
            history_title: 'Riwayat Transaksi',
            search_history: 'Cari nomor nota atau nama produk...',
            empty_history: 'Belum ada riwayat transaksi.',

            // Modals
            modal_cat_add: 'Tambah Kategori',
            modal_cat_edit: 'Ubah Kategori',
            cat_name_label: 'Nama Kategori *',
            cat_desc_label: 'Keterangan',
            cat_save_btn: 'Simpan Kategori',
            cat_saved: 'Kategori berhasil disimpan.',
            err_cat_name: 'Nama kategori wajib diisi.',

            modal_unit_add: 'Tambah Satuan',
            modal_unit_edit: 'Ubah Satuan',
            unit_name_label: 'Nama Satuan *',
            unit_code_label: 'Kode *',
            unit_group_label: 'Grup Konversi *',
            unit_factor_label: 'Faktor Dasar *',
            unit_factor_hint: 'Faktor dasar adalah nilai terhadap unit terkecil grup (misal: gram = 1, ons = 100, kg = 1000).',
            unit_save_btn: 'Simpan Satuan',
            unit_saved: 'Satuan berhasil disimpan.',
            err_unit_name: 'Nama satuan wajib diisi.',
            err_unit_code: 'Kode satuan wajib diisi.',
            err_unit_factor: 'Faktor dasar harus lebih dari 0.',

            modal_prod_add: 'Tambah Produk',
            modal_prod_edit: 'Ubah Produk',
            prod_name_label: 'Nama Produk *',
            prod_cat_label: 'Kategori *',
            prod_cat_pick: '-- Pilih Kategori --',
            prod_unit_label: 'Satuan Dasar *',
            prod_unit_pick: '-- Pilih Satuan --',
            prod_price_label: 'Harga Jual (per Satuan Dasar) *',
            prod_cost_label: 'Harga Modal',
            prod_stock_label: 'Stok (dalam Satuan Dasar) *',
            prod_min_label: 'Stok Minimum',
            prod_sku_label: 'Kode / SKU (Opsional)',
            prod_save_btn: 'Simpan Produk',
            prod_saved: 'Produk berhasil disimpan.',
            err_prod_name: 'Nama produk wajib diisi.',
            err_prod_cat: 'Kategori produk wajib dipilih.',
            err_prod_unit: 'Satuan dasar wajib dipilih.',
            err_prod_price: 'Harga jual wajib diisi.',
            err_prod_stock: 'Stok wajib diisi.',

            confirm_del_title: 'Konfirmasi Hapus',
            confirm_del_msg: 'Apakah Anda yakin ingin menghapus',
            btn_cancel: 'Batal',
            btn_yes_del: 'Ya, Hapus',
            data_deleted: 'Data berhasil dihapus.',

            receipt_title: 'Detail Nota',
            receipt_method: 'Metode',
            receipt_print_58: 'Cetak 58mm',
            receipt_print_80: 'Cetak 80mm',
            receipt_note_label: 'Nota',
            receipt_pay: 'Bayar',

            // Settings & About
            settings_title: 'Pengaturan Aplikasi',
            settings_lang_label: 'Bahasa Aplikasi',
            settings_logo_label: 'Logo Aplikasi (PNG/JPG/WebP, maks 2MB)',
            settings_logo_save: 'Simpan Logo',
            settings_logo_reset: 'Reset Default',
            settings_app_name: 'Nama Aplikasi / Toko *',
            settings_app_sub: 'Subjudul / Tagline',
            settings_receipt_footer: 'Catatan Kaki Struk',
            settings_save_btn: 'Simpan Identitas',
            settings_about_btn: 'Tentang Aplikasi',
            err_logo_pick: 'Pilih file gambar logo terlebih dahulu.',
            err_logo_upload: 'Gagal mengunggah logo.',
            logo_updated: 'Logo berhasil diperbarui.',
            logo_reset_ok: 'Logo dikembalikan ke default.',
            err_app_name: 'Nama aplikasi wajib diisi.',
            settings_saved_offline: 'Identitas tersimpan offline & akan disinkronkan.',
            settings_saved_ok: 'Identitas aplikasi berhasil disimpan.',

            about_title: 'Tentang Aplikasi',
            about_version: 'Versi',
            about_desc: 'Aplikasi kasir ringan berbasis PWA Offline-First dengan penyimpanan lokal IndexedDB (Dexie.js) dan sinkronisasi database MySQL.',
            about_features_title: 'Fitur Utama',
            about_feat_1: 'Mode offline otomatis dengan antrean sinkronisasi ke MySQL.',
            about_feat_2: 'Konversi satuan & harga otomatis (misal harga kg dibeli per ons/gram).',
            about_feat_3: 'Pelacakan stok produk berkurang otomatis per transaksi.',
            about_feat_4: 'Cetak struk thermal 58mm & 80mm langsung dari browser.',
            about_tech_title: 'Teknologi',
            about_tech_val: 'PHP Native (PDO MySQL), Vanilla JS, Dexie.js, Chart.js, Service Worker.'
        },
        en: {
            nav_dashboard: 'Dashboard',
            nav_kasir: 'Cashier',
            nav_produk: 'Products',
            nav_riwayat: 'History',
            status_online: 'Online',
            status_offline: 'Offline',
            status_queue: 'Queue',
            status_syncing: 'Syncing...',
            sync_done: 'Data synced with server successfully.',
            processing: 'Processing...',

            // Dashboard
            kpi_income_today: "Today's Revenue",
            kpi_income_month: 'Monthly Revenue',
            kpi_tx_today: "Today's Transactions",
            kpi_low_stock: 'Low Stock',
            unit_nota: 'receipts',
            unit_produk: 'products',
            chart_title: 'Last 7 Days Revenue',
            chart_label: 'Revenue',
            low_stock_title: 'Low Stock Alerts',
            low_stock_empty: 'All product stocks are in good condition.',
            low_stock_min: 'Minimum',
            low_stock_left: 'Left',

            // Kasir
            search_product_kasir: 'Search product name or SKU...',
            all_categories: 'All Categories',
            empty_product_kasir: 'No matching products. Add products in the Products tab.',
            stock_label: 'Stock',
            cart_title: 'Shopping Cart',
            cart_clear: 'Clear',
            cart_empty: 'Tap a product on the left to add it to the cart.',
            price_label: 'Price',
            stock_used: 'Stock used',
            discount_label: 'Discount (Rp)',
            payment_method: 'Payment Method',
            method_tunai: 'Cash',
            method_qris: 'QRIS',
            method_transfer: 'Transfer',
            cash_received: 'Cash Received (Rp)',
            exact_cash: 'Exact',
            subtotal_label: 'Subtotal',
            total_pay: 'Total Due',
            change_label: 'Change',
            checkout_btn: 'Save & Complete Transaction',
            err_cart_empty: 'Shopping cart is empty.',
            err_qty_zero: 'Quantity for {name} must be greater than 0.',
            err_cash_less: 'Cash received is less than total due.',
            tx_saved_offline: 'Transaction saved offline & queued for sync.',
            tx_saved_ok: 'Transaction saved successfully.',

            // Produk / Kategori / Satuan
            tab_produk: 'Products',
            tab_kategori: 'Categories',
            tab_satuan: 'Units',
            title_produk: 'Product List',
            title_kategori: 'Master Categories',
            title_satuan: 'Master Units & Conversion',
            btn_add: 'Add',
            search_product: 'Search products...',
            no_category: 'Uncategorized',
            empty_produk: 'No products yet.',
            empty_kategori: 'No categories yet.',
            empty_satuan: 'No units yet.',
            unit_group: 'Group',
            unit_factor: 'Base Factor',

            // Riwayat
            history_title: 'Transaction History',
            search_history: 'Search receipt number or product name...',
            empty_history: 'No transactions yet.',

            // Modals
            modal_cat_add: 'Add Category',
            modal_cat_edit: 'Edit Category',
            cat_name_label: 'Category Name *',
            cat_desc_label: 'Description',
            cat_save_btn: 'Save Category',
            cat_saved: 'Category saved successfully.',
            err_cat_name: 'Category name is required.',

            modal_unit_add: 'Add Unit',
            modal_unit_edit: 'Edit Unit',
            unit_name_label: 'Unit Name *',
            unit_code_label: 'Code *',
            unit_group_label: 'Conversion Group *',
            unit_factor_label: 'Base Factor *',
            unit_factor_hint: 'Base factor relative to the smallest unit in the group (e.g., gram = 1, ons = 100, kg = 1000).',
            unit_save_btn: 'Save Unit',
            unit_saved: 'Unit saved successfully.',
            err_unit_name: 'Unit name is required.',
            err_unit_code: 'Unit code is required.',
            err_unit_factor: 'Base factor must be greater than 0.',

            modal_prod_add: 'Add Product',
            modal_prod_edit: 'Edit Product',
            prod_name_label: 'Product Name *',
            prod_cat_label: 'Category *',
            prod_cat_pick: '-- Select Category --',
            prod_unit_label: 'Base Unit *',
            prod_unit_pick: '-- Select Unit --',
            prod_price_label: 'Selling Price (per Base Unit) *',
            prod_cost_label: 'Cost Price',
            prod_stock_label: 'Stock (in Base Unit) *',
            prod_min_label: 'Minimum Stock',
            prod_sku_label: 'SKU / Code (Optional)',
            prod_save_btn: 'Save Product',
            prod_saved: 'Product saved successfully.',
            err_prod_name: 'Product name is required.',
            err_prod_cat: 'Product category is required.',
            err_prod_unit: 'Base unit is required.',
            err_prod_price: 'Selling price is required.',
            err_prod_stock: 'Stock is required.',

            confirm_del_title: 'Confirm Delete',
            confirm_del_msg: 'Are you sure you want to delete',
            btn_cancel: 'Cancel',
            btn_yes_del: 'Yes, Delete',
            data_deleted: 'Data deleted successfully.',

            receipt_title: 'Receipt Detail',
            receipt_method: 'Method',
            receipt_print_58: 'Print 58mm',
            receipt_print_80: 'Print 80mm',
            receipt_note_label: 'Receipt',
            receipt_pay: 'Paid',

            // Settings & About
            settings_title: 'App Settings',
            settings_lang_label: 'App Language',
            settings_logo_label: 'App Logo (PNG/JPG/WebP, max 2MB)',
            settings_logo_save: 'Save Logo',
            settings_logo_reset: 'Reset Default',
            settings_app_name: 'App / Store Name *',
            settings_app_sub: 'Subtitle / Tagline',
            settings_receipt_footer: 'Receipt Footer Note',
            settings_save_btn: 'Save Identity',
            settings_about_btn: 'About App',
            err_logo_pick: 'Please choose a logo image file first.',
            err_logo_upload: 'Failed to upload logo.',
            logo_updated: 'Logo updated successfully.',
            logo_reset_ok: 'Logo reset to default.',
            err_app_name: 'App name is required.',
            settings_saved_offline: 'Identity saved offline & queued for sync.',
            settings_saved_ok: 'App identity saved successfully.',

            about_title: 'About App',
            about_version: 'Version',
            about_desc: 'Lightweight Offline-First PWA Cashier application powered by IndexedDB (Dexie.js) local storage and MySQL database synchronization.',
            about_features_title: 'Key Features',
            about_feat_1: 'Automatic offline mode with MySQL sync queue.',
            about_feat_2: 'Automatic unit & price conversion (e.g. kg price sold in ons/gram).',
            about_feat_3: 'Automatic product stock deduction per transaction.',
            about_feat_4: 'Thermal receipt printing (58mm & 80mm) directly from browser.',
            about_tech_title: 'Tech Stack',
            about_tech_val: 'Native PHP (PDO MySQL), Vanilla JS, Dexie.js, Chart.js, Service Worker.'
        }
    };

    let currentLang = localStorage.getItem('kasir_lang') === 'en' ? 'en' : 'id';

    function setLang(lang) {
        currentLang = lang === 'en' ? 'en' : 'id';
        localStorage.setItem('kasir_lang', currentLang);
        document.documentElement.setAttribute('lang', currentLang);
    }

    function getLang() {
        return currentLang;
    }

    function t(key, params = null) {
        const pack = DICT[currentLang] || DICT.id;
        let text = pack[key] ?? DICT.id[key] ?? key;
        if (params && typeof params === 'object') {
            for (const [k, v] of Object.entries(params)) {
                text = text.replace(`{${k}}`, String(v));
            }
        }
        return text;
    }

    global.KasirI18n = { t, setLang, getLang };
})(window);
