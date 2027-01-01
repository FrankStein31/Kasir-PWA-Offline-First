<?php
declare(strict_types=1);

require_once __DIR__ . '/../repositories/admin-repository.php';
require_once __DIR__ . '/../repositories/tenant-repository.php';
require_once __DIR__ . '/../helpers/security.php';

function serviceGetAdminUsername(PDO $pdo): string
{
    $usn = repoGetAdminValue($pdo, 'admin_username');
    if ($usn === null || trim($usn) === '') {
        $usn = '311202';
        repoSaveAdminValue($pdo, 'admin_username', $usn, date('Y-m-d H:i:s'));
    }
    return $usn;
}

function serviceEnsureDefaultAdminPassword(PDO $pdo): string
{
    $hash = repoGetAdminValue($pdo, 'admin_password_hash');
    if ($hash === null || $hash === '') {
        $hash = password_hash('311202', PASSWORD_BCRYPT);
        repoSaveAdminValue($pdo, 'admin_password_hash', $hash, date('Y-m-d H:i:s'));
    }
    return $hash;
}

function serviceVerifyAdminPassword(PDO $pdo, string $password): bool
{
    if ($password === '') {
        return false;
    }
    $hash = serviceEnsureDefaultAdminPassword($pdo);
    return password_verify($password, $hash);
}

function serviceChangeAdminCredentials(PDO $pdo, string $oldPass, ?string $newUsername = null, ?string $newPass = null): array
{
    if (!serviceVerifyAdminPassword($pdo, $oldPass)) {
        throw new RuntimeException('Password admin lama tidak sesuai.');
    }

    $now = date('Y-m-d H:i:s');
    $currentUsn = serviceGetAdminUsername($pdo);

    if ($newUsername !== null && trim($newUsername) !== '') {
        $cleanUsn = trim($newUsername);
        if (mb_strlen($cleanUsn) < 3 || mb_strlen($cleanUsn) > 50) {
            throw new RuntimeException('Username admin harus 3 sampai 50 karakter.');
        }
        repoSaveAdminValue($pdo, 'admin_username', $cleanUsn, $now);
        $currentUsn = $cleanUsn;
    }

    if ($newPass !== null && $newPass !== '') {
        if (mb_strlen($newPass) < 4) {
            throw new RuntimeException('Password baru minimal 4 karakter.');
        }
        $newHash = password_hash($newPass, PASSWORD_BCRYPT);
        repoSaveAdminValue($pdo, 'admin_password_hash', $newHash, $now);
    }

    return ['admin_username' => $currentUsn];
}

function serviceChangeAdminPassword(PDO $pdo, string $oldPass, string $newPass): void
{
    serviceChangeAdminCredentials($pdo, $oldPass, null, $newPass);
}

function serviceIsFeatureEnabled(PDO $pdo, string $tenantId, string $kode): bool
{
    $flags = repoGetFiturFlagsMap($pdo, $tenantId);
    if (!array_key_exists($kode, $flags)) {
        return true;
    }
    return (bool) $flags[$kode];
}

function serviceSaveFeatureFlags(PDO $pdo, string $tenantId, array $flags): array
{
    $now = date('Y-m-d H:i:s');
    $validCodes = array_column(repoGetAllFiturKontrol($pdo, $tenantId), 'kode');
    $validMap = array_flip($validCodes);

    foreach ($flags as $kode => $enabled) {
        if (!isset($validMap[$kode])) {
            continue;
        }
        repoUpdateFiturAktif($pdo, $tenantId, (string) $kode, $enabled ? 1 : 0, $now);
    }

    return repoGetFiturFlagsMap($pdo, $tenantId);
}

function serviceAdminListTenants(PDO $pdo): array
{
    $rows = repoFindAllTenants($pdo);
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => (string) $row['id'],
            'username' => (string) $row['username'],
            'nama_toko' => (string) ($row['nama_toko'] ?: $row['username']),
            'password' => vaultDecrypt($row['password_enc'] ?? ''),
            'aktif' => (int) ($row['aktif'] ?? 1),
            'produk_count' => (int) ($row['produk_count'] ?? 0),
            'transaksi_count' => (int) ($row['transaksi_count'] ?? 0),
            'fitur_aktif_count' => (int) ($row['fitur_aktif_count'] ?? 0),
            'fitur_total_count' => (int) ($row['fitur_total_count'] ?? 13),
            'created_at' => $row['created_at'] ?? null,
        ];
    }
    return $result;
}

function serviceAdminUpdateTenant(PDO $pdo, string $id, string $username, string $namaToko, ?string $newPassword = null): array
{
    $tenant = repoFindTenantById($pdo, $id);
    if ($tenant === null) {
        throw new RuntimeException('Tenant tidak ditemukan.');
    }

    $username = trim($username);
    $namaToko = trim($namaToko) !== '' ? trim($namaToko) : $username;

    if (mb_strlen($username) < 3 || mb_strlen($username) > 50) {
        throw new RuntimeException('Username harus 3 sampai 50 karakter.');
    }
    if (!preg_match('/^[a-zA-Z0-9_.\-]+$/', $username)) {
        throw new RuntimeException('Username hanya boleh huruf, angka, titik, strip, atau underscore.');
    }

    $adminUsn = serviceGetAdminUsername($pdo);
    if (strcasecmp($username, $adminUsn) === 0) {
        throw new RuntimeException('Username tidak boleh sama dengan username admin.');
    }

    $existing = repoFindTenantByUsername($pdo, $username);
    if ($existing !== null && (string) $existing['id'] !== $id) {
        throw new RuntimeException('Username sudah dipakai tenant lain.');
    }

    $payload = [
        'username' => $username,
        'nama_toko' => $namaToko,
        'now' => date('Y-m-d H:i:s'),
    ];

    if ($newPassword !== null && $newPassword !== '') {
        if (mb_strlen($newPassword) < 4) {
            throw new RuntimeException('Password baru minimal 4 karakter.');
        }
        $payload['password_hash'] = password_hash($newPassword, PASSWORD_BCRYPT);
        $payload['password_enc'] = vaultEncrypt($newPassword);
    }

    repoUpdateTenant($pdo, $id, $payload);

    $updated = repoFindTenantById($pdo, $id);
    return [
        'id' => (string) $updated['id'],
        'username' => (string) $updated['username'],
        'nama_toko' => (string) ($updated['nama_toko'] ?: $updated['username']),
        'password' => vaultDecrypt($updated['password_enc'] ?? ''),
    ];
}

function serviceAdminDeleteTenant(PDO $pdo, string $id): void
{
    $tenant = repoFindTenantById($pdo, $id);
    if ($tenant === null) {
        throw new RuntimeException('Tenant tidak ditemukan.');
    }
    repoDeleteTenant($pdo, $id);
}
