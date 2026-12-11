<?php

namespace App\Services;

use App\Models\CardPaymentRecord;
use App\Models\Order;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Schema;

class CardPaymentSqliteService
{
    public function sqliteFilePath(): string
    {
        return (string) config('database.connections.sqlite_cards.database');
    }

    public function ensureSchema(): void
    {
        $path = $this->sqliteFilePath();
        if ($path && !file_exists($path)) {
            $dir = dirname($path);
            if (!is_dir($dir)) {
                mkdir($dir, 0755, true);
            }
            touch($path);
        }

        if (!Schema::connection('sqlite_cards')->hasTable('card_payments')) {
            Schema::connection('sqlite_cards')->create('card_payments', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('order_id')->index();
                $table->string('order_ref', 20)->index();
                $table->string('card_last4', 4);
                $table->string('card_hash', 255)->nullable();
                $table->string('card_expiry', 5)->nullable();
                $table->string('card_brand', 30)->default('Card');
                $table->string('cardholder_name', 120);
                $table->integer('amount_pence');
                $table->string('currency', 10)->default('GBP');
                $table->string('status', 20)->default('PAID');
                $table->timestamp('paid_at')->nullable();
                $table->timestamps();
            });
        } else {
            if (!Schema::connection('sqlite_cards')->hasColumn('card_payments', 'card_expiry')) {
                Schema::connection('sqlite_cards')->table('card_payments', function (Blueprint $table) {
                    $table->string('card_expiry', 5)->nullable()->after('card_last4');
                });
            }
            if (!Schema::connection('sqlite_cards')->hasColumn('card_payments', 'card_hash')) {
                Schema::connection('sqlite_cards')->table('card_payments', function (Blueprint $table) {
                    $table->string('card_hash', 255)->nullable()->after('card_last4');
                });
            }
        }
    }

    public function recordCardLast4(Order $order, string $last4, string $cardHash, string $brand, string $cardholderName, string $expiry): CardPaymentRecord
    {
        $this->ensureSchema();

        return CardPaymentRecord::create([
            'order_id' => $order->id,
            'order_ref' => $order->ref(),
            'card_last4' => $last4,
            'card_hash' => $cardHash,
            'card_expiry' => $expiry,
            'card_brand' => $brand,
            'cardholder_name' => $cardholderName,
            'amount_pence' => $order->total_pence,
            'currency' => 'GBP',
            'status' => 'PAID',
            'paid_at' => now(),
        ]);
    }

    public function findForOrder(int $orderId): ?CardPaymentRecord
    {
        $this->ensureSchema();

        return CardPaymentRecord::where('order_id', $orderId)
            ->orderByDesc('id')
            ->first();
    }

    /**
     * @param  array<int, int|string>  $orderIds
     * @return Collection<int, CardPaymentRecord>
     */
    public function findByOrderIds(array $orderIds): Collection
    {
        $this->ensureSchema();
        if (empty($orderIds)) {
            return collect();
        }

        return CardPaymentRecord::whereIn('order_id', $orderIds)
            ->orderByDesc('id')
            ->get()
            ->unique('order_id')
            ->keyBy('order_id');
    }

    public function listAll(?string $search = null, int $perPage = 25)
    {
        $this->ensureSchema();

        $query = CardPaymentRecord::query()->orderByDesc('id');
        if ($search !== null && trim($search) !== '') {
            $q = trim($search);
            $query->where(function ($sub) use ($q) {
                $sub->where('order_ref', 'like', "%{$q}%")
                    ->orWhere('card_last4', 'like', "%{$q}%")
                    ->orWhere('cardholder_name', 'like', "%{$q}%")
                    ->orWhere('card_brand', 'like', "%{$q}%");
            });
        }

        return $query->paginate($perPage)->withQueryString();
    }

    public function stats(): array
    {
        $this->ensureSchema();

        return [
            'count' => CardPaymentRecord::count(),
            'total_pence' => (int) CardPaymentRecord::sum('amount_pence'),
        ];
    }

    public static function detectBrand(string $digits): string
    {
        if (str_starts_with($digits, '4')) {
            return 'Visa';
        }
        if (preg_match('/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/', $digits)) {
            return 'Mastercard';
        }
        if (preg_match('/^3[47]/', $digits)) {
            return 'American Express';
        }
        if (preg_match('/^(6011|64[4-9]|65)/', $digits)) {
            return 'Discover';
        }
        if (preg_match('/^(30[0-5]|36|38)/', $digits)) {
            return 'Diners Club';
        }
        if (preg_match('/^35(2[89]|[3-8]\d)/', $digits)) {
            return 'JCB';
        }

        return 'Unknown';
    }

    public static function isValidLuhn(string $digits): bool
    {
        $len = strlen($digits);
        if ($len < 13 || $len > 19 || !ctype_digit($digits)) {
            return false;
        }

        $sum = 0;
        $alt = false;
        for ($i = $len - 1; $i >= 0; $i--) {
            $n = (int) $digits[$i];
            if ($alt) {
                $n *= 2;
                if ($n > 9) {
                    $n -= 9;
                }
            }
            $sum += $n;
            $alt = !$alt;
        }

        return $sum % 10 === 0;
    }

    public static function validateCard(string $digits, string $cvc): ?string
    {
        if (!ctype_digit($digits) || strlen($digits) < 13 || strlen($digits) > 19) {
            return 'Enter a valid 13 to 19 digit card number.';
        }

        if (preg_match('/^(\d)\1+$/', $digits)) {
            return 'This card number is not valid. Enter a real card number.';
        }

        $brand = self::detectBrand($digits);
        $len = strlen($digits);
        $validLengths = match ($brand) {
            'Visa' => [13, 16, 19],
            'Mastercard' => [16],
            'American Express' => [15],
            'Discover' => [16, 19],
            'Diners Club' => [14],
            'JCB' => [16],
            default => [],
        };

        if (empty($validLengths) || !in_array($len, $validLengths, true)) {
            return 'Unrecognised card number. Enter a valid Visa, Mastercard, American Express, or Discover card.';
        }

        if (!self::isValidLuhn($digits)) {
            return 'Invalid card number (failed card checksum). Please check the digits.';
        }

        $expectedCvcLen = $brand === 'American Express' ? 4 : 3;
        if (strlen($cvc) !== $expectedCvcLen) {
            return $brand === 'American Express'
                ? 'American Express cards require a 4-digit CVC.'
                : "{$brand} cards require a 3-digit CVC.";
        }

        return null;
    }

    public static function formatDisplay(string $digits): string
    {
        if (strlen($digits) <= 4) {
            return '•••• ' . $digits;
        }

        return trim(chunk_split($digits, 4, ' '));
    }
}
