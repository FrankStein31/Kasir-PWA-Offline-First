<?php
declare(strict_types=1);

/**
 * Generates a 26-character Crockford Base32 ULID (lexicographically sortable).
 */
function generateUlid(): string
{
    static $alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    $timeMs = (int) floor(microtime(true) * 1000);

    $timeChars = '';
    for ($i = 9; $i >= 0; $i--) {
        $mod = $timeMs % 32;
        $timeChars = $alphabet[$mod] . $timeChars;
        $timeMs = (int) floor($timeMs / 32);
    }

    $randomBytes = random_bytes(10);
    $randChars = '';
    $bitBuffer = 0;
    $bitCount = 0;

    for ($i = 0; $i < 10; $i++) {
        $bitBuffer = ($bitBuffer << 8) | ord($randomBytes[$i]);
        $bitCount += 8;
        while ($bitCount >= 5) {
            $bitCount -= 5;
            $index = ($bitBuffer >> $bitCount) & 31;
            $randChars .= $alphabet[$index];
        }
    }

    return $timeChars . substr($randChars, 0, 16);
}
