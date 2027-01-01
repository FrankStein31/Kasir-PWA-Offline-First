<?php
declare(strict_types=1);

require_once __DIR__ . '/../repositories/admin-repository.php';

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

function serviceChangeAdminPassword(PDO $pdo, string $oldPass, string $newPass): void
{
    if (!serviceVerifyAdminPassword($pdo, $oldPass)) {
        throw new RuntimeException('Password admin lama tidak sesuai.');
    }
    if (mb_strlen($newPass) < 4) {
        throw new RuntimeException('Password baru minimal 4 karakter.');
    }
    $newHash = password_hash($newPass, PASSWORD_BCRYPT);
    repoSaveAdminValue($pdo, 'admin_password_hash', $newHash, date('Y-m-d H:i:s'));
}

function serviceIsFeatureEnabled(PDO $pdo, string $kode): bool
{
    $flags = repoGetFiturFlagsMap($pdo);
    if (!array_key_exists($kode, $flags)) {
        return true;
    }
    return (bool) $flags[$kode];
}

function serviceSaveFeatureFlags(PDO $pdo, array $flags): array
{
    $now = date('Y-m-d H:i:s');
    $validCodes = array_column(repoGetAllFiturKontrol($pdo), 'kode');
    $validMap = array_flip($validCodes);

    foreach ($flags as $kode => $enabled) {
        if (!isset($validMap[$kode])) {
            continue;
        }
        repoUpdateFiturAktif($pdo, (string) $kode, $enabled ? 1 : 0, $now);
    }

    return repoGetFiturFlagsMap($pdo);
}
