-- Seed awal Master Satuan (dapat diubah/ditambah melalui aplikasi)
-- Grup berat: basis terkecil gram = 1 (1 ons = 100 gram, 1 kg = 1000 gram)
-- Grup jumlah: basis terkecil pcs = 1 (1 lusin = 12 pcs, 1 kodi = 20 pcs)
-- Grup volume: basis terkecil ml = 1 (1 liter = 1000 ml)

INSERT IGNORE INTO `kasir_satuan_datas` (`id`, `ksd_nama`, `ksd_kode`, `ksd_grup`, `ksd_faktor_dasar`, `ksd_created_at`, `ksd_updated_at`, `ksd_deleted_at`) VALUES
('01J00000000000000000000001', 'Gram', 'gr', 'berat', 1.0000, NOW(), NOW(), NULL),
('01J00000000000000000000002', 'Ons', 'ons', 'berat', 100.0000, NOW(), NOW(), NULL),
('01J00000000000000000000003', 'Kilogram', 'kg', 'berat', 1000.0000, NOW(), NOW(), NULL),
('01J00000000000000000000004', 'Pcs', 'pcs', 'jumlah', 1.0000, NOW(), NOW(), NULL),
('01J00000000000000000000005', 'Lusin', 'lsn', 'jumlah', 12.0000, NOW(), NOW(), NULL),
('01J00000000000000000000006', 'Kodi', 'kodi', 'jumlah', 20.0000, NOW(), NOW(), NULL),
('01J00000000000000000000007', 'Mililiter', 'ml', 'volume', 1.0000, NOW(), NOW(), NULL),
('01J00000000000000000000008', 'Liter', 'L', 'volume', 1000.0000, NOW(), NOW(), NULL);

-- Seed awal Kategori Produk
INSERT IGNORE INTO `kasir_kategori_datas` (`id`, `kkd_nama`, `kkd_keterangan`, `kkd_created_at`, `kkd_updated_at`, `kkd_deleted_at`) VALUES
('01J00000000000000000000101', 'Sembako', 'Bahan pokok harian', NOW(), NOW(), NULL),
('01J00000000000000000000102', 'Sayur & Buah', 'Produk segar timbangan', NOW(), NOW(), NULL),
('01J00000000000000000000103', 'Minuman & Kemasan', 'Produk satuan atau kemasan', NOW(), NOW(), NULL);
