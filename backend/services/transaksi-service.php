<?php
declare(strict_types=1);

require_once __DIR__ . '/../repositories/produk-repository.php';
require_once __DIR__ . '/../repositories/satuan-repository.php';
require_once __DIR__ . '/../repositories/transaksi-repository.php';

function serviceCreateTransaksi(PDO $pdo, string $tenantId, array $input): array
{
    $clientUuid = trim((string) ($input['client_uuid'] ?? ''));
    if ($clientUuid !== '') {
        $existing = repoFindTransaksiByClientUuid($pdo, $tenantId, $clientUuid);
        if ($existing !== null) {
            return $existing;
        }
    } else {
        $clientUuid = sprintf(
            '%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
            random_int(0, 0xffff), random_int(0, 0xffff),
            random_int(0, 0xffff),
            random_int(0, 0x0fff) | 0x4000,
            random_int(0, 0x3fff) | 0x8000,
            random_int(0, 0xffff), random_int(0, 0xffff), random_int(0, 0xffff)
        );
    }

    $now = date('Y-m-d H:i:s');
    $tanggal = !empty($input['tanggal']) ? trim((string) $input['tanggal']) : $now;
    $dateOnly = substr($tanggal, 0, 10);

    $pdo->beginTransaction();
    try {
        $seq = repoCountTransaksiToday($pdo, $tenantId, $dateOnly) + 1;
        $nomorNota = !empty($input['nomor_nota'])
            ? trim((string) $input['nomor_nota'])
            : 'KH-' . str_replace('-', '', $dateOnly) . '-' . str_pad((string) $seq, 4, '0', STR_PAD_LEFT);

        $subtotalAll = 0.0;
        $totalItem = 0;
        $preparedDetails = [];

        foreach ($input['items'] as $item) {
            $produk = repoFindProdukById($pdo, $tenantId, (string) $item['produk_id']);
            $satuanBeli = repoFindSatuanById($pdo, $tenantId, (string) $item['satuan_beli_id']);

            if ($produk === null || $satuanBeli === null) {
                throw new RuntimeException('Produk atau satuan tidak ditemukan.');
            }

            if ($satuanBeli['grup'] !== $produk['satuan_grup']) {
                throw new RuntimeException('Satuan beli tidak cocok dengan grup satuan produk ' . $produk['nama'] . '.');
            }

            $faktorDasarProduk = (float) ($produk['satuan_faktor'] ?: 1);
            $faktorSatuanBeli = (float) ($satuanBeli['faktor_dasar'] ?: 1);
            $faktorKonversi = $faktorSatuanBeli / $faktorDasarProduk;

            $qtyBeli = (float) $item['qty_beli'];
            $hargaSatuanBeli = round((float) $produk['harga_jual'] * $faktorKonversi, 2);
            $itemSubtotal = round($qtyBeli * $hargaSatuanBeli, 2);
            $qtyStokTerpakai = round($qtyBeli * $faktorKonversi, 4);

            $subtotalAll += $itemSubtotal;
            $totalItem++;

            $preparedDetails[] = [
                'id' => generateUlid(),
                'produk_id' => $produk['id'],
                'nama_produk' => $produk['nama'],
                'satuan_beli_id' => $satuanBeli['id'],
                'nama_satuan_beli' => $satuanBeli['kode'] ?: $satuanBeli['nama'],
                'qty_beli' => $qtyBeli,
                'faktor_konversi' => $faktorKonversi,
                'qty_stok_terpakai' => $qtyStokTerpakai,
                'harga_satuan_beli' => $hargaSatuanBeli,
                'subtotal' => $itemSubtotal,
                'now' => $now,
            ];
        }

        $diskon = max(0.0, (float) ($input['diskon'] ?? 0));
        $totalAkhir = max(0.0, round($subtotalAll - $diskon, 2));
        $metode = trim((string) ($input['metode_bayar'] ?? 'tunai'));
        $jumlahBayar = $metode === 'tunai'
            ? (float) ($input['jumlah_bayar'] ?? $totalAkhir)
            : $totalAkhir;
        $kembalian = $metode === 'tunai' ? max(0.0, round($jumlahBayar - $totalAkhir, 2)) : 0.0;

        $txId = !empty($input['id']) ? trim((string) $input['id']) : generateUlid();

        repoCreateTransaksi($pdo, $tenantId, [
            'id' => $txId,
            'client_uuid' => $clientUuid,
            'nomor_nota' => $nomorNota,
            'tanggal' => $tanggal,
            'metode_bayar' => $metode,
            'total_item' => $totalItem,
            'subtotal' => $subtotalAll,
            'diskon' => $diskon,
            'total_akhir' => $totalAkhir,
            'jumlah_bayar' => $jumlahBayar,
            'kembalian' => $kembalian,
            'catatan' => $input['catatan'] ?? null,
            'now' => $now,
        ]);

        foreach ($preparedDetails as $detail) {
            $detail['transaksi_id'] = $txId;
            repoCreateTransaksiDetail($pdo, $detail);
            repoDecrementProdukStok($pdo, $tenantId, $detail['produk_id'], $detail['qty_stok_terpakai'], $now);
        }

        $pdo->commit();

        return [
            'id' => $txId,
            'client_uuid' => $clientUuid,
            'nomor_nota' => $nomorNota,
            'tanggal' => $tanggal,
            'metode_bayar' => $metode,
            'total_item' => $totalItem,
            'subtotal' => $subtotalAll,
            'diskon' => $diskon,
            'total_akhir' => $totalAkhir,
            'jumlah_bayar' => $jumlahBayar,
            'kembalian' => $kembalian,
            'catatan' => $input['catatan'] ?? null,
            'items' => $preparedDetails,
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
