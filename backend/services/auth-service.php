<?php
declare(strict_types=1);

require_once __DIR__ . '/../repositories/tenant-repository.php';
require_once __DIR__ . '/admin-service.php';
require_once __DIR__ . '/../helpers/security.php';

function serviceValidateTenantUsername(string $username): void
{
    $len = mb_strlen($username);
    if ($len < 3 || $len > 50) {
        throw new RuntimeException('Username harus 3 sampai 50 karakter.');
    }
    if (!preg_match('/^[a-zA-Z0-9_.\-]+$/', $username)) {
        throw new RuntimeException('Username hanya boleh huruf, angka, titik, strip, atau underscore.');
    }
}

function serviceRegisterTenant(PDO $pdo, string $username, string $password, string $namaToko): array
{
    $username = trim($username);
    $namaToko = trim($namaToko) !== '' ? trim($namaToko) : $username;

    serviceValidateTenantUsername($username);
    if (mb_strlen($password) < 4) {
        throw new RuntimeException('Password minimal 4 karakter.');
    }

    $adminUsn = serviceGetAdminUsername($pdo);
    if (strcasecmp($username, $adminUsn) === 0) {
        throw new RuntimeException('Username tidak tersedia.');
    }

    if (repoFindTenantByUsername($pdo, $username) !== null) {
        throw new RuntimeException('Username sudah terdaftar.');
    }

    $tenantId = generateUlid();
    $now = date('Y-m-d H:i:s');

    $pdo->beginTransaction();
    try {
        repoCreateTenant($pdo, [
            'id' => $tenantId,
            'username' => $username,
            'nama_toko' => $namaToko,
            'password_hash' => password_hash($password, PASSWORD_BCRYPT),
            'password_enc' => vaultEncrypt($password),
            'aktif' => 1,
            'now' => $now,
        ]);
        repoSeedDefaultTenantData($pdo, $tenantId, $namaToko, $now);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    return [
        'id' => $tenantId,
        'username' => $username,
        'nama_toko' => $namaToko,
    ];
}

function serviceLogin(PDO $pdo, string $username, string $password): array
{
    $username = trim($username);
    if ($username === '' || $password === '') {
        throw new RuntimeException('Username dan password wajib diisi.');
    }

    // 1. Cek login Admin (default: 311202 / 311202)
    $adminUsn = serviceGetAdminUsername($pdo);
    if (hash_equals($adminUsn, $username) && serviceVerifyAdminPassword($pdo, $password)) {
        return [
            'role' => 'admin',
            'admin_username' => $adminUsn,
            'tenant' => null,
        ];
    }

    // 2. Cek login Tenant
    $tenant = repoFindTenantByUsername($pdo, $username);
    if ($tenant === null || !password_verify($password, (string) ($tenant['password_hash'] ?? ''))) {
        throw new RuntimeException('Username atau password salah.');
    }
    if ((int) ($tenant['aktif'] ?? 1) !== 1) {
        throw new RuntimeException('Akun toko ini sedang dinonaktifkan.');
    }

    // Auto-heal vault ktn_password_enc jika kosong (misal dari migrasi SQL manual) atau beda key
    $currentEnc = (string) ($tenant['password_enc'] ?? '');
    if ($currentEnc === '' || vaultDecrypt($currentEnc) !== $password) {
        $newEnc = vaultEncrypt($password);
        if ($newEnc !== '') {
            try {
                $uStmt = $pdo->prepare(
                    'UPDATE kasir_tenant_datas SET ktn_password_enc = :enc, ktn_updated_at = :now WHERE id = :id'
                );
                $uStmt->execute([
                    ':enc' => $newEnc,
                    ':now' => date('Y-m-d H:i:s'),
                    ':id' => $tenant['id'],
                ]);
            } catch (Throwable $e) {
                // Non-fatal
            }
        }
    }

    return [
        'role' => 'tenant',
        'admin_username' => null,
        'tenant' => [
            'id' => (string) $tenant['id'],
            'username' => (string) $tenant['username'],
            'nama_toko' => (string) ($tenant['nama_toko'] ?: $tenant['username']),
        ],
    ];
}

function serviceUpdateTenantAccount(PDO $pdo, string $tenantId, string $username, ?string $newPassword = null): array
{
    $tenant = repoFindTenantById($pdo, $tenantId);
    if ($tenant === null) {
        throw new RuntimeException('Akun toko tidak ditemukan.');
    }

    $username = trim($username);
    serviceValidateTenantUsername($username);

    $adminUsn = serviceGetAdminUsername($pdo);
    if (strcasecmp($username, $adminUsn) === 0) {
        throw new RuntimeException('Username tidak tersedia.');
    }

    $existing = repoFindTenantByUsername($pdo, $username);
    if ($existing !== null && (string) $existing['id'] !== $tenantId) {
        throw new RuntimeException('Username sudah digunakan toko lain.');
    }

    $payload = [
        'username' => $username,
        'nama_toko' => (string) ($tenant['nama_toko'] ?: $username),
        'now' => date('Y-m-d H:i:s'),
    ];

    if ($newPassword !== null && $newPassword !== '') {
        if (mb_strlen($newPassword) < 4) {
            throw new RuntimeException('Password baru minimal 4 karakter.');
        }
        $payload['password_hash'] = password_hash($newPassword, PASSWORD_BCRYPT);
        $payload['password_enc'] = vaultEncrypt($newPassword);
    }

    repoUpdateTenant($pdo, $tenantId, $payload);

    // Sinkronkan username di remember token agar tetap konsisten
    try {
        $stmt = $pdo->prepare('UPDATE kasir_remember_token_datas SET krt_username = :usn WHERE krt_tenant_id = :tid');
        $stmt->execute([':usn' => $username, ':tid' => $tenantId]);
    } catch (Throwable $e) {
        // Abaikan jika gagal update token non-kritis
    }

    return [
        'id' => $tenantId,
        'username' => $username,
        'nama_toko' => (string) ($tenant['nama_toko'] ?: $username),
    ];
}
