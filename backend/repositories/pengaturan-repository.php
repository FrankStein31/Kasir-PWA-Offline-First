<?php
declare(strict_types=1);

function repoGetAllPengaturan(PDO $pdo): array
{
    $defaults = [
        'app_name' => 'Kasir Heidy',
        'app_subtitle' => 'Aplikasi Kasir Offline-First',
        'app_logo_url' => 'icons/icon.png',
        'receipt_footer' => 'Terima kasih telah berbelanja',
    ];

    try {
        $stmt = $pdo->query('SELECT kpg_kunci, kpg_nilai FROM kasir_pengaturan_datas');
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

function repoSavePengaturan(PDO $pdo, string $key, ?string $value, string $now): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_pengaturan_datas (id, kpg_kunci, kpg_nilai, kpg_created_at, kpg_updated_at)
         VALUES (:id, :kunci, :nilai, :created_at, :updated_at)
         ON DUPLICATE KEY UPDATE kpg_nilai = VALUES(kpg_nilai), kpg_updated_at = VALUES(kpg_updated_at)'
    );
    $stmt->execute([
        ':id' => generateUlid(),
        ':kunci' => $key,
        ':nilai' => $value,
        ':created_at' => $now,
        ':updated_at' => $now,
    ]);
}
