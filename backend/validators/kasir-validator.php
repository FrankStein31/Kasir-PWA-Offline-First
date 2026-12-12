<?php
declare(strict_types=1);

function validateKategoriInput(array $input): array
{
    $errors = [];
    $nama = trim((string) ($input['nama'] ?? ''));

    if ($nama === '') {
        $errors['nama'] = ['Nama kategori wajib diisi.'];
    } elseif (mb_strlen($nama) > 120) {
        $errors['nama'] = ['Nama kategori maksimal 120 karakter.'];
    }

    return $errors;
}

function validateSatuanInput(array $input): array
{
    $errors = [];
    $nama = trim((string) ($input['nama'] ?? ''));
    $kode = trim((string) ($input['kode'] ?? ''));
    $grup = trim((string) ($input['grup'] ?? ''));
    $faktor = $input['faktor_dasar'] ?? null;

    if ($nama === '') {
        $errors['nama'] = ['Nama satuan wajib diisi.'];
    }
    if ($kode === '') {
        $errors['kode'] = ['Kode satuan wajib diisi.'];
    }
    if (!in_array($grup, ['berat', 'jumlah', 'volume'], true)) {
        $errors['grup'] = ['Grup satuan harus berat, jumlah, atau volume.'];
    }
    if ($faktor === null || $faktor === '' || !is_numeric($faktor) || (float) $faktor <= 0) {
        $errors['faktor_dasar'] = ['Faktor dasar harus lebih besar dari 0.'];
    }

    return $errors;
}

function validateProdukInput(array $input): array
{
    $errors = [];
    $nama = trim((string) ($input['nama'] ?? ''));
    $kategoriId = trim((string) ($input['kategori_id'] ?? ''));
    $satuanId = trim((string) ($input['satuan_dasar_id'] ?? ''));
    $hargaJual = $input['harga_jual'] ?? null;
    $stok = $input['stok'] ?? null;

    if ($nama === '') {
        $errors['nama'] = ['Nama produk wajib diisi.'];
    }
    if ($kategoriId === '') {
        $errors['kategori_id'] = ['Kategori produk wajib dipilih.'];
    }
    if ($satuanId === '') {
        $errors['satuan_dasar_id'] = ['Satuan dasar wajib dipilih.'];
    }
    if ($hargaJual === null || $hargaJual === '' || !is_numeric($hargaJual) || (float) $hargaJual < 0) {
        $errors['harga_jual'] = ['Harga jual wajib diisi dengan angka valid.'];
    }
    if ($stok === null || $stok === '' || !is_numeric($stok) || (float) $stok < 0) {
        $errors['stok'] = ['Stok awal wajib diisi (minimal 0).'];
    }

    return $errors;
}

function validateTransaksiInput(array $input): array
{
    $errors = [];
    $items = $input['items'] ?? [];
    $metode = trim((string) ($input['metode_bayar'] ?? 'tunai'));
    $jumlahBayar = $input['jumlah_bayar'] ?? 0;

    if (!is_array($items) || count($items) === 0) {
        $errors['items'] = ['Keranjang belanja masih kosong.'];
    } else {
        foreach ($items as $idx => $item) {
            if (empty($item['produk_id']) || empty($item['satuan_beli_id'])) {
                $errors['items'] = ['Data produk atau satuan pada keranjang tidak lengkap.'];
                break;
            }
            $qty = $item['qty_beli'] ?? 0;
            if (!is_numeric($qty) || (float) $qty <= 0) {
                $errors['items'] = ['Jumlah beli item ke-' . ($idx + 1) . ' harus lebih dari 0.'];
                break;
            }
        }
    }

    if (!in_array($metode, ['tunai', 'qris', 'transfer'], true)) {
        $errors['metode_bayar'] = ['Metode pembayaran tidak valid.'];
    }

    if (!is_numeric($jumlahBayar) || (float) $jumlahBayar < 0) {
        $errors['jumlah_bayar'] = ['Jumlah bayar tidak valid.'];
    }

    return $errors;
}
