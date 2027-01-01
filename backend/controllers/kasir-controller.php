<?php
declare(strict_types=1);

require_once __DIR__ . '/../validators/kasir-validator.php';
require_once __DIR__ . '/../services/master-service.php';
require_once __DIR__ . '/../services/transaksi-service.php';
require_once __DIR__ . '/../services/admin-service.php';
require_once __DIR__ . '/../services/auth-service.php';
require_once __DIR__ . '/../helpers/security.php';

function requireTenantAuth(): string
{
    $tenantId = (string) ($_SESSION['kasir_tenant_id'] ?? '');
    if ($tenantId === '') {
        jsonResponse(401, false, 'Silakan login terlebih dahulu.');
    }
    return $tenantId;
}

function requireFeatureEnabled(PDO $pdo, string $tenantId, string $kode): void
{
    if (!serviceIsFeatureEnabled($pdo, $tenantId, $kode)) {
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
                'app_version' => defined('APP_VERSION') ? APP_VERSION : '1.1.0',
            ]);

        case 'session':
            $hasTenant = !empty($_SESSION['kasir_tenant_id']);
            $hasAdmin = !empty($_SESSION['kasir_admin_auth']);
            if ($hasTenant) {
                jsonResponse(200, true, 'Sesi aktif.', [
                    'authenticated' => true,
                    'role' => 'tenant',
                    'app_version' => APP_VERSION,
                    'tenant' => [
                        'id' => (string) $_SESSION['kasir_tenant_id'],
                        'username' => (string) ($_SESSION['kasir_tenant_username'] ?? ''),
                        'nama_toko' => (string) ($_SESSION['kasir_tenant_nama_toko'] ?? ''),
                    ],
                    'admin_username' => $hasAdmin ? serviceGetAdminUsername($pdo) : null,
                ]);
            }
            if ($hasAdmin) {
                jsonResponse(200, true, 'Sesi admin aktif.', [
                    'authenticated' => true,
                    'role' => 'admin',
                    'app_version' => APP_VERSION,
                    'tenant' => null,
                    'admin_username' => serviceGetAdminUsername($pdo),
                ]);
            }
            jsonResponse(200, true, 'Belum login.', [
                'authenticated' => false,
                'role' => null,
                'app_version' => APP_VERSION,
                'tenant' => null,
                'admin_username' => null,
            ]);

        case 'login':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $username = trim((string) ($input['username'] ?? ''));
            $password = (string) ($input['password'] ?? '');
            $errors = [];
            if ($username === '') {
                $errors['username'] = ['Username wajib diisi.'];
            }
            if ($password === '') {
                $errors['password'] = ['Password wajib diisi.'];
            }
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                $res = serviceLogin($pdo, $username, $password);
                session_regenerate_id(true);
                unset($_SESSION['kasir_tenant_id'], $_SESSION['kasir_tenant_username'], $_SESSION['kasir_tenant_nama_toko'], $_SESSION['kasir_admin_auth'], $_SESSION['kasir_admin_username']);

                if ($res['role'] === 'admin') {
                    $_SESSION['kasir_admin_auth'] = true;
                    $_SESSION['kasir_admin_username'] = $res['admin_username'];
                    $_SESSION['kasir_auth_epoch'] = defined('AUTH_EPOCH') ? AUTH_EPOCH : 'mt-v2';
                    $rememberToken = issueRememberToken($pdo, null, $res['admin_username'], true);
                } else {
                    $t = $res['tenant'];
                    $_SESSION['kasir_tenant_id'] = $t['id'];
                    $_SESSION['kasir_tenant_username'] = $t['username'];
                    $_SESSION['kasir_tenant_nama_toko'] = $t['nama_toko'];
                    $_SESSION['kasir_auth_epoch'] = defined('AUTH_EPOCH') ? AUTH_EPOCH : 'mt-v2';
                    $rememberToken = issueRememberToken($pdo, $t['id'], $t['username'], false);
                }

                jsonResponse(200, true, 'Login berhasil.', [
                    'role' => $res['role'],
                    'tenant' => $res['tenant'],
                    'admin_username' => $res['admin_username'],
                    'remember_token' => $rememberToken,
                ]);
            } catch (RuntimeException $re) {
                jsonResponse(401, false, $re->getMessage(), null, ['username' => [$re->getMessage()]]);
            }

        case 'register':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $namaToko = trim((string) ($input['nama_toko'] ?? ''));
            $username = trim((string) ($input['username'] ?? ''));
            $password = (string) ($input['password'] ?? '');
            $errors = [];
            if ($namaToko === '') {
                $errors['nama_toko'] = ['Nama toko wajib diisi.'];
            }
            if ($username === '') {
                $errors['username'] = ['Username wajib diisi.'];
            }
            if ($password === '' || mb_strlen($password) < 4) {
                $errors['password'] = ['Password minimal 4 karakter.'];
            }
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                $tenant = serviceRegisterTenant($pdo, $username, $password, $namaToko);
                session_regenerate_id(true);
                unset($_SESSION['kasir_admin_auth'], $_SESSION['kasir_admin_username']);
                $_SESSION['kasir_tenant_id'] = $tenant['id'];
                $_SESSION['kasir_tenant_username'] = $tenant['username'];
                $_SESSION['kasir_tenant_nama_toko'] = $tenant['nama_toko'];
                $_SESSION['kasir_auth_epoch'] = defined('AUTH_EPOCH') ? AUTH_EPOCH : 'mt-v2';
                $rememberToken = issueRememberToken($pdo, $tenant['id'], $tenant['username'], false);

                jsonResponse(201, true, 'Pendaftaran berhasil.', [
                    'role' => 'tenant',
                    'tenant' => $tenant,
                    'remember_token' => $rememberToken,
                ]);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage(), null, ['username' => [$re->getMessage()]]);
            }

        case 'logout':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            revokeRememberToken($pdo);
            $_SESSION = [];
            session_destroy();
            jsonResponse(200, true, 'Berhasil keluar.');

        case 'update_account':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            $username = trim((string) ($input['username'] ?? ''));
            $newPass = isset($input['password']) ? (string) $input['password'] : '';
            $errors = [];
            if ($username === '') {
                $errors['username'] = ['Username wajib diisi.'];
            }
            if ($newPass !== '' && mb_strlen($newPass) < 4) {
                $errors['password'] = ['Password baru minimal 4 karakter.'];
            }
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                $updated = serviceUpdateTenantAccount($pdo, $tenantId, $username, $newPass !== '' ? $newPass : null);
                $_SESSION['kasir_tenant_username'] = $updated['username'];
                jsonResponse(200, true, 'Akun login berhasil diperbarui.', ['tenant' => $updated]);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage(), null, ['username' => [$re->getMessage()]]);
            }

        case 'bootstrap':
            $tenantId = requireTenantAuth();
            jsonResponse(200, true, 'Data berhasil dimuat.', serviceBootstrapData($pdo, $tenantId));

        case 'save_category':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            $isEditCat = !empty($input['id']) && repoFindKategoriById($pdo, $tenantId, (string) $input['id']) !== null;
            requireFeatureEnabled($pdo, $tenantId, $isEditCat ? 'category_edit' : 'category_create');
            $errors = validateKategoriInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            $saved = serviceSaveKategori($pdo, $tenantId, $input, $input['id'] ?? null);
            jsonResponse(200, true, 'Kategori berhasil disimpan.', $saved);

        case 'delete_category':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'category_delete');
            $id = trim((string) ($input['id'] ?? ''));
            if ($id === '') {
                jsonResponse(422, false, 'ID kategori wajib diisi.', null, ['id' => ['ID kategori wajib diisi.']]);
            }
            serviceDeleteKategori($pdo, $tenantId, $id);
            jsonResponse(200, true, 'Kategori berhasil dihapus.');

        case 'save_unit':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            $isEditUnit = !empty($input['id']) && repoFindSatuanById($pdo, $tenantId, (string) $input['id']) !== null;
            requireFeatureEnabled($pdo, $tenantId, $isEditUnit ? 'unit_edit' : 'unit_create');
            $errors = validateSatuanInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            $saved = serviceSaveSatuan($pdo, $tenantId, $input, $input['id'] ?? null);
            jsonResponse(200, true, 'Satuan berhasil disimpan.', $saved);

        case 'delete_unit':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'unit_delete');
            $id = trim((string) ($input['id'] ?? ''));
            if ($id === '') {
                jsonResponse(422, false, 'ID satuan wajib diisi.', null, ['id' => ['ID satuan wajib diisi.']]);
            }
            serviceDeleteSatuan($pdo, $tenantId, $id);
            jsonResponse(200, true, 'Satuan berhasil dihapus.');

        case 'save_product':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            $isEditProd = !empty($input['id']) && repoFindProdukById($pdo, $tenantId, (string) $input['id']) !== null;
            requireFeatureEnabled($pdo, $tenantId, $isEditProd ? 'product_edit' : 'product_create');
            $errors = validateProdukInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            $saved = serviceSaveProduk($pdo, $tenantId, $input, $input['id'] ?? null);
            jsonResponse(200, true, 'Produk berhasil disimpan.', $saved);

        case 'delete_product':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'product_delete');
            $id = trim((string) ($input['id'] ?? ''));
            if ($id === '') {
                jsonResponse(422, false, 'ID produk wajib diisi.', null, ['id' => ['ID produk wajib diisi.']]);
            }
            serviceDeleteProduk($pdo, $tenantId, $id);
            jsonResponse(200, true, 'Produk berhasil dihapus.');

        case 'add_stock':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'product_restock');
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
                $updated = serviceAddProdukStok($pdo, $tenantId, $id, (float) $qty);
                jsonResponse(200, true, 'Stok berhasil ditambahkan.', $updated);
            } catch (RuntimeException $re) {
                jsonResponse(404, false, $re->getMessage());
            }

        case 'create_transaction':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'transaction_create');
            $errors = validateTransaksiInput($input);
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                $tx = serviceCreateTransaksi($pdo, $tenantId, $input);
                jsonResponse(201, true, 'Transaksi berhasil disimpan.', $tx);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage());
            }

        case 'save_settings':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'settings_edit');
            $appName = trim((string) ($input['app_name'] ?? ''));
            if ($appName === '') {
                jsonResponse(422, false, 'Validasi gagal.', null, ['app_name' => ['Nama aplikasi wajib diisi.']]);
            }
            $settings = serviceSaveSettings($pdo, $tenantId, $input);
            jsonResponse(200, true, 'Pengaturan identitas berhasil disimpan.', $settings);

        case 'upload_logo':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'settings_edit');
            try {
                $settings = serviceUploadLogo($pdo, $tenantId, $_FILES['logo'] ?? []);
                jsonResponse(200, true, 'Logo aplikasi berhasil diperbarui.', $settings);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage());
            }

        case 'reset_logo':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            $tenantId = requireTenantAuth();
            requireFeatureEnabled($pdo, $tenantId, 'settings_edit');
            $settings = serviceResetLogo($pdo, $tenantId);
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
            $_SESSION['kasir_admin_username'] = serviceGetAdminUsername($pdo);
            $currentTenantId = (string) ($_SESSION['kasir_tenant_id'] ?? '');
            $tenants = serviceAdminListTenants($pdo);
            $features = $currentTenantId !== '' ? repoGetAllFiturKontrol($pdo, $currentTenantId) : [];
            $flags = $currentTenantId !== '' ? repoGetFiturFlagsMap($pdo, $currentTenantId) : [];
            jsonResponse(200, true, 'Login admin berhasil.', [
                'admin_username' => serviceGetAdminUsername($pdo),
                'tenants' => $tenants,
                'current_tenant_id' => $currentTenantId ?: null,
                'features' => $features,
                'feature_flags' => $flags,
            ]);

        case 'admin_logout':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            if (empty($_SESSION['kasir_tenant_id'])) {
                revokeRememberToken($pdo);
                $_SESSION = [];
                session_destroy();
            } else {
                unset($_SESSION['kasir_admin_auth'], $_SESSION['kasir_admin_username']);
            }
            jsonResponse(200, true, 'Berhasil keluar dari panel admin.');

        case 'admin_tenants':
            requireAdminAuth();
            jsonResponse(200, true, 'Daftar tenant dimuat.', [
                'admin_username' => serviceGetAdminUsername($pdo),
                'tenants' => serviceAdminListTenants($pdo),
            ]);

        case 'admin_get_features':
            requireAdminAuth();
            $targetTenantId = trim((string) ($_GET['tenant_id'] ?? $input['tenant_id'] ?? ($_SESSION['kasir_tenant_id'] ?? '')));
            if ($targetTenantId === '') {
                jsonResponse(422, false, 'Tenant wajib dipilih.');
            }
            jsonResponse(200, true, 'Daftar kontrol fitur dimuat.', [
                'tenant_id' => $targetTenantId,
                'features' => repoGetAllFiturKontrol($pdo, $targetTenantId),
                'feature_flags' => repoGetFiturFlagsMap($pdo, $targetTenantId),
            ]);

        case 'admin_save_features':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireAdminAuth();
            $targetTenantId = trim((string) ($input['tenant_id'] ?? ($_SESSION['kasir_tenant_id'] ?? '')));
            if ($targetTenantId === '') {
                jsonResponse(422, false, 'Tenant wajib dipilih.');
            }
            $flags = is_array($input['flags'] ?? null) ? $input['flags'] : [];
            $updated = serviceSaveFeatureFlags($pdo, $targetTenantId, $flags);
            jsonResponse(200, true, 'Kontrol fitur berhasil disimpan.', [
                'tenant_id' => $targetTenantId,
                'features' => repoGetAllFiturKontrol($pdo, $targetTenantId),
                'feature_flags' => $updated,
            ]);

        case 'admin_update_tenant':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireAdminAuth();
            $id = trim((string) ($input['id'] ?? ''));
            $username = trim((string) ($input['username'] ?? ''));
            $namaToko = trim((string) ($input['nama_toko'] ?? ''));
            $newPass = isset($input['password']) ? (string) $input['password'] : null;
            if ($id === '') {
                jsonResponse(422, false, 'ID tenant wajib diisi.');
            }
            try {
                $updated = serviceAdminUpdateTenant($pdo, $id, $username, $namaToko, $newPass);
                jsonResponse(200, true, 'Data tenant berhasil diperbarui.', $updated);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage(), null, ['username' => [$re->getMessage()]]);
            }

        case 'admin_delete_tenant':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireAdminAuth();
            $id = trim((string) ($input['id'] ?? ''));
            if ($id === '') {
                jsonResponse(422, false, 'ID tenant wajib diisi.');
            }
            try {
                serviceAdminDeleteTenant($pdo, $id);
                jsonResponse(200, true, 'Tenant berhasil dihapus.');
            } catch (RuntimeException $re) {
                jsonResponse(404, false, $re->getMessage());
            }

        case 'admin_change_password':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
            requireAdminAuth();
            $oldPass = (string) ($input['old_password'] ?? '');
            $newUsn = isset($input['new_username']) ? trim((string) $input['new_username']) : null;
            $newPass = isset($input['new_password']) ? (string) $input['new_password'] : '';
            $errors = [];
            if ($oldPass === '') {
                $errors['old_password'] = ['Password lama wajib diisi.'];
            }
            if (($newUsn === null || $newUsn === '') && $newPass === '') {
                $errors['new_password'] = ['Isi username baru atau password baru.'];
            }
            if ($newPass !== '' && mb_strlen($newPass) < 4) {
                $errors['new_password'] = ['Password baru minimal 4 karakter.'];
            }
            if (!empty($errors)) {
                jsonResponse(422, false, 'Validasi gagal.', null, $errors);
            }
            try {
                $res = serviceChangeAdminCredentials($pdo, $oldPass, $newUsn, $newPass !== '' ? $newPass : null);
                $_SESSION['kasir_admin_username'] = $res['admin_username'];
                jsonResponse(200, true, 'Akun admin berhasil diperbarui.', $res);
            } catch (RuntimeException $re) {
                jsonResponse(422, false, $re->getMessage(), null, ['old_password' => [$re->getMessage()]]);
            }

        default:
            jsonResponse(404, false, 'Aksi tidak ditemukan.');
    }
}
