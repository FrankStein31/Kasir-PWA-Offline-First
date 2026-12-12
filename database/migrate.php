<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

$pdo = getDbConnection();
$files = glob(__DIR__ . '/migrations/*.sql');
sort($files);

foreach ($files as $file) {
    $sql = file_get_contents($file);
    if ($sql === false) {
        fwrite(STDERR, "Gagal membaca: {$file}\n");
        exit(1);
    }
    $pdo->exec($sql);
    echo "Migrasi selesai: " . basename($file) . "\n";
}
