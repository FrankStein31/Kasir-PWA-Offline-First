<?php
declare(strict_types=1);

function repoFindAllSatuan(PDO $pdo, string $tenantId): array
{
    $stmt = $pdo->prepare(
        'SELECT id, ksd_nama AS nama, ksd_kode AS kode, ksd_grup AS grup,
                CAST(ksd_faktor_dasar AS DOUBLE) AS faktor_dasar,
                ksd_created_at AS created_at, ksd_updated_at AS updated_at
         FROM kasir_satuan_datas
         WHERE ksd_tenant_id = :tenant_id AND ksd_deleted_at IS NULL
         ORDER BY ksd_grup ASC, ksd_faktor_dasar ASC'
    );
    $stmt->execute([':tenant_id' => $tenantId]);
    return $stmt->fetchAll();
}

function repoFindSatuanById(PDO $pdo, string $tenantId, string $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, ksd_nama AS nama, ksd_kode AS kode, ksd_grup AS grup,
                CAST(ksd_faktor_dasar AS DOUBLE) AS faktor_dasar
         FROM kasir_satuan_datas
         WHERE id = :id AND ksd_tenant_id = :tenant_id AND ksd_deleted_at IS NULL
         LIMIT 1'
    );
    $stmt->execute([':id' => $id, ':tenant_id' => $tenantId]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function repoCreateSatuan(PDO $pdo, string $tenantId, array $data): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_satuan_datas (id, ksd_tenant_id, ksd_nama, ksd_kode, ksd_grup, ksd_faktor_dasar, ksd_created_at, ksd_updated_at, ksd_deleted_at)
         VALUES (:id, :tenant_id, :nama, :kode, :grup, :faktor_dasar, :created_at, :updated_at, NULL)'
    );
    $stmt->execute([
        ':id' => $data['id'],
        ':tenant_id' => $tenantId,
        ':nama' => $data['nama'],
        ':kode' => $data['kode'],
        ':grup' => $data['grup'],
        ':faktor_dasar' => $data['faktor_dasar'],
        ':created_at' => $data['now'],
        ':updated_at' => $data['now'],
    ]);
}

function repoUpdateSatuan(PDO $pdo, string $tenantId, string $id, array $data): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_satuan_datas
         SET ksd_nama = :nama, ksd_kode = :kode, ksd_grup = :grup, ksd_faktor_dasar = :faktor_dasar, ksd_updated_at = :updated_at
         WHERE id = :id AND ksd_tenant_id = :tenant_id AND ksd_deleted_at IS NULL'
    );
    $stmt->execute([
        ':id' => $id,
        ':tenant_id' => $tenantId,
        ':nama' => $data['nama'],
        ':kode' => $data['kode'],
        ':grup' => $data['grup'],
        ':faktor_dasar' => $data['faktor_dasar'],
        ':updated_at' => $data['now'],
    ]);
}

function repoDeleteSatuan(PDO $pdo, string $tenantId, string $id, string $now): void
{
    $stmt = $pdo->prepare(
        'UPDATE kasir_satuan_datas SET ksd_deleted_at = :now, ksd_updated_at = :now2
         WHERE id = :id AND ksd_tenant_id = :tenant_id'
    );
    $stmt->execute([':id' => $id, ':tenant_id' => $tenantId, ':now' => $now, ':now2' => $now]);
}
