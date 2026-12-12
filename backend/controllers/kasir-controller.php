<?php
declare(strict_types=1);

require_once __DIR__ . '/../validators/kasir-validator.php';
require_once __DIR__ . '/../services/master-service.php';
require_once __DIR__ . '/../services/transaksi-service.php';

function handleApiRequest(PDO $pdo, string $action, string $method, array $input): never
{
    switch ($action) {
        case 'ping':
            jsonResponse(200, true, 'Server siap.', [
                'time' => date('c'),
                'app_version' => defined('APP_VERSION') ? APP_VERSION : '1.0.4',
            ]);

        case 'bootstrap':
            jsonResponse(200, true, 'Data berhasil dimuat.', serviceBootstrapData($pdo));

        case 'save_category':
            if ($method !== 'POST') {
                jsonResponse(405, false, 'Metode tidak diizinkan.');
            }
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
            $settings = serviceResetLogo($pdo);
            jsonResponse(200, true, 'Logo dikembalikan ke default.', $settings);

        default:
            jsonResponse(404, false, 'Aksi tidak ditemukan.');
    }
}
