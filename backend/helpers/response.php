<?php
declare(strict_types=1);

/**
 * Sends a standardized JSON response and exits.
 */
function jsonResponse(int $statusCode, bool $success, string $message, mixed $data = null, array $errors = []): never
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

    $payload = [
        'success' => $success,
        'message' => $message,
    ];

    if ($data !== null) {
        $payload['data'] = $data;
    }

    if (!empty($errors)) {
        $payload['errors'] = $errors;
    }

    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Logs structured error context to PHP error_log without exposing internals to users.
 */
function logAppError(string $msg, Throwable $e, array $context = []): void
{
    $entry = array_merge([
        'level' => 'error',
        'msg' => $msg,
        'error' => $e->getMessage(),
        'file' => $e->getFile() . ':' . $e->getLine(),
    ], $context);

    error_log('[KasirHeidy] ' . json_encode($entry, JSON_UNESCAPED_UNICODE));
}
