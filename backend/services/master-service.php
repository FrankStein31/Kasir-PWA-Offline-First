<?php
declare(strict_types=1);

require_once __DIR__ . '/../repositories/kategori-repository.php';
require_once __DIR__ . '/../repositories/satuan-repository.php';
require_once __DIR__ . '/../repositories/produk-repository.php';
require_once __DIR__ . '/../repositories/transaksi-repository.php';
require_once __DIR__ . '/../repositories/pengaturan-repository.php';
require_once __DIR__ . '/../repositories/admin-repository.php';

function serviceBootstrapData(PDO $pdo, string $tenantId): array
{
    return [
        'app_version' => defined('APP_VERSION') ? APP_VERSION : '1.1.0',
        'categories' => repoFindAllKategori($pdo, $tenantId),
        'units' => repoFindAllSatuan($pdo, $tenantId),
        'products' => repoFindAllProduk($pdo, $tenantId),
        'transactions' => repoFindRecentTransaksi($pdo, $tenantId, 150),
        'settings' => repoGetAllPengaturan($pdo, $tenantId),
        'feature_flags' => repoGetFiturFlagsMap($pdo, $tenantId),
    ];
}

function serviceSaveKategori(PDO $pdo, string $tenantId, array $input, ?string $id = null): array
{
    $now = date('Y-m-d H:i:s');
    $payload = [
        'id' => $id ?: ($input['id'] ?? generateUlid()),
        'nama' => trim((string) $input['nama']),
        'keterangan' => isset($input['keterangan']) && trim((string) $input['keterangan']) !== ''
            ? trim((string) $input['keterangan'])
            : null,
        'now' => $now,
    ];

    if ($id !== null && repoFindKategoriById($pdo, $tenantId, $id) !== null) {
        repoUpdateKategori($pdo, $tenantId, $id, $payload);
    } else {
        $existing = repoFindKategoriById($pdo, $tenantId, $payload['id']);
        if ($existing !== null) {
            repoUpdateKategori($pdo, $tenantId, $payload['id'], $payload);
        } else {
            repoCreateKategori($pdo, $tenantId, $payload);
        }
    }

    return repoFindKategoriById($pdo, $tenantId, $payload['id']) ?? $payload;
}

function serviceDeleteKategori(PDO $pdo, string $tenantId, string $id): void
{
    repoDeleteKategori($pdo, $tenantId, $id, date('Y-m-d H:i:s'));
}

function serviceSaveSatuan(PDO $pdo, string $tenantId, array $input, ?string $id = null): array
{
    $now = date('Y-m-d H:i:s');
    $payload = [
        'id' => $id ?: ($input['id'] ?? generateUlid()),
        'nama' => trim((string) $input['nama']),
        'kode' => trim((string) $input['kode']),
        'grup' => trim((string) $input['grup']),
        'faktor_dasar' => (float) $input['faktor_dasar'],
        'now' => $now,
    ];

    if ($id !== null && repoFindSatuanById($pdo, $tenantId, $id) !== null) {
        repoUpdateSatuan($pdo, $tenantId, $id, $payload);
    } else {
        $existing = repoFindSatuanById($pdo, $tenantId, $payload['id']);
        if ($existing !== null) {
            repoUpdateSatuan($pdo, $tenantId, $payload['id'], $payload);
        } else {
            repoCreateSatuan($pdo, $tenantId, $payload);
        }
    }

    return repoFindSatuanById($pdo, $tenantId, $payload['id']) ?? $payload;
}

function serviceDeleteSatuan(PDO $pdo, string $tenantId, string $id): void
{
    repoDeleteSatuan($pdo, $tenantId, $id, date('Y-m-d H:i:s'));
}

function serviceSaveProduk(PDO $pdo, string $tenantId, array $input, ?string $id = null): array
{
    $now = date('Y-m-d H:i:s');
    $payload = [
        'id' => $id ?: ($input['id'] ?? generateUlid()),
        'kategori_id' => trim((string) $input['kategori_id']),
        'satuan_dasar_id' => trim((string) $input['satuan_dasar_id']),
        'kode' => isset($input['kode']) && trim((string) $input['kode']) !== '' ? trim((string) $input['kode']) : null,
        'nama' => trim((string) $input['nama']),
        'harga_jual' => (float) $input['harga_jual'],
        'harga_modal' => isset($input['harga_modal']) && $input['harga_modal'] !== '' ? (float) $input['harga_modal'] : 0,
        'stok' => (float) $input['stok'],
        'stok_minimum' => isset($input['stok_minimum']) && $input['stok_minimum'] !== '' ? (float) $input['stok_minimum'] : 0,
        'aktif' => isset($input['aktif']) ? (int) (bool) $input['aktif'] : 1,
        'now' => $now,
    ];

    if ($id !== null && repoFindProdukById($pdo, $tenantId, $id) !== null) {
        repoUpdateProduk($pdo, $tenantId, $id, $payload);
    } else {
        $existing = repoFindProdukById($pdo, $tenantId, $payload['id']);
        if ($existing !== null) {
            repoUpdateProduk($pdo, $tenantId, $payload['id'], $payload);
        } else {
            repoCreateProduk($pdo, $tenantId, $payload);
        }
    }

    return repoFindProdukById($pdo, $tenantId, $payload['id']) ?? $payload;
}

function serviceDeleteProduk(PDO $pdo, string $tenantId, string $id): void
{
    repoDeleteProduk($pdo, $tenantId, $id, date('Y-m-d H:i:s'));
}

function serviceAddProdukStok(PDO $pdo, string $tenantId, string $id, float $qtyTambah): array
{
    $produk = repoFindProdukById($pdo, $tenantId, $id);
    if ($produk === null) {
        throw new RuntimeException('Produk tidak ditemukan.');
    }
    repoAddProdukStok($pdo, $tenantId, $id, $qtyTambah, date('Y-m-d H:i:s'));
    return repoFindProdukById($pdo, $tenantId, $id) ?? $produk;
}

function serviceSaveSettings(PDO $pdo, string $tenantId, array $input): array
{
    $now = date('Y-m-d H:i:s');
    $allowedKeys = ['app_name', 'app_subtitle', 'receipt_footer'];
    foreach ($allowedKeys as $key) {
        if (array_key_exists($key, $input)) {
            $val = trim((string) $input[$key]);
            if ($key === 'app_name' && $val === '') {
                $val = 'Kasir Heidy';
            }
            repoSavePengaturan($pdo, $tenantId, $key, $val, $now);
        }
    }
    return repoGetAllPengaturan($pdo, $tenantId);
}

function serviceUploadLogo(PDO $pdo, string $tenantId, array $file): array
{
    if (empty($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new RuntimeException('File logo gagal diunggah.');
    }
    if (($file['size'] ?? 0) > 2 * 1024 * 1024) {
        throw new RuntimeException('Ukuran logo maksimal 2 MB.');
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);
    $extMap = [
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/webp' => 'webp',
    ];
    if (!isset($extMap[$mime])) {
        throw new RuntimeException('Format logo harus PNG, JPG, atau WebP.');
    }

    $rootDir = dirname(__DIR__, 2);
    $customDir = $rootDir . '/icons/custom/' . $tenantId;
    if (!is_dir($customDir) && !mkdir($customDir, 0755, true) && !is_dir($customDir)) {
        throw new RuntimeException('Gagal membuat direktori penyimpanan logo.');
    }

    $current = repoGetAllPengaturan($pdo, $tenantId);
    $oldLogo = $current['app_logo_url'] ?? '';
    if (str_starts_with($oldLogo, 'icons/custom/' . $tenantId . '/')) {
        $oldPath = $rootDir . '/' . strtok($oldLogo, '?');
        if (is_file($oldPath)) {
            @unlink($oldPath);
        }
    }

    $filename = 'logo_' . bin2hex(random_bytes(12)) . '.' . $extMap[$mime];
    $destPath = $customDir . '/' . $filename;
    if (!move_uploaded_file($file['tmp_name'], $destPath)) {
        throw new RuntimeException('Gagal menyimpan file logo.');
    }

    $relativeUrl = 'icons/custom/' . $tenantId . '/' . $filename;
    repoSavePengaturan($pdo, $tenantId, 'app_logo_url', $relativeUrl, date('Y-m-d H:i:s'));

    return repoGetAllPengaturan($pdo, $tenantId);
}

function serviceResetLogo(PDO $pdo, string $tenantId): array
{
    $rootDir = dirname(__DIR__, 2);
    $current = repoGetAllPengaturan($pdo, $tenantId);
    $oldLogo = $current['app_logo_url'] ?? '';
    if (str_starts_with($oldLogo, 'icons/custom/' . $tenantId . '/')) {
        $oldPath = $rootDir . '/' . strtok($oldLogo, '?');
        if (is_file($oldPath)) {
            @unlink($oldPath);
        }
    }

    repoSavePengaturan($pdo, $tenantId, 'app_logo_url', 'icons/icon.png', date('Y-m-d H:i:s'));
    return repoGetAllPengaturan($pdo, $tenantId);
}
