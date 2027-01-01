<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Jakarta');

session_set_cookie_params([
    'lifetime' => 86400,
    'path' => '/',
    'httponly' => true,
    'samesite' => 'Lax',
]);
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/backend/config/app.php';
require_once __DIR__ . '/backend/config/database.php';
require_once __DIR__ . '/backend/helpers/ulid.php';
require_once __DIR__ . '/backend/helpers/response.php';
require_once __DIR__ . '/backend/controllers/kasir-controller.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = trim((string) ($_GET['action'] ?? ''));

$rawBody = file_get_contents('php://input');
$input = [];
if ($rawBody !== false && trim($rawBody) !== '') {
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) {
        $input = $decoded;
    }
} elseif (!empty($_POST)) {
    $input = $_POST;
}

if ($action === '' && isset($input['action'])) {
    $action = trim((string) $input['action']);
}

try {
    $pdo = getDbConnection();
    handleApiRequest($pdo, $action, $method, $input);
} catch (Throwable $e) {
    logAppError('API unhandled exception', $e, ['action' => $action, 'method' => $method]);
    jsonResponse(500, false, 'Terjadi kesalahan pada server. Silakan coba lagi.');
}
