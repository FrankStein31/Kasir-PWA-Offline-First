<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
require_once dirname(__DIR__) . '/backend/helpers/ulid.php';
require_once dirname(__DIR__) . '/backend/helpers/security.php';

$pdo = getDbConnection();
$files = glob(__DIR__ . '/migrations/*.sql');
sort($files);

foreach ($files as $file) {
    $sql = file_get_contents($file);
    if ($sql === false) {
        fwrite(STDERR, "Gagal membaca: {$file}\n");
        exit(1);
    }
    $pdo->exec($sql);
    echo "Migrasi selesai: " . basename($file) . "\n";
}

// ---------------------------------------------------------------------------
// Migrasi Multi-Tenant Non-Destruktif & Idempoten (MySQL 8 + MariaDB)
// ---------------------------------------------------------------------------
function columnExists(PDO $pdo, string $table, string $column): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c'
    );
    $stmt->execute([':t' => $table, ':c' => $column]);
    return (int) $stmt->fetchColumn() > 0;
}

function indexExists(PDO $pdo, string $table, string $index): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND INDEX_NAME = :i'
    );
    $stmt->execute([':t' => $table, ':i' => $index]);
    return (int) $stmt->fetchColumn() > 0;
}

$tenantColumns = [
    ['table' => 'kasir_kategori_datas',       'col' => 'kkd_tenant_id', 'idx' => 'idx_kkd_tenant'],
    ['table' => 'kasir_satuan_datas',         'col' => 'ksd_tenant_id', 'idx' => 'idx_ksd_tenant'],
    ['table' => 'kasir_produk_datas',         'col' => 'kpd_tenant_id', 'idx' => 'idx_kpd_tenant'],
    ['table' => 'kasir_transaksi_datas',      'col' => 'ktd_tenant_id', 'idx' => 'idx_ktd_tenant'],
    ['table' => 'kasir_pengaturan_datas',     'col' => 'kpg_tenant_id', 'idx' => 'idx_kpg_tenant'],
    ['table' => 'kasir_fitur_kontrol_datas',  'col' => 'kfk_tenant_id', 'idx' => 'idx_kfk_tenant'],
];

foreach ($tenantColumns as $tc) {
    if (!columnExists($pdo, $tc['table'], $tc['col'])) {
        $pdo->exec("ALTER TABLE `{$tc['table']}` ADD COLUMN `{$tc['col']}` CHAR(26) NULL AFTER `id`");
        echo "Kolom ditambahkan: {$tc['table']}.{$tc['col']}\n";
    }
    if (!indexExists($pdo, $tc['table'], $tc['idx'])) {
        $pdo->exec("ALTER TABLE `{$tc['table']}` ADD INDEX `{$tc['idx']}` (`{$tc['col']}`)");
    }
}

// Perbarui unique index pada pengaturan & fitur kontrol agar unik per (tenant_id, kunci/kode)
if (indexExists($pdo, 'kasir_pengaturan_datas', 'uq_kpg_kunci')) {
    $pdo->exec('ALTER TABLE `kasir_pengaturan_datas` DROP INDEX `uq_kpg_kunci`');
}
if (!indexExists($pdo, 'kasir_pengaturan_datas', 'uq_kpg_tenant_kunci')) {
    $pdo->exec('ALTER TABLE `kasir_pengaturan_datas` ADD UNIQUE INDEX `uq_kpg_tenant_kunci` (`kpg_tenant_id`, `kpg_kunci`)');
}

if (indexExists($pdo, 'kasir_fitur_kontrol_datas', 'uq_kfk_kode')) {
    $pdo->exec('ALTER TABLE `kasir_fitur_kontrol_datas` DROP INDEX `uq_kfk_kode`');
}
if (!indexExists($pdo, 'kasir_fitur_kontrol_datas', 'uq_kfk_tenant_kode')) {
    $pdo->exec('ALTER TABLE `kasir_fitur_kontrol_datas` ADD UNIQUE INDEX `uq_kfk_tenant_kode` (`kfk_tenant_id`, `kfk_kode`)');
}

// Buat tenant default 'kasir_heidy' (pw: 123456) jika belum ada
$defaultTenantId = '01J00000000000000000000000';
$now = date('Y-m-d H:i:s');

$chk = $pdo->prepare('SELECT id FROM kasir_tenant_datas WHERE ktn_username = :usn LIMIT 1');
$chk->execute([':usn' => 'kasir_heidy']);
$existingTenantId = $chk->fetchColumn();

if ($existingTenantId) {
    $defaultTenantId = (string) $existingTenantId;
} else {
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_tenant_datas
            (id, ktn_username, ktn_nama_toko, ktn_password_hash, ktn_password_enc, ktn_aktif, ktn_created_at, ktn_updated_at, ktn_deleted_at)
         VALUES
            (:id, :usn, :toko, :hash, :enc, 1, :now1, :now2, NULL)'
    );
    $stmt->execute([
        ':id' => $defaultTenantId,
        ':usn' => 'kasir_heidy',
        ':toko' => 'Kasir Heidy',
        ':hash' => password_hash('123456', PASSWORD_BCRYPT),
        ':enc' => vaultEncrypt('123456'),
        ':now1' => $now,
        ':now2' => $now,
    ]);
    echo "Tenant default dibuat: kasir_heidy (ID: {$defaultTenantId})\n";
}

// Pindahkan seluruh data existing yang belum punya tenant_id ke tenant 'kasir_heidy' (non-destruktif)
foreach ($tenantColumns as $tc) {
    $upd = $pdo->prepare("UPDATE `{$tc['table']}` SET `{$tc['col']}` = :tid WHERE `{$tc['col']}` IS NULL");
    $upd->execute([':tid' => $defaultTenantId]);
    $count = $upd->rowCount();
    if ($count > 0) {
        echo "Backfill {$tc['table']}: {$count} baris -> tenant kasir_heidy\n";
    }
}

echo "Migrasi multi-tenant selesai.\n";
