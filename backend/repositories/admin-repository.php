<?php
declare(strict_types=1);

function getDefaultFiturKontrolList(): array
{
    return [
        ['kode' => 'product_create',     'grup' => 'produk',     'label' => 'Tambah Produk',         'aktif' => 1],
        ['kode' => 'product_edit',       'grup' => 'produk',     'label' => 'Ubah Produk',           'aktif' => 1],
        ['kode' => 'product_delete',     'grup' => 'produk',     'label' => 'Hapus Produk',          'aktif' => 1],
        ['kode' => 'product_restock',    'grup' => 'produk',     'label' => 'Tambah Stok',           'aktif' => 1],
        ['kode' => 'category_create',    'grup' => 'kategori',   'label' => 'Tambah Kategori',       'aktif' => 1],
        ['kode' => 'category_edit',      'grup' => 'kategori',   'label' => 'Ubah Kategori',         'aktif' => 1],
        ['kode' => 'category_delete',    'grup' => 'kategori',   'label' => 'Hapus Kategori',        'aktif' => 1],
        ['kode' => 'unit_create',        'grup' => 'satuan',     'label' => 'Tambah Satuan',         'aktif' => 1],
        ['kode' => 'unit_edit',          'grup' => 'satuan',     'label' => 'Ubah Satuan',           'aktif' => 1],
        ['kode' => 'unit_delete',        'grup' => 'satuan',     'label' => 'Hapus Satuan',          'aktif' => 1],
        ['kode' => 'transaction_create', 'grup' => 'transaksi',  'label' => 'Transaksi Kasir',       'aktif' => 1],
        ['kode' => 'receipt_print',      'grup' => 'transaksi',  'label' => 'Cetak Struk',           'aktif' => 1],
        ['kode' => 'settings_edit',      'grup' => 'pengaturan', 'label' => 'Ubah Identitas & Logo', 'aktif' => 1],
    ];
}

function repoGetAdminValue(PDO $pdo, string $key): ?string
{
    $stmt = $pdo->prepare('SELECT kad_nilai FROM kasir_admin_datas WHERE kad_kunci = :kunci LIMIT 1');
    $stmt->execute([':kunci' => $key]);
    $val = $stmt->fetchColumn();
    return $val === false ? null : (string) $val;
}

function repoSaveAdminValue(PDO $pdo, string $key, string $value, string $now): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_admin_datas (id, kad_kunci, kad_nilai, kad_created_at, kad_updated_at)
         VALUES (:id, :kunci, :nilai, :created_at, :updated_at)
         ON DUPLICATE KEY UPDATE kad_nilai = VALUES(kad_nilai), kad_updated_at = VALUES(kad_updated_at)'
    );
    $stmt->execute([
        ':id' => generateUlid(),
        ':kunci' => $key,
        ':nilai' => $value,
        ':created_at' => $now,
        ':updated_at' => $now,
    ]);
}

function repoEnsureTenantFiturKontrol(PDO $pdo, string $tenantId): void
{
    $now = date('Y-m-d H:i:s');
    $stmt = $pdo->prepare(
        'INSERT IGNORE INTO kasir_fitur_kontrol_datas
            (id, kfk_tenant_id, kfk_kode, kfk_grup, kfk_label, kfk_aktif, kfk_created_at, kfk_updated_at)
         VALUES
            (:id, :tid, :kode, :grup, :label, :aktif, :now1, :now2)'
    );
    foreach (getDefaultFiturKontrolList() as $row) {
        $stmt->execute([
            ':id' => generateUlid(),
            ':tid' => $tenantId,
            ':kode' => $row['kode'],
            ':grup' => $row['grup'],
            ':label' => $row['label'],
            ':aktif' => $row['aktif'],
            ':now1' => $now,
            ':now2' => $now,
        ]);
    }
}

function repoGetAllFiturKontrol(PDO $pdo, string $tenantId): array
{
    try {
        repoEnsureTenantFiturKontrol($pdo, $tenantId);
        $stmt = $pdo->prepare(
            'SELECT id, kfk_kode AS kode, kfk_grup AS grup, kfk_label AS label,
                    COALESCE(kfk_aktif, 1) AS aktif
             FROM kasir_fitur_kontrol_datas
             WHERE kfk_tenant_id = :tenant_id
             ORDER BY id ASC'
        );
        $stmt->execute([':tenant_id' => $tenantId]);
        $rows = $stmt->fetchAll();
        if (!empty($rows)) {
            $orderMap = [];
            foreach (getDefaultFiturKontrolList() as $idx => $def) {
                $orderMap[$def['kode']] = $idx;
            }
            foreach ($rows as &$row) {
                $row['aktif'] = (int) $row['aktif'];
            }
            usort($rows, fn ($a, $b) => ($orderMap[$a['kode']] ?? 99) <=> ($orderMap[$b['kode']] ?? 99));
            return $rows;
        }
    } catch (Throwable $e) {
        // Fallback ke default jika tabel belum tersedia
    }

    return getDefaultFiturKontrolList();
}

function repoGetFiturFlagsMap(PDO $pdo, string $tenantId): array
{
    $map = [];
    foreach (repoGetAllFiturKontrol($pdo, $tenantId) as $row) {
        $map[$row['kode']] = ((int) $row['aktif']) === 1;
    }
    return $map;
}

function repoUpdateFiturAktif(PDO $pdo, string $tenantId, string $kode, int $aktif, string $now): void
{
    repoEnsureTenantFiturKontrol($pdo, $tenantId);
    $stmt = $pdo->prepare(
        'UPDATE kasir_fitur_kontrol_datas
         SET kfk_aktif = :aktif, kfk_updated_at = :updated_at
         WHERE kfk_tenant_id = :tenant_id AND kfk_kode = :kode'
    );
    $stmt->execute([
        ':tenant_id' => $tenantId,
        ':aktif' => $aktif ? 1 : 0,
        ':updated_at' => $now,
        ':kode' => $kode,
    ]);
}
