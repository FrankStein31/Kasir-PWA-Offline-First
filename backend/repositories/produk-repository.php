<?php
declare(strict_types=1);

function repoFindAllProduk(PDO $pdo, string $tenantId): array
{
    $stmt = $pdo->prepare(
        'SELECT p.id, p.kpd_kategori_id AS kategori_id, p.kpd_satuan_dasar_id AS satuan_dasar_id,
                p.kpd_kode AS kode, p.kpd_nama AS nama,
                CAST(p.kpd_harga_jual AS DOUBLE) AS harga_jual,
                CAST(COALESCE(p.kpd_harga_modal, 0) AS DOUBLE) AS harga_modal,
                CAST(COALESCE(p.kpd_stok, 0) AS DOUBLE) AS stok,
                CAST(COALESCE(p.kpd_stok_minimum, 0) AS DOUBLE) AS stok_minimum,
                COALESCE(p.kpd_aktif, 1) AS aktif,
                k.kkd_nama AS kategori_nama,
                s.ksd_nama AS satuan_nama,
                s.ksd_kode AS satuan_kode,
                s.ksd_grup AS satuan_grup,
                CAST(s.ksd_faktor_dasar AS DOUBLE) AS satuan_faktor,
                p.kpd_created_at AS created_at, p.kpd_updated_at AS updated_at
         FROM kasir_produk_datas p
         LEFT JOIN kasir_kategori_datas k ON k.id = p.kpd_kategori_id
         LEFT JOIN kasir_satuan_datas s ON s.id = p.kpd_satuan_dasar_id
         WHERE p.kpd_tenant_id = :tenant_id AND p.kpd_deleted_at IS NULL
         ORDER BY p.kpd_nama ASC'
    );
    $stmt->execute([':tenant_id' => $tenantId]);
    return $stmt->fetchAll();
}

function repoFindProdukById(PDO $pdo, string $tenantId, string $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT p.id, p.kpd_kategori_id AS kategori_id, p.kpd_satuan_dasar_id AS satuan_dasar_id,
                p.kpd_kode AS kode, p.kpd_nama AS nama,
                CAST(p.kpd_harga_jual AS DOUBLE) AS harga_jual,
                CAST(COALESCE(p.kpd_harga_modal, 0) AS DOUBLE) AS harga_modal,
                CAST(COALESCE(p.kpd_stok, 0) AS DOUBLE) AS stok,
                CAST(COALESCE(p.kpd_stok_minimum, 0) AS DOUBLE) AS stok_minimum,
                COALESCE(p.kpd_aktif, 1) AS aktif,
                s.ksd_grup AS satuan_grup,
                CAST(s.ksd_faktor_dasar AS DOUBLE) AS satuan_faktor
         FROM kasir_produk_datas p
         LEFT JOIN kasir_satuan_datas s ON s.id = p.kpd_satuan_dasar_id
         WHERE p.id = :id AND p.kpd_tenant_id = :tenant_id AND p.kpd_deleted_at IS NULL
         LIMIT 1'
    );
    $stmt->execute([':id' => $id, ':tenant_id' => $tenantId]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function repoCreateProduk(PDO $pdo, string $tenantId, array $data): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_produk_datas
            (id, kpd_tenant_id, kpd_kategori_id, kpd_satuan_dasar_id, kpd_kode, kpd_nama, kpd_harga_jual, kpd_harga_modal,
             kpd_stok, kpd_stok_minimum, kpd_aktif, kpd_created_at, kpd_updated_at, kpd_deleted_at)
         VALUES
            (:id, :tenant_id, :kategori_id, :satuan_dasar_id, :kode, :nama, :harga_jual, :harga_modal,
             :stok, :stok_minimum, :aktif, :created_at, :updated_at, NULL)'
    );
    $stmt->execute([
        ':id' => $data['id'],
        ':tenant_id' => $tenantId,
        ':kategori_id' => $data['kategori_id'],
        ':satuan_dasar_id' => $data['satuan_dasar_id'],
        ':kode' => $data['kode'] ?? null,
        ':nama' => $data['nama'],
        ':harga_jual' => $data['harga_jual'],
        ':harga_modal' => $data['harga_modal'] ?? 0,
        ':stok' => $data['stok'],
        ':stok_minimum' => $data['stok_minimum'] ?? 0,
        ':aktif' => $data['aktif'] ?? 1,
        ':created_at' => $data['now'],
        ':updated_at' => $data['now'],
    ]);
}

function repoUpdateProduk(PDO $pdo, string $tenantId, string $id, array $data): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_produk_datas
         SET kpd_kategori_id = :kategori_id,
             kpd_satuan_dasar_id = :satuan_dasar_id,
             kpd_kode = :kode,
             kpd_nama = :nama,
             kpd_harga_jual = :harga_jual,
             kpd_harga_modal = :harga_modal,
             kpd_stok = :stok,
             kpd_stok_minimum = :stok_minimum,
             kpd_aktif = :aktif,
             kpd_updated_at = :updated_at
         WHERE id = :id AND kpd_tenant_id = :tenant_id AND kpd_deleted_at IS NULL'
    );
    $stmt->execute([
        ':id' => $id,
        ':tenant_id' => $tenantId,
        ':kategori_id' => $data['kategori_id'],
        ':satuan_dasar_id' => $data['satuan_dasar_id'],
        ':kode' => $data['kode'] ?? null,
        ':nama' => $data['nama'],
        ':harga_jual' => $data['harga_jual'],
        ':harga_modal' => $data['harga_modal'] ?? 0,
        ':stok' => $data['stok'],
        ':stok_minimum' => $data['stok_minimum'] ?? 0,
        ':aktif' => $data['aktif'] ?? 1,
        ':updated_at' => $data['now'],
    ]);
}

function repoDeleteProduk(PDO $pdo, string $tenantId, string $id, string $now): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_produk_datas SET kpd_deleted_at = :now, kpd_updated_at = :now2
         WHERE id = :id AND kpd_tenant_id = :tenant_id'
    );
    $stmt->execute([':id' => $id, ':tenant_id' => $tenantId, ':now' => $now, ':now2' => $now]);
}

function repoDecrementProdukStok(PDO $pdo, string $tenantId, string $id, float $qtyTerpakai, string $now): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_produk_datas
         SET kpd_stok = GREATEST(0, COALESCE(kpd_stok, 0) - :qty), kpd_updated_at = :now
         WHERE id = :id AND kpd_tenant_id = :tenant_id'
    );
    $stmt->execute([
        ':id' => $id,
        ':tenant_id' => $tenantId,
        ':qty' => $qtyTerpakai,
        ':now' => $now,
    ]);
}

function repoAddProdukStok(PDO $pdo, string $tenantId, string $id, float $qtyTambah, string $now): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_produk_datas
         SET kpd_stok = COALESCE(kpd_stok, 0) + :qty, kpd_updated_at = :now
         WHERE id = :id AND kpd_tenant_id = :tenant_id AND kpd_deleted_at IS NULL'
    );
    $stmt->execute([
        ':id' => $id,
        ':tenant_id' => $tenantId,
        ':qty' => $qtyTambah,
        ':now' => $now,
    ]);
}
