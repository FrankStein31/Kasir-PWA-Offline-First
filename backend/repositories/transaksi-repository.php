<?php
declare(strict_types=1);

function repoFindTransaksiByClientUuid(PDO $pdo, string $tenantId, string $clientUuid): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, ktd_client_uuid AS client_uuid, ktd_nomor_nota AS nomor_nota, ktd_tanggal AS tanggal,
                ktd_metode_bayar AS metode_bayar, ktd_total_item AS total_item,
                CAST(ktd_subtotal AS DOUBLE) AS subtotal, CAST(ktd_diskon AS DOUBLE) AS diskon,
                CAST(ktd_total_akhir AS DOUBLE) AS total_akhir,
                CAST(ktd_jumlah_bayar AS DOUBLE) AS jumlah_bayar,
                CAST(ktd_kembalian AS DOUBLE) AS kembalian, ktd_catatan AS catatan
         FROM kasir_transaksi_datas
         WHERE ktd_tenant_id = :tenant_id AND ktd_client_uuid = :uuid
         LIMIT 1'
    );
    $stmt->execute([':tenant_id' => $tenantId, ':uuid' => $clientUuid]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function repoCountTransaksiToday(PDO $pdo, string $tenantId, string $datePrefix): int
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM kasir_transaksi_datas
         WHERE ktd_tenant_id = :tenant_id AND ktd_tanggal LIKE :prefix'
    );
    $stmt->execute([':tenant_id' => $tenantId, ':prefix' => $datePrefix . '%']);
    return (int) $stmt->fetchColumn();
}

function repoCreateTransaksi(PDO $pdo, string $tenantId, array $data): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_transaksi_datas
            (id, ktd_tenant_id, ktd_client_uuid, ktd_nomor_nota, ktd_tanggal, ktd_metode_bayar, ktd_total_item,
             ktd_subtotal, ktd_diskon, ktd_total_akhir, ktd_jumlah_bayar, ktd_kembalian, ktd_catatan,
             ktd_created_at, ktd_updated_at)
         VALUES
            (:id, :tenant_id, :client_uuid, :nomor_nota, :tanggal, :metode_bayar, :total_item,
             :subtotal, :diskon, :total_akhir, :jumlah_bayar, :kembalian, :catatan,
             :created_at, :updated_at)'
    );
    $stmt->execute([
        ':id' => $data['id'],
        ':tenant_id' => $tenantId,
        ':client_uuid' => $data['client_uuid'],
        ':nomor_nota' => $data['nomor_nota'],
        ':tanggal' => $data['tanggal'],
        ':metode_bayar' => $data['metode_bayar'],
        ':total_item' => $data['total_item'],
        ':subtotal' => $data['subtotal'],
        ':diskon' => $data['diskon'],
        ':total_akhir' => $data['total_akhir'],
        ':jumlah_bayar' => $data['jumlah_bayar'],
        ':kembalian' => $data['kembalian'],
        ':catatan' => $data['catatan'] ?? null,
        ':created_at' => $data['now'],
        ':updated_at' => $data['now'],
    ]);
}

function repoCreateTransaksiDetail(PDO $pdo, array $detail): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO kasir_transaksi_detail_datas
            (id, ktdd_transaksi_id, ktdd_produk_id, ktdd_nama_produk, ktdd_satuan_beli_id,
             ktdd_nama_satuan_beli, ktdd_qty_beli, ktdd_faktor_konversi, ktdd_qty_stok_terpakai,
             ktdd_harga_satuan_beli, ktdd_subtotal, ktdd_created_at)
         VALUES
            (:id, :transaksi_id, :produk_id, :nama_produk, :satuan_beli_id,
             :nama_satuan_beli, :qty_beli, :faktor_konversi, :qty_stok_terpakai,
             :harga_satuan_beli, :subtotal, :created_at)'
    );
    $stmt->execute([
        ':id' => $detail['id'],
        ':transaksi_id' => $detail['transaksi_id'],
        ':produk_id' => $detail['produk_id'],
        ':nama_produk' => $detail['nama_produk'],
        ':satuan_beli_id' => $detail['satuan_beli_id'],
        ':nama_satuan_beli' => $detail['nama_satuan_beli'],
        ':qty_beli' => $detail['qty_beli'],
        ':faktor_konversi' => $detail['faktor_konversi'],
        ':qty_stok_terpakai' => $detail['qty_stok_terpakai'],
        ':harga_satuan_beli' => $detail['harga_satuan_beli'],
        ':subtotal' => $detail['subtotal'],
        ':created_at' => $detail['now'],
    ]);
}

function repoFindRecentTransaksi(PDO $pdo, string $tenantId, int $limit = 100): array
{
    $stmt = $pdo->prepare(
        'SELECT id, ktd_client_uuid AS client_uuid, ktd_nomor_nota AS nomor_nota, ktd_tanggal AS tanggal,
                ktd_metode_bayar AS metode_bayar, ktd_total_item AS total_item,
                CAST(ktd_subtotal AS DOUBLE) AS subtotal, CAST(ktd_diskon AS DOUBLE) AS diskon,
                CAST(ktd_total_akhir AS DOUBLE) AS total_akhir,
                CAST(ktd_jumlah_bayar AS DOUBLE) AS jumlah_bayar,
                CAST(ktd_kembalian AS DOUBLE) AS kembalian, ktd_catatan AS catatan
         FROM kasir_transaksi_datas
         WHERE ktd_tenant_id = :tenant_id
         ORDER BY ktd_tanggal DESC, ktd_created_at DESC
         LIMIT :lim'
    );
    $stmt->bindValue(':tenant_id', $tenantId, PDO::PARAM_STR);
    $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
    $stmt->execute();
    $rows = $stmt->fetchAll();

    if (empty($rows)) {
        return [];
    }

    $ids = array_column($rows, 'id');
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $dStmt = $pdo->prepare(
        "SELECT id, ktdd_transaksi_id AS transaksi_id, ktdd_produk_id AS produk_id,
                ktdd_nama_produk AS nama_produk, ktdd_satuan_beli_id AS satuan_beli_id,
                ktdd_nama_satuan_beli AS nama_satuan_beli,
                CAST(ktdd_qty_beli AS DOUBLE) AS qty_beli,
                CAST(ktdd_faktor_konversi AS DOUBLE) AS faktor_konversi,
                CAST(ktdd_qty_stok_terpakai AS DOUBLE) AS qty_stok_terpakai,
                CAST(ktdd_harga_satuan_beli AS DOUBLE) AS harga_satuan_beli,
                CAST(ktdd_subtotal AS DOUBLE) AS subtotal
         FROM kasir_transaksi_detail_datas
         WHERE ktdd_transaksi_id IN ({$placeholders})
         ORDER BY id ASC"
    );
    $dStmt->execute($ids);
    $detailsByTx = [];
    foreach ($dStmt->fetchAll() as $d) {
        $detailsByTx[$d['transaksi_id']][] = $d;
    }

    foreach ($rows as &$r) {
        $r['items'] = $detailsByTx[$r['id']] ?? [];
    }

    return $rows;
}
