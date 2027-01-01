-- Tabel data admin (password hash & konfigurasi) dan kontrol fitur langganan
-- Standar: ULID CHAR(26) PK, kolom non-PK nullable, prefix singkatan nama tabel

CREATE TABLE IF NOT EXISTS `kasir_admin_datas` (
  `id` CHAR(26) NOT NULL,
  `kad_kunci` VARCHAR(80) NULL,
  `kad_nilai` TEXT NULL,
  `kad_created_at` DATETIME NULL,
  `kad_updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_kad_kunci` (`kad_kunci`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kasir_fitur_kontrol_datas` (
  `id` CHAR(26) NOT NULL,
  `kfk_kode` VARCHAR(60) NULL,
  `kfk_grup` VARCHAR(40) NULL,
  `kfk_label` VARCHAR(120) NULL,
  `kfk_aktif` TINYINT(1) NULL,
  `kfk_created_at` DATETIME NULL,
  `kfk_updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_kfk_kode` (`kfk_kode`),
  INDEX `idx_kfk_grup` (`kfk_grup`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `kasir_fitur_kontrol_datas` (`id`, `kfk_kode`, `kfk_grup`, `kfk_label`, `kfk_aktif`, `kfk_created_at`, `kfk_updated_at`) VALUES
('01J00000000000000000000301', 'product_create',     'produk',     'Tambah Produk',         1, NOW(), NOW()),
('01J00000000000000000000302', 'product_edit',       'produk',     'Ubah Produk',           1, NOW(), NOW()),
('01J00000000000000000000303', 'product_delete',     'produk',     'Hapus Produk',          1, NOW(), NOW()),
('01J00000000000000000000304', 'product_restock',    'produk',     'Tambah Stok',           1, NOW(), NOW()),
('01J00000000000000000000305', 'category_create',    'kategori',   'Tambah Kategori',       1, NOW(), NOW()),
('01J00000000000000000000306', 'category_edit',      'kategori',   'Ubah Kategori',         1, NOW(), NOW()),
('01J00000000000000000000307', 'category_delete',    'kategori',   'Hapus Kategori',        1, NOW(), NOW()),
('01J00000000000000000000308', 'unit_create',        'satuan',     'Tambah Satuan',         1, NOW(), NOW()),
('01J00000000000000000000309', 'unit_edit',          'satuan',     'Ubah Satuan',           1, NOW(), NOW()),
('01J00000000000000000000310', 'unit_delete',        'satuan',     'Hapus Satuan',          1, NOW(), NOW()),
('01J00000000000000000000311', 'transaction_create', 'transaksi',  'Transaksi Kasir',       1, NOW(), NOW()),
('01J00000000000000000000312', 'receipt_print',      'transaksi',  'Cetak Struk',           1, NOW(), NOW()),
('01J00000000000000000000313', 'settings_edit',      'pengaturan', 'Ubah Identitas & Logo', 1, NOW(), NOW());
