<?php
declare(strict_types=1);

function repoFindAllKategori(PDO $pdo, string $tenantId): array
{
    $stmt = $pdo->prepare(
        'SELECT id, kkd_nama AS nama, kkd_keterangan AS keterangan, kkd_created_at AS created_at, kkd_updated_at AS updated_at
         FROM kasir_kategori_datas
         WHERE kkd_tenant_id = :tenant_id AND kkd_deleted_at IS NULL
         ORDER BY kkd_nama ASC'
    );
    $stmt->execute([':tenant_id' => $tenantId]);
    return $stmt->fetchAll();
}

function repoFindKategoriById(PDO $pdo, string $tenantId, string $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, kkd_nama AS nama, kkd_keterangan AS keterangan
         FROM kasir_kategori_datas
         WHERE id = :id AND kkd_tenant_id = :tenant_id AND kkd_deleted_at IS NULL
         LIMIT 1'
    );
    $stmt->execute([':id' => $id, ':tenant_id' => $tenantId]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function repoCreateKategori(PDO $pdo, string $tenantId, array $data): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_kategori_datas (id, kkd_tenant_id, kkd_nama, kkd_keterangan, kkd_created_at, kkd_updated_at, kkd_deleted_at)
         VALUES (:id, :tenant_id, :nama, :keterangan, :created_at, :updated_at, NULL)'
    );
    $stmt->execute([
        ':id' => $data['id'],
        ':tenant_id' => $tenantId,
        ':nama' => $data['nama'],
        ':keterangan' => $data['keterangan'] ?? null,
        ':created_at' => $data['now'],
        ':updated_at' => $data['now'],
    ]);
}

function repoUpdateKategori(PDO $pdo, string $tenantId, string $id, array $data): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_kategori_datas
         SET kkd_nama = :nama, kkd_keterangan = :keterangan, kkd_updated_at = :updated_at
         WHERE id = :id AND kkd_tenant_id = :tenant_id AND kkd_deleted_at IS NULL'
    );
    $stmt->execute([
        ':id' => $id,
        ':tenant_id' => $tenantId,
        ':nama' => $data['nama'],
        ':keterangan' => $data['keterangan'] ?? null,
        ':updated_at' => $data['now'],
    ]);
}

function repoDeleteKategori(PDO $pdo, string $tenantId, string $id, string $now): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_kategori_datas SET kkd_deleted_at = :now, kkd_updated_at = :now2
         WHERE id = :id AND kkd_tenant_id = :tenant_id'
    );
    $stmt->execute([':id' => $id, ':tenant_id' => $tenantId, ':now' => $now, ':now2' => $now]);
}
