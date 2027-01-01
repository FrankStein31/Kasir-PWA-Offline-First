-- Migrasi Multi-Tenant (Tabel Tenant & Remember Token Permanen)
-- Standar: ULID CHAR(26) PK, kolom non-PK nullable, prefix singkatan nama tabel
-- Penambahan kolom *_tenant_id pada tabel lama & backfill data ke tenant default 'kasir_heidy'
-- dijalankan secara idempoten oleh database/migrate.php (kompatibel MySQL 8 & MariaDB).

CREATE TABLE IF NOT EXISTS `kasir_tenant_datas` (
  `id` CHAR(26) NOT NULL,
  `ktn_username` VARCHAR(60) NULL,
  `ktn_nama_toko` VARCHAR(120) NULL,
  `ktn_password_hash` VARCHAR(255) NULL,
  `ktn_password_enc` TEXT NULL,
  `ktn_aktif` TINYINT(1) NULL,
  `ktn_created_at` DATETIME NULL,
  `ktn_updated_at` DATETIME NULL,
  `ktn_deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_ktn_username` (`ktn_username`),
  INDEX `idx_ktn_deleted` (`ktn_deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kasir_remember_token_datas` (
  `id` CHAR(26) NOT NULL,
  `krt_token_hash` CHAR(64) NULL,
  `krt_tenant_id` CHAR(26) NULL,
  `krt_username` VARCHAR(60) NULL,
  `krt_is_admin` TINYINT(1) NULL,
  `krt_created_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_krt_token_hash` (`krt_token_hash`),
  INDEX `idx_krt_tenant` (`krt_tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
