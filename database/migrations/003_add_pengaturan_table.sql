-- Tabel pengaturan aplikasi (identitas toko, logo, dan catatan struk)
CREATE TABLE IF NOT EXISTS `kasir_pengaturan_datas` (
  `id` CHAR(26) NOT NULL,
  `kpg_kunci` VARCHAR(80) NULL,
  `kpg_nilai` TEXT NULL,
  `kpg_created_at` DATETIME NULL,
  `kpg_updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_kpg_kunci` (`kpg_kunci`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `kasir_pengaturan_datas` (`id`, `kpg_kunci`, `kpg_nilai`, `kpg_created_at`, `kpg_updated_at`) VALUES
('01J00000000000000000000201', 'app_name', 'Kasir Heidy', NOW(), NOW()),
('01J00000000000000000000202', 'app_subtitle', 'Aplikasi Kasir Offline-First', NOW(), NOW()),
('01J00000000000000000000203', 'app_logo_url', 'icons/icon.png', NOW(), NOW()),
('01J00000000000000000000204', 'receipt_footer', 'Terima kasih telah berbelanja', NOW(), NOW());
