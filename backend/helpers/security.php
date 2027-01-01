<?php
declare(strict_types=1);

/**
 * Modul Keamanan & Vault Kredensial Multi-Tenant
 * - Session cookie hardening (HttpOnly, SameSite=Lax, Secure on HTTPS)
 * - Bcrypt password_hash untuk verifikasi login + AES-256-GCM vault untuk tampilan password oleh Admin
 * - Remember Token permanen (HttpOnly cookie + header X-Auth-Token) agar PWA tidak ter-logout saat offline
 */

function isHttpsRequest(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https') {
        return true;
    }
    if (!empty($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    return false;
}

function startHardenedSession(int $lifetimeSeconds = 2592000): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');
    ini_set('session.gc_maxlifetime', (string) $lifetimeSeconds);
    session_set_cookie_params([
        'lifetime' => $lifetimeSeconds,
        'path' => '/',
        'secure' => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function getRequestHeaderValue(string $headerName): string
{
    $serverKey = 'HTTP_' . strtoupper(str_replace('-', '_', $headerName));
    if (!empty($_SERVER[$serverKey])) {
        return trim((string) $_SERVER[$serverKey]);
    }
    if (function_exists('getallheaders')) {
        $target = strtolower($headerName);
        foreach (getallheaders() as $k => $v) {
            if (strtolower((string) $k) === $target) {
                return trim((string) $v);
            }
        }
    }
    return '';
}

function getVaultKey(): string
{
    $envHex = trim((string) ($_ENV['APP_VAULT_KEY'] ?? getenv('APP_VAULT_KEY') ?: ''));
    if (strlen($envHex) === 64 && ctype_xdigit($envHex)) {
        $bin = hex2bin($envHex);
        if ($bin !== false) {
            return $bin;
        }
    }

    $configDir = dirname(__DIR__) . '/config';
    $keyFile = $configDir . '/.vault_key';
    if (is_file($keyFile)) {
        $hex = trim((string) @file_get_contents($keyFile));
        if (strlen($hex) === 64 && ctype_xdigit($hex)) {
            $bin = hex2bin($hex);
            if ($bin !== false) {
                return $bin;
            }
        }
    }

    // Fallback deterministik berbasis konfigurasi DB agar tidak hilang saat re-upload ke hosting
    $seed = implode('|', [
        defined('DB_HOST') ? DB_HOST : ($_ENV['DB_HOST'] ?? '127.0.0.1'),
        defined('DB_NAME') ? DB_NAME : ($_ENV['DB_DATABASE'] ?? 'kasir_heidy'),
        defined('DB_USER') ? DB_USER : ($_ENV['DB_USERNAME'] ?? 'root'),
        'kasir_pwa_vault_v1',
    ]);
    $raw = hash('sha256', $seed, true);
    @file_put_contents($keyFile, bin2hex($raw));
    @chmod($keyFile, 0600);
    return $raw;
}

function vaultEncrypt(string $plaintext): string
{
    if ($plaintext === '' || !function_exists('openssl_encrypt')) {
        return '';
    }
    $key = getVaultKey();
    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
    if ($cipher === false) {
        return '';
    }
    return base64_encode($iv . $tag . $cipher);
}

function vaultDecrypt(?string $encoded): string
{
    if ($encoded === null || $encoded === '' || !function_exists('openssl_decrypt')) {
        return '';
    }
    $raw = base64_decode($encoded, true);
    if ($raw === false || strlen($raw) < 28) {
        return '';
    }
    $key = getVaultKey();
    $iv = substr($raw, 0, 12);
    $tag = substr($raw, 12, 16);
    $cipher = substr($raw, 28);
    $plain = openssl_decrypt($cipher, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    return $plain !== false ? $plain : '';
}

function enforceAuthEpoch(): bool
{
    $expected = defined('AUTH_EPOCH') ? AUTH_EPOCH : 'mt-v2';
    $hasAnyAuth = !empty($_SESSION['kasir_tenant_id']) || !empty($_SESSION['kasir_admin_auth']);
    if ($hasAnyAuth && ($_SESSION['kasir_auth_epoch'] ?? '') !== $expected) {
        $_SESSION = [];
        setcookie('kasir_remember', '', [
            'expires' => time() - 3600,
            'path' => '/',
            'secure' => isHttpsRequest(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        return true;
    }
    return false;
}

function getHeaderRememberToken(): string
{
    $tok = getRequestHeaderValue('X-Auth-Token');
    return preg_match('/^[a-f0-9]{64}$/', $tok) ? $tok : '';
}

function issueRememberToken(PDO $pdo, ?string $tenantId, string $username, bool $isAdmin = false): string
{
    $rawToken = bin2hex(random_bytes(32));
    $epoch = defined('AUTH_EPOCH') ? AUTH_EPOCH : 'mt-v2';
    $hash = hash('sha256', $epoch . ':' . $rawToken);
    $now = date('Y-m-d H:i:s');

    try {
        $stmt = $pdo->prepare(
            'INSERT INTO kasir_remember_token_datas (id, krt_token_hash, krt_tenant_id, krt_username, krt_is_admin, krt_created_at)
             VALUES (:id, :hash, :tenant_id, :username, :is_admin, :now)'
        );
        $stmt->execute([
            ':id' => generateUlid(),
            ':hash' => $hash,
            ':tenant_id' => $tenantId,
            ':username' => $username,
            ':is_admin' => $isAdmin ? 1 : 0,
            ':now' => $now,
        ]);
    } catch (Throwable $e) {
        // Tetap lanjut dengan PHP session jika tabel belum tersedia
    }

    $tenYears = time() + (10 * 365 * 24 * 60 * 60);
    setcookie('kasir_remember', $rawToken, [
        'expires' => $tenYears,
        'path' => '/',
        'secure' => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    return $rawToken;
}

function restoreSessionFromRememberToken(PDO $pdo): void
{
    if (!empty($_SESSION['kasir_tenant_id']) || !empty($_SESSION['kasir_admin_auth'])) {
        return;
    }

    $rawToken = getHeaderRememberToken();
    if ($rawToken === '' && !empty($_COOKIE['kasir_remember'])) {
        $cand = trim((string) $_COOKIE['kasir_remember']);
        if (preg_match('/^[a-f0-9]{64}$/', $cand)) {
            $rawToken = $cand;
        }
    }
    if ($rawToken === '') {
        return;
    }

    try {
        $epoch = defined('AUTH_EPOCH') ? AUTH_EPOCH : 'mt-v2';
        $hash = hash('sha256', $epoch . ':' . $rawToken);
        $stmt = $pdo->prepare(
            'SELECT krt_tenant_id, krt_username, krt_is_admin
             FROM kasir_remember_token_datas
             WHERE krt_token_hash = :hash
             LIMIT 1'
        );
        $stmt->execute([':hash' => $hash]);
        $row = $stmt->fetch();
        if (!$row) {
            return;
        }

        if (!empty($row['krt_is_admin'])) {
            $_SESSION['kasir_admin_auth'] = true;
            $_SESSION['kasir_admin_username'] = (string) ($row['krt_username'] ?? '311202');
            $_SESSION['kasir_auth_epoch'] = $epoch;
        } elseif (!empty($row['krt_tenant_id'])) {
            $tStmt = $pdo->prepare(
                'SELECT id, ktn_username, ktn_nama_toko
                 FROM kasir_tenant_datas
                 WHERE id = :id AND ktn_deleted_at IS NULL AND COALESCE(ktn_aktif, 1) = 1
                 LIMIT 1'
            );
            $tStmt->execute([':id' => $row['krt_tenant_id']]);
            $tenant = $tStmt->fetch();
            if ($tenant) {
                $_SESSION['kasir_tenant_id'] = (string) $tenant['id'];
                $_SESSION['kasir_tenant_username'] = (string) $tenant['ktn_username'];
                $_SESSION['kasir_tenant_nama_toko'] = (string) ($tenant['ktn_nama_toko'] ?: $tenant['ktn_username']);
                $_SESSION['kasir_auth_epoch'] = $epoch;
            }
        }
    } catch (Throwable $e) {
        // Abaikan jika tabel belum dimigrasi
    }
}

function revokeRememberToken(PDO $pdo): void
{
    $candidates = [];
    $hdr = getHeaderRememberToken();
    if ($hdr !== '') {
        $candidates[] = $hdr;
    }
    if (!empty($_COOKIE['kasir_remember'])) {
        $cand = trim((string) $_COOKIE['kasir_remember']);
        if (preg_match('/^[a-f0-9]{64}$/', $cand)) {
            $candidates[] = $cand;
        }
    }

    $epoch = defined('AUTH_EPOCH') ? AUTH_EPOCH : 'mt-v2';
    foreach ($candidates as $raw) {
        try {
            $stmt = $pdo->prepare('DELETE FROM kasir_remember_token_datas WHERE krt_token_hash IN (:h1, :h2)');
            $stmt->execute([
                ':h1' => hash('sha256', $epoch . ':' . $raw),
                ':h2' => hash('sha256', $raw),
            ]);
        } catch (Throwable $e) {
            // Abaikan
        }
    }

    setcookie('kasir_remember', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}
