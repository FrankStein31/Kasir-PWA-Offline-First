<?php
declare(strict_types=1);

require_once __DIR__ . '/../validators/kasir-validator.php';
require_once __DIR__ . '/../services/master-service.php';
require_once __DIR__ . '/../services/transaksi-service.php';
require_once __DIR__ . '/../services/admin-service.php';

function requireFeatureEnabled(PDO $pdo, string $kode): void
{
    if (!serviceIsFeatureEnabled($pdo, $kode)) {
        jsonResponse(403, false, 'Fitur ini dinonaktifkan.', [
            'feature_disabled' => true,
            'feature_code' => $kode,
        ]);
    }
}

function requireAdminAuth(): void
{
    if (empty($_SESSION['kasir_admin_auth'])) {
        jsonResponse(401, false, 'Silakan login sebagai admin terlebih dahulu.');
    }
}

function handleApiRequest(PDO $pdo, string $action, string $method, array $input): never
{
    switch ($action) {
        case 'ping':
            jsonResponse(200, true, 'Server siap.', [
                'time' => date('c'),
                'app_version' => defined('APP_VERSION') ? APP_VERSION : '1.0.7',
            ]);

        case 'bootstrap':
            jsonResponse(200, true, 'Data berhasil dimuat.', serviceBootstrapData($pdo));

        case 'save_category':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $isEditCat = !empty($input['id']) && repoFindKategoriById($pdo, (string) $input['id']) !== null;
            requireFeatureEnabled($pdo, $isEditCat ? 'category_edit' : 'category_create');
            $errors = validateKategoriInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            $saved = serviceSaveKategori($pdo, $input, $input['id'] ?? null);
            jsonResponse(200, true, 'Kategori berhasil disimpan.', $saved);

        case 'delete_category':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'category_delete');
            $id = trim((string) ($input['id'] ?? ''));
            if ($id === '') {
                jsonResponse(422, false, 'ID kategori wajib diisi.', null, ['id' => ['ID kategori wajib diisi.']]);
            }
            serviceDeleteKategori($pdo, $id);
            jsonResponse(200, true, 'Kategori berhasil dihapus.');

        case 'save_unit':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $isEditUnit = !empty($input['id']) && repoFindSatuanById($pdo, (string) $input['id']) !== null;
            requireFeatureEnabled($pdo, $isEditUnit ? 'unit_edit' : 'unit_create');
            $errors = validateSatuanInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            $saved = serviceSaveSatuan($pdo, $input, $input['id'] ?? null);
            jsonResponse(200, true, 'Satuan berhasil disimpan.', $saved);

        case 'delete_unit':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'unit_delete');
            $id = trim((string) ($input['id'] ?? ''));
            if ($id === '') {
                jsonResponse(422, false, 'ID satuan wajib diisi.', null, ['id' => ['ID satuan wajib diisi.']]);
            }
            serviceDeleteSatuan($pdo, $id);
            jsonResponse(200, true, 'Satuan berhasil dihapus.');

        case 'save_product':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $isEditProd = !empty($input['id']) && repoFindProdukById($pdo, (string) $input['id']) !== null;
            requireFeatureEnabled($pdo, $isEditProd ? 'product_edit' : 'product_create');
            $errors = validateProdukInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            $saved = serviceSaveProduk($pdo, $input, $input['id'] ?? null);
            jsonResponse(200, true, 'Produk berhasil disimpan.', $saved);

        case 'delete_product':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'product_delete');
            $id = trim((string) ($input['id'] ?? ''));
            if ($id === '') {
                jsonResponse(422, false, 'ID produk wajib diisi.', null, ['id' => ['ID produk wajib diisi.']]);
            }
            serviceDeleteProduk($pdo, $id);
            jsonResponse(200, true, 'Produk berhasil dihapus.');

        case 'add_stock':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'product_restock');
            $id = trim((string) ($input['id'] ?? ''));
            $qty = $input['qty_tambah'] ?? null;
            $errors = [];
            if ($id === '') {
                $errors['id'] = ['ID produk wajib diisi.'];
            }
            if ($qty === null || $qty === '' || !is_numeric($qty) || (float) $qty <= 0) {
                $errors['qty_tambah'] = ['Jumlah tambah stok harus lebih dari 0.'];
            }
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                $updated = serviceAddProdukStok($pdo, $id, (float) $qty);
                jsonResponse(200, true, 'Stok berhasil ditambahkan.', $updated);
            } catch (RuntimeException $re) {
                jsonResponse(404, false, $re->getMessage());
            }

        case 'create_transaction':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'transaction_create');
            $errors = validateTransaksiInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                $tx = serviceCreateTransaksi($pdo, $input);
                jsonResponse(201, true, 'Transaksi berhasil disimpan.', $tx);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage());
            }

        case 'save_settings':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'settings_edit');
            $appName = trim((string) ($input['app_name'] ?? ''));
            if ($appName === '') {
                jsonResponse(422, false, 'Validasi gagal.', null, ['app_name' => ['Nama aplikasi wajib diisi.']]);
            }
            $settings = serviceSaveSettings($pdo, $input);
            jsonResponse(200, true, 'Pengaturan identitas berhasil disimpan.', $settings);

        case 'upload_logo':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'settings_edit');
            try {
                $settings = serviceUploadLogo($pdo, $_FILES['logo'] ?? []);
                jsonResponse(200, true, 'Logo aplikasi berhasil diperbarui.', $settings);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage());
            }

        case 'reset_logo':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireFeatureEnabled($pdo, 'settings_edit');
            $settings = serviceResetLogo($pdo);
            jsonResponse(200, true, 'Logo dikembalikan ke default.', $settings);

        case 'admin_login':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $password = (string) ($input['password'] ?? '');
            if ($password === '') {
                jsonResponse(422, false, 'Password admin wajib diisi.', null, ['password' => ['Password admin wajib diisi.']]);
            }
            if (!serviceVerifyAdminPassword($pdo, $password)) {
                jsonResponse(401, false, 'Password admin salah.', null, ['password' => ['Password admin salah.']]);
            }
            $_SESSION['kasir_admin_auth'] = true;
            jsonResponse(200, true, 'Login admin berhasil.', [
                'features' => repoGetAllFiturKontrol($pdo),
                'feature_flags' => repoGetFiturFlagsMap($pdo),
            ]);

        case 'admin_logout':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            unset($_SESSION['kasir_admin_auth']);
            jsonResponse(200, true, 'Berhasil keluar dari panel admin.');

        case 'admin_get_features':
            requireAdminAuth();
            jsonResponse(200, true, 'Daftar kontrol fitur dimuat.', [
                'features' => repoGetAllFiturKontrol($pdo),
                'feature_flags' => repoGetFiturFlagsMap($pdo),
            ]);

        case 'admin_save_features':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireAdminAuth();
            $flags = is_array($input['flags'] ?? null) ? $input['flags'] : [];
            $updated = serviceSaveFeatureFlags($pdo, $flags);
            jsonResponse(200, true, 'Kontrol fitur berhasil disimpan.', [
                'features' => repoGetAllFiturKontrol($pdo),
                'feature_flags' => $updated,
            ]);

        case 'admin_change_password':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireAdminAuth();
            $oldPass = (string) ($input['old_password'] ?? '');
            $newPass = (string) ($input['new_password'] ?? '');
            $errors = [];
            if ($oldPass === '') {
                $errors['old_password'] = ['Password lama wajib diisi.'];
            }
            if ($newPass === '' || mb_strlen($newPass) < 4) {
                $errors['new_password'] = ['Password baru minimal 4 karakter.'];
            }
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                serviceChangeAdminPassword($pdo, $oldPass, $newPass);
                jsonResponse(200, true, 'Password admin berhasil diperbarui.');
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage(), null, ['old_password' => [$re->getMessage()]]);
            }

        default:
            jsonResponse(404, false, 'Aksi tidak ditemukan.');
    }
}
