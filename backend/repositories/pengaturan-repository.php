<?php
declare(strict_types=1);

function repoGetAllPengaturan(PDO $pdo, string $tenantId): array
{
    $defaults = [
        'app_name' => 'Kasir Heidy',
        'app_subtitle' => 'Aplikasi Kasir Offline-First',
        'app_logo_url' => 'icons/icon.png',
        'receipt_footer' => 'Terima kasih telah berbelanja',
    ];

    try {
        $stmt = $pdo->prepare(
            'SELECT kpg_kunci, kpg_nilai FROM kasir_pengaturan_datas WHERE kpg_tenant_id = :tenant_id'
        );
        $stmt->execute([':tenant_id' => $tenantId]);
        foreach ($stmt->fetchAll() as $row) {
            if (!empty($row['kpg_kunci']) && $row['kpg_nilai'] !== null) {
                $defaults[$row['kpg_kunci']] = $row['kpg_nilai'];
            }
        }
    } catch (Throwable $e) {
        // Fallback ke default jika tabel belum tersedia
    }

    return $defaults;
}

function repoSavePengaturan(PDO $pdo, string $tenantId, string $key, ?string $value, string $now): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_pengaturan_datas (id, kpg_tenant_id, kpg_kunci, kpg_nilai, kpg_created_at, kpg_updated_at)
         VALUES (:id, :tenant_id, :kunci, :nilai, :created_at, :updated_at)
         ON DUPLICATE KEY UPDATE kpg_nilai = VALUES(kpg_nilai), kpg_updated_at = VALUES(kpg_updated_at)'
    );
    $stmt->execute([
        ':id' => generateUlid(),
        ':tenant_id' => $tenantId,
        ':kunci' => $key,
        ':nilai' => $value,
        ':created_at' => $now,
        ':updated_at' => $now,
    ]);
}
