<?php
declare(strict_types=1);

require_once __DIR__ . '/backend/config/app.php';
require_once __DIR__ . '/backend/config/database.php';
require_once __DIR__ . '/backend/helpers/ulid.php';
require_once __DIR__ . '/backend/helpers/security.php';
require_once __DIR__ . '/backend/repositories/pengaturan-repository.php';
require_once __DIR__ . '/backend/repositories/admin-repository.php';

startHardenedSession(30 * 24 * 60 * 60);

$appSettings = [
    'app_name' => 'Kasir PWA',
    'app_subtitle' => 'Aplikasi Kasir Offline-First',
    'app_logo_url' => 'icons/icon.png',
    'receipt_footer' => 'Terima kasih telah berbelanja',
];
$featureFlags = [];
foreach (getDefaultFiturKontrolList() as $row) {
    $featureFlags[$row['kode']] = true;
}

$auth = [
    'authenticated' => false,
    'role' => null,
    'tenant' => null,
    'adminUsername' => null,
];

$forceClearAuth = enforceAuthEpoch();

try {
    $pdo = getDbConnection();
    restoreSessionFromRememberToken($pdo);

    if (!empty($_SESSION['kasir_tenant_id'])) {
        $tenantId = (string) $_SESSION['kasir_tenant_id'];
        $appSettings = repoGetAllPengaturan($pdo, $tenantId);
        $featureFlags = repoGetFiturFlagsMap($pdo, $tenantId);
        $auth = [
            'authenticated' => true,
            'role' => 'tenant',
            'tenant' => [
                'id' => $tenantId,
                'username' => (string) ($_SESSION['kasir_tenant_username'] ?? ''),
                'nama_toko' => (string) ($_SESSION['kasir_tenant_nama_toko'] ?? $appSettings['app_name']),
            ],
            'adminUsername' => !empty($_SESSION['kasir_admin_auth']) ? (string) ($_SESSION['kasir_admin_username'] ?? '311202') : null,
        ];
    } elseif (!empty($_SESSION['kasir_admin_auth'])) {
        $auth = [
            'authenticated' => true,
            'role' => 'admin',
            'tenant' => null,
            'adminUsername' => (string) ($_SESSION['kasir_admin_username'] ?? '311202'),
        ];
    }
} catch (Throwable $e) {
    // Tetap berjalan menggunakan pengaturan default saat offline/DB belum siap
}

$appName = $appSettings['app_name'] ?: 'Kasir PWA';
$appLogo = $appSettings['app_logo_url'] ?: 'icons/icon.png';

$manifestJson = json_encode([
    'name' => $appName,
    'short_name' => $appName,
    'description' => 'Aplikasi Kasir PWA Offline-First dengan konversi satuan otomatis.',
    'start_url' => './',
    'scope' => './',
    'display' => 'standalone',
    'orientation' => 'portrait',
    'background_color' => '#E6EBF2',
    'theme_color' => '#0EA5E9',
    'icons' => [
        ['src' => $appLogo, 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
        ['src' => $appLogo, 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable any'],
    ],
]);
$manifestBase64 = base64_encode($manifestJson ?: '{}');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
    <meta name="robots" content="noindex, nofollow">
    <title><?php echo htmlspecialchars($appName); ?></title>
    <link rel="manifest" href="data:application/manifest+json;base64,<?php echo $manifestBase64; ?>">
    <meta name="theme-color" content="#E6EBF2">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <link rel="icon" type="image/png" href="<?php echo htmlspecialchars($appLogo); ?>">
    <link rel="apple-touch-icon" href="<?php echo htmlspecialchars($appLogo); ?>">
    <link rel="stylesheet" href="css/style.css">
    <link rel="stylesheet" href="css/print-receipt.css" media="print">
    <script>
        (function () {
            var pref = localStorage.getItem('kasir_theme') || 'auto';
            var resolved = pref === 'auto'
                ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
                : pref;
            document.documentElement.setAttribute('data-theme', resolved);
            var tc = document.querySelector('meta[name="theme-color"]');
            if (tc) tc.setAttribute('content', resolved === 'dark' ? '#1B1F27' : '#E6EBF2');
        })();
        window.__KASIR_BOOTSTRAP__ = <?php echo json_encode([
            'appVersion' => APP_VERSION,
            'auth' => $auth,
            'forceClearAuth' => $forceClearAuth || !$auth['authenticated'],
            'settings' => $appSettings,
            'featureFlags' => $featureFlags,
        ]); ?>;
    </script>
</head>
<body>
    <div id="app-root" class="app-shell"></div>
    <div id="toast-container" class="toast-container" aria-live="polite"></div>
    <div id="modal-root"></div>
    <div id="print-receipt-root" class="print-only" aria-hidden="true"></div>

    <script src="js/vendor/dexie.min.js"></script>
    <script src="js/vendor/chart.umd.min.js"></script>
    <script src="js/icons.js"></script>
    <script src="js/i18n.js"></script>
    <script src="js/db.js"></script>
    <script src="js/api.js"></script>
    <script src="js/sync.js"></script>
    <script src="js/konversi.js"></script>
    <script src="js/print.js"></script>
    <script src="js/app.js"></script>
    <script src="js/sw-register.js"></script>
</body>
</html>
