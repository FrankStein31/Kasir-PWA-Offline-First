<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
require_once dirname(__DIR__) . '/backend/helpers/ulid.php';

$pdo = getDbConnection();
$now = date('Y-m-d H:i:s');

// IDs dari 002_seed_master_satuan.sql
$katSembako = '01J00000000000000000000101';
$katSayur   = '01J00000000000000000000102';
$katMinuman = '01J00000000000000000000103';

$satGram  = ['id' => '01J00000000000000000000001', 'kode' => 'gr',   'faktor' => 1.0];
$satOns   = ['id' => '01J00000000000000000000002', 'kode' => 'ons',  'faktor' => 100.0];
$satKg    = ['id' => '01J00000000000000000000003', 'kode' => 'kg',   'faktor' => 1000.0];
$satPcs   = ['id' => '01J00000000000000000000004', 'kode' => 'pcs',  'faktor' => 1.0];
$satLsn   = ['id' => '01J00000000000000000000005', 'kode' => 'lsn',  'faktor' => 12.0];
$satMl    = ['id' => '01J00000000000000000000007', 'kode' => 'ml',   'faktor' => 1.0];
$satLiter = ['id' => '01J00000000000000000000008', 'kode' => 'L',    'faktor' => 1000.0];

$demoProducts = [
    // Stok Habis (Out of Stock = 0)
    ['kat' => $katSembako, 'sat' => $satKg,    'kode' => 'SMB-001', 'nama' => 'Telur Ayam Kampung',  'jual' => 32000, 'modal' => 28000, 'stok' => 0,    'min' => 2],
    ['kat' => $katSayur,   'sat' => $satKg,    'kode' => 'SYR-001', 'nama' => 'Cabai Rawit Merah',   'jual' => 60000, 'modal' => 50000, 'stok' => 0,    'min' => 1],
    // Stok Menipis (<= min)
    ['kat' => $katSembako, 'sat' => $satLiter, 'kode' => 'SMB-002', 'nama' => 'Minyak Goreng Curah', 'jual' => 18000, 'modal' => 15500, 'stok' => 1.5,  'min' => 3],
    ['kat' => $katSayur,   'sat' => $satKg,    'kode' => 'SYR-002', 'nama' => 'Bawang Merah Brebes', 'jual' => 40000, 'modal' => 34000, 'stok' => 0.8,  'min' => 2],
    // Stok Aman
    ['kat' => $katSembako, 'sat' => $satKg,    'kode' => 'SMB-003', 'nama' => 'Gula Pasir Putih',    'jual' => 18000, 'modal' => 15000, 'stok' => 24.5, 'min' => 5],
    ['kat' => $katSembako, 'sat' => $satKg,    'kode' => 'SMB-004', 'nama' => 'Beras Pandan Wangi',  'jual' => 16000, 'modal' => 13500, 'stok' => 42.0, 'min' => 10],
    ['kat' => $katSembako, 'sat' => $satKg,    'kode' => 'SMB-005', 'nama' => 'Tepung Terigu Segitiga','jual' => 14000,'modal' => 11500, 'stok' => 18.0, 'min' => 4],
    ['kat' => $katSayur,   'sat' => $satKg,    'kode' => 'SYR-003', 'nama' => 'Bawang Putih Kating', 'jual' => 44000, 'modal' => 37000, 'stok' => 6.5,  'min' => 2],
    ['kat' => $katSayur,   'sat' => $satKg,    'kode' => 'SYR-004', 'nama' => 'Tomat Segar',         'jual' => 15000, 'modal' => 11000, 'stok' => 9.0,  'min' => 2],
    ['kat' => $katMinuman, 'sat' => $satLsn,   'kode' => 'MNM-001', 'nama' => 'Mie Instan Goreng',   'jual' => 36000, 'modal' => 31000, 'stok' => 15.0, 'min' => 3],
    ['kat' => $katMinuman, 'sat' => $satPcs,   'kode' => 'MNM-002', 'nama' => 'Air Mineral 600ml',   'jual' => 4000,  'modal' => 2800,  'stok' => 72,   'min' => 12],
    ['kat' => $katMinuman, 'sat' => $satLiter, 'kode' => 'MNM-003', 'nama' => 'Sirup Cocopandan',    'jual' => 22000, 'modal' => 18000, 'stok' => 12.0, 'min' => 3],
];

$prodStmt = $pdo->prepare(
    'INSERT INTO kasir_produk_datas
        (id, kpd_kategori_id, kpd_satuan_dasar_id, kpd_kode, kpd_nama, kpd_harga_jual, kpd_harga_modal,
         kpd_stok, kpd_stok_minimum, kpd_aktif, kpd_created_at, kpd_updated_at, kpd_deleted_at)
     VALUES
        (:id, :kat, :sat, :kode, :nama, :jual, :modal, :stok, :min, 1, :now1, :now2, NULL)'
);

$insertedProducts = [];
foreach ($demoProducts as $dp) {
    // Hindari duplikat jika sudah ada kode yang sama
    $chk = $pdo->prepare('SELECT id FROM kasir_produk_datas WHERE kpd_kode = ? AND kpd_deleted_at IS NULL LIMIT 1');
    $chk->execute([$dp['kode']]);
    $existingId = $chk->fetchColumn();
    if ($existingId) {
        $dp['id'] = $existingId;
    } else {
        $dp['id'] = generateUlid();
        $prodStmt->execute([
            ':id' => $dp['id'],
            ':kat' => $dp['kat'],
            ':sat' => $dp['sat']['id'],
            ':kode' => $dp['kode'],
            ':nama' => $dp['nama'],
            ':jual' => $dp['jual'],
            ':modal' => $dp['modal'],
            ':stok' => $dp['stok'],
            ':min' => $dp['min'],
            ':now1' => $now,
            ':now2' => $now,
        ]);
    }
    $insertedProducts[] = $dp;
}

// Skenario pembelian dengan konversi otomatis (kg -> ons/gr/kg, L -> ml/L, lsn -> pcs/lsn)
$purchasePatterns = [
    [$insertedProducts[4], $satOns,   5],   // Gula Pasir 5 ons (dari kg)
    [$insertedProducts[4], $satGram,  250], // Gula Pasir 250 gr (dari kg)
    [$insertedProducts[5], $satKg,    3],   // Beras 3 kg
    [$insertedProducts[5], $satOns,   8],   // Beras 8 ons
    [$insertedProducts[6], $satGram,  500], // Tepung Terigu 500 gr
    [$insertedProducts[7], $satOns,   2],   // Bawang Putih 2 ons
    [$insertedProducts[8], $satOns,   5],   // Tomat 5 ons
    [$insertedProducts[9], $satPcs,   4],   // Mie Instan 4 pcs (dari lusin = 3000/pcs)
    [$insertedProducts[9], $satLsn,   1],   // Mie Instan 1 lusin
    [$insertedProducts[10], $satPcs,  3],   // Air Mineral 3 pcs
    [$insertedProducts[11], $satMl,   500], // Sirup 500 ml (dari Liter)
    [$insertedProducts[2], $satMl,    250], // Minyak Goreng 250 ml (dari Liter)
    [$insertedProducts[3], $satOns,   1],   // Bawang Merah 1 ons
];

$txStmt = $pdo->prepare(
    'INSERT INTO kasir_transaksi_datas
        (id, ktd_client_uuid, ktd_nomor_nota, ktd_tanggal, ktd_metode_bayar, ktd_total_item,
         ktd_subtotal, ktd_diskon, ktd_total_akhir, ktd_jumlah_bayar, ktd_kembalian, ktd_catatan,
         ktd_created_at, ktd_updated_at)
     VALUES
        (:id, :uuid, :nota, :tgl, :metode, :titem, :sub, :disk, :tot, :bayar, :kembali, NULL, :now1, :now2)'
);

$detStmt = $pdo->prepare(
    'INSERT INTO kasir_transaksi_detail_datas
        (id, ktdd_transaksi_id, ktdd_produk_id, ktdd_nama_produk, ktdd_satuan_beli_id,
         ktdd_nama_satuan_beli, ktdd_qty_beli, ktdd_faktor_konversi, ktdd_qty_stok_terpakai,
         ktdd_harga_satuan_beli, ktdd_subtotal, ktdd_created_at)
     VALUES
        (:id, :txid, :pid, :pnama, :sbid, :sbkode, :qty, :faktor, :stokpakai, :harga, :sub, :now1)'
);

$metodes = ['tunai', 'tunai', 'qris', 'transfer'];
$seqByDate = [];
$txCreated = 0;

// Buat transaksi tersebar dari 38 hari lalu sampai hari ini (termasuk bulan lalu, minggu lalu, minggu ini, dan hari ini)
$dayOffsets = [
    38, 36, 35, 33, 31, 29, 27, 25, 22, 20, 18, 16, // Bulan lalu
    13, 12, 11, 10, 9, 8, 7,                        // Minggu lalu
    6, 5, 4, 3, 2, 1, 0                             // 7 hari terakhir (minggu ini + hari ini)
];

foreach ($dayOffsets as $offset) {
    $txPerDay = ($offset <= 6) ? random_int(2, 4) : random_int(1, 2);
    $dateStr = date('Y-m-d', strtotime("-{$offset} days"));
    $dateTag = str_replace('-', '', $dateStr);

    for ($k = 0; $k < $txPerDay; $k++) {
        $seqByDate[$dateTag] = ($seqByDate[$dateTag] ?? 0) + 1;
        $nota = sprintf('KH-%s-%04d', $dateTag, $seqByDate[$dateTag]);
        $jam = sprintf('%02d:%02d:%02d', random_int(8, 20), random_int(0, 59), random_int(0, 59));
        $tgl = "{$dateStr} {$jam}";

        $itemCount = random_int(1, 3);
        $pickedIndices = (array) array_rand($purchasePatterns, $itemCount);
        $subtotalAll = 0.0;
        $details = [];

        foreach ($pickedIndices as $pIdx) {
            [$prod, $satBeli, $qtyBeli] = $purchasePatterns[$pIdx];
            $faktorKonv = $satBeli['faktor'] / $prod['sat']['faktor'];
            $hargaSatuan = round($prod['jual'] * $faktorKonv, 2);
            $sub = round($qtyBeli * $hargaSatuan, 2);
            $stokPakai = round($qtyBeli * $faktorKonv, 4);
            $subtotalAll += $sub;

            $details[] = [
                'id' => generateUlid(),
                'pid' => $prod['id'],
                'pnama' => $prod['nama'],
                'sbid' => $satBeli['id'],
                'sbkode' => $satBeli['kode'],
                'qty' => $qtyBeli,
                'faktor' => $faktorKonv,
                'stokpakai' => $stokPakai,
                'harga' => $hargaSatuan,
                'sub' => $sub,
            ];
        }

        $diskon = ($subtotalAll >= 50000 && random_int(0, 3) === 0) ? 2000 : 0;
        $totalAkhir = max(0, $subtotalAll - $diskon);
        $metode = $metodes[array_rand($metodes)];
        $bayar = $metode === 'tunai' ? (ceil($totalAkhir / 5000) * 5000) : $totalAkhir;
        $kembali = $metode === 'tunai' ? max(0, $bayar - $totalAkhir) : 0;

        $txId = generateUlid();
        $uuid = sprintf(
            '%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
            random_int(0, 0xffff), random_int(0, 0xffff), random_int(0, 0xffff),
            random_int(0, 0x0fff) | 0x4000, random_int(0, 0x3fff) | 0x8000,
            random_int(0, 0xffff), random_int(0, 0xffff), random_int(0, 0xffff)
        );

        $txStmt->execute([
            ':id' => $txId,
            ':uuid' => $uuid,
            ':nota' => $nota,
            ':tgl' => $tgl,
            ':metode' => $metode,
            ':titem' => count($details),
            ':sub' => $subtotalAll,
            ':disk' => $diskon,
            ':tot' => $totalAkhir,
            ':bayar' => $bayar,
            ':kembali' => $kembali,
            ':now1' => $tgl,
            ':now2' => $tgl,
        ]);

        foreach ($details as $d) {
            $detStmt->execute([
                ':id' => $d['id'],
                ':txid' => $txId,
                ':pid' => $d['pid'],
                ':pnama' => $d['pnama'],
                ':sbid' => $d['sbid'],
                ':sbkode' => $d['sbkode'],
                ':qty' => $d['qty'],
                ':faktor' => $d['faktor'],
                ':stokpakai' => $d['stokpakai'],
                ':harga' => $d['harga'],
                ':sub' => $d['sub'],
                ':now1' => $tgl,
            ]);
        }

        $txCreated++;
    }
}

echo "Demo seed selesai: " . count($insertedProducts) . " produk, {$txCreated} transaksi.\n";
