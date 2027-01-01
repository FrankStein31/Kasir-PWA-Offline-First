<?php
declare(strict_types=1);

require_once __DIR__ . '/admin-repository.php';

function repoFindAllTenants(PDO $pdo): array
{
    $stmt = $pdo->query(
        'SELECT t.id,
                t.ktn_username AS username,
                t.ktn_nama_toko AS nama_toko,
                t.ktn_password_enc AS password_enc,
                COALESCE(t.ktn_aktif, 1) AS aktif,
                t.ktn_created_at AS created_at,
                t.ktn_updated_at AS updated_at,
                (SELECT COUNT(*) FROM kasir_produk_datas p WHERE p.kpd_tenant_id = t.id AND p.kpd_deleted_at IS NULL) AS produk_count,
                (SELECT COUNT(*) FROM kasir_transaksi_datas tx WHERE tx.ktd_tenant_id = t.id) AS transaksi_count,
                (SELECT COUNT(*) FROM kasir_fitur_kontrol_datas f WHERE f.kfk_tenant_id = t.id AND COALESCE(f.kfk_aktif, 1) = 1) AS fitur_aktif_count,
                (SELECT COUNT(*) FROM kasir_fitur_kontrol_datas f WHERE f.kfk_tenant_id = t.id) AS fitur_total_count
         FROM kasir_tenant_datas t
         WHERE t.ktn_deleted_at IS NULL
         ORDER BY t.ktn_created_at ASC'
    );
    return $stmt->fetchAll();
}

function repoFindTenantById(PDO $pdo, string $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, ktn_username AS username, ktn_nama_toko AS nama_toko,
                ktn_password_hash AS password_hash, ktn_password_enc AS password_enc,
                COALESCE(ktn_aktif, 1) AS aktif,
                ktn_created_at AS created_at, ktn_updated_at AS updated_at
         FROM kasir_tenant_datas
         WHERE id = :id AND ktn_deleted_at IS NULL
         LIMIT 1'
    );
    $stmt->execute([':id' => $id]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function repoFindTenantByUsername(PDO $pdo, string $username): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, ktn_username AS username, ktn_nama_toko AS nama_toko,
                ktn_password_hash AS password_hash, ktn_password_enc AS password_enc,
                COALESCE(ktn_aktif, 1) AS aktif,
                ktn_created_at AS created_at, ktn_updated_at AS updated_at
         FROM kasir_tenant_datas
         WHERE LOWER(ktn_username) = LOWER(:usn) AND ktn_deleted_at IS NULL
         LIMIT 1'
    );
    $stmt->execute([':usn' => $username]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function repoCreateTenant(PDO $pdo, array $data): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_tenant_datas
            (id, ktn_username, ktn_nama_toko, ktn_password_hash, ktn_password_enc, ktn_aktif, ktn_created_at, ktn_updated_at, ktn_deleted_at)
         VALUES
            (:id, :username, :nama_toko, :password_hash, :password_enc, :aktif, :created_at, :updated_at, NULL)'
    );
    $stmt->execute([
        ':id' => $data['id'],
        ':username' => $data['username'],
        ':nama_toko' => $data['nama_toko'],
        ':password_hash' => $data['password_hash'],
        ':password_enc' => $data['password_enc'],
        ':aktif' => $data['aktif'] ?? 1,
        ':created_at' => $data['now'],
        ':updated_at' => $data['now'],
    ]);
}

function repoUpdateTenant(PDO $pdo, string $id, array $data): void
{
    $fields = [
        'ktn_username = :username',
        'ktn_nama_toko = :nama_toko',
        'ktn_updated_at = :updated_at',
    ];
    $params = [
        ':id' => $id,
        ':username' => $data['username'],
        ':nama_toko' => $data['nama_toko'],
        ':updated_at' => $data['now'],
    ];

    if (array_key_exists('password_hash', $data) && $data['password_hash'] !== null && $data['password_hash'] !== '') {
        $fields[] = 'ktn_password_hash = :password_hash';
        $params[':password_hash'] = $data['password_hash'];
    }
    if (array_key_exists('password_enc', $data) && $data['password_enc'] !== null && $data['password_enc'] !== '') {
        $fields[] = 'ktn_password_enc = :password_enc';
        $params[':password_enc'] = $data['password_enc'];
    }

    $sql = 'UPDATE kasir_tenant_datas SET ' . implode(', ', $fields) . ' WHERE id = :id AND ktn_deleted_at IS NULL';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
}

function repoDeleteDirectoryRecursive(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    $items = @scandir($dir);
    if ($items === false) {
        return;
    }
    foreach ($items as $item) {
        if ($item === '.' || $item === '..') {
            continue;
        }
        $path = $dir . '/' . $item;
        if (is_dir($path)) {
            repoDeleteDirectoryRecursive($path);
        } else {
            @unlink($path);
        }
    }
    @rmdir($dir);
}

function repoDeleteTenant(PDO $pdo, string $id): void
{
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('DELETE FROM kasir_remember_token_datas WHERE krt_tenant_id = :tid');
        $stmt->execute([':tid' => $id]);

        $stmt = $pdo->prepare('DELETE FROM kasir_fitur_kontrol_datas WHERE kfk_tenant_id = :tid');
        $stmt->execute([':tid' => $id]);

        $stmt = $pdo->prepare('DELETE FROM kasir_pengaturan_datas WHERE kpg_tenant_id = :tid');
        $stmt->execute([':tid' => $id]);

        // Hapus detail transaksi milik tenant sebelum header transaksi
        $stmt = $pdo->prepare(
            'DELETE td FROM kasir_transaksi_detail_datas td
             INNER JOIN kasir_transaksi_datas tx ON tx.id = td.ktdd_transaksi_id
             WHERE tx.ktd_tenant_id = :tid'
        );
        $stmt->execute([':tid' => $id]);

        $stmt = $pdo->prepare('DELETE FROM kasir_transaksi_datas WHERE ktd_tenant_id = :tid');
        $stmt->execute([':tid' => $id]);

        $stmt = $pdo->prepare('DELETE FROM kasir_produk_datas WHERE kpd_tenant_id = :tid');
        $stmt->execute([':tid' => $id]);

        $stmt = $pdo->prepare('DELETE FROM kasir_satuan_datas WHERE ksd_tenant_id = :tid');
        $stmt->execute([':tid' => $id]);

        $stmt = $pdo->prepare('DELETE FROM kasir_kategori_datas WHERE kkd_tenant_id = :tid');
        $stmt->execute([':tid' => $id]);

        $stmt = $pdo->prepare('DELETE FROM kasir_tenant_datas WHERE id = :tid');
        $stmt->execute([':tid' => $id]);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    // Bersihkan direktori logo kustom tenant jika ada
    $tenantLogoDir = dirname(__DIR__, 2) . '/icons/custom/' . $id;
    repoDeleteDirectoryRecursive($tenantLogoDir);
}

function repoSeedDefaultTenantData(PDO $pdo, string $tenantId, string $namaToko, string $now): void
{
    // 1. Seed 3 kategori awal
    $categories = [
        ['nama' => 'Sembako', 'keterangan' => 'Kebutuhan pokok harian'],
        ['nama' => 'Sayur & Bumbu', 'keterangan' => 'Bumbu dapur & bahan segar'],
        ['nama' => 'Minuman & Kemasan', 'keterangan' => 'Minuman & produk kemasan'],
    ];
    $catStmt = $pdo->prepare(
        'INSERT INTO kasir_kategori_datas (id, kkd_tenant_id, kkd_nama, kkd_keterangan, kkd_created_at, kkd_updated_at, kkd_deleted_at)
         VALUES (:id, :tid, :nama, :ket, :now1, :now2, NULL)'
    );
    foreach ($categories as $c) {
        $catStmt->execute([
            ':id' => generateUlid(),
            ':tid' => $tenantId,
            ':nama' => $c['nama'],
            ':ket' => $c['keterangan'],
            ':now1' => $now,
            ':now2' => $now,
        ]);
    }

    // 2. Seed 8 satuan konversi standar
    $units = [
        ['nama' => 'Gram',      'kode' => 'gr',   'grup' => 'berat',  'faktor' => 1],
        ['nama' => 'Ons',       'kode' => 'ons',  'grup' => 'berat',  'faktor' => 100],
        ['nama' => 'Kilogram',  'kode' => 'kg',   'grup' => 'berat',  'faktor' => 1000],
        ['nama' => 'Pcs',       'kode' => 'pcs',  'grup' => 'jumlah', 'faktor' => 1],
        ['nama' => 'Lusin',     'kode' => 'lsn',  'grup' => 'jumlah', 'faktor' => 12],
        ['nama' => 'Kodi',      'kode' => 'kodi', 'grup' => 'jumlah', 'faktor' => 20],
        ['nama' => 'Mililiter', 'kode' => 'ml',   'grup' => 'volume', 'faktor' => 1],
        ['nama' => 'Liter',     'kode' => 'L',    'grup' => 'volume', 'faktor' => 1000],
    ];
    $unitStmt = $pdo->prepare(
        'INSERT INTO kasir_satuan_datas (id, ksd_tenant_id, ksd_nama, ksd_kode, ksd_grup, ksd_faktor_dasar, ksd_created_at, ksd_updated_at, ksd_deleted_at)
         VALUES (:id, :tid, :nama, :kode, :grup, :faktor, :now1, :now2, NULL)'
    );
    foreach ($units as $u) {
        $unitStmt->execute([
            ':id' => generateUlid(),
            ':tid' => $tenantId,
            ':nama' => $u['nama'],
            ':kode' => $u['kode'],
            ':grup' => $u['grup'],
            ':faktor' => $u['faktor'],
            ':now1' => $now,
            ':now2' => $now,
        ]);
    }

    // 3. Seed pengaturan identitas toko awal
    $settings = [
        'app_name' => $namaToko,
        'app_subtitle' => 'Aplikasi Kasir Offline-First',
        'app_logo_url' => 'icons/icon.png',
        'receipt_footer' => 'Terima kasih telah berbelanja',
    ];
    $setStmt = $pdo->prepare(
        'INSERT INTO kasir_pengaturan_datas (id, kpg_tenant_id, kpg_kunci, kpg_nilai, kpg_created_at, kpg_updated_at)
         VALUES (:id, :tid, :kunci, :nilai, :now1, :now2)
         ON DUPLICATE KEY UPDATE kpg_nilai = VALUES(kpg_nilai), kpg_updated_at = VALUES(kpg_updated_at)'
    );
    foreach ($settings as $k => $v) {
        $setStmt->execute([
            ':id' => generateUlid(),
            ':tid' => $tenantId,
            ':kunci' => $k,
            ':nilai' => $v,
            ':now1' => $now,
            ':now2' => $now,
        ]);
    }

    // 4. Seed 13 kontrol fitur aktif (1) khusus tenant baru
    repoEnsureTenantFiturKontrol($pdo, $tenantId);
}
