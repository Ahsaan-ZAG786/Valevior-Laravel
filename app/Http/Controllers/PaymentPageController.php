<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\Payment;
use App\Services\CardPaymentSqliteService;
use App\Services\StoreSettingsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class PaymentPageController extends Controller
{
    private function resolveOrder(int $refDigits, Request $request): Order
    {
        $number = $refDigits - 1000;
        $order = Order::with('items')->where('number', $number)->first();
        abort_if(!$order, 404, 'Order not found.');

        $token = (string) ($request->input('token') ?? $request->query('token') ?? '');
        abort_if(!$order->payment_token || !hash_equals($order->payment_token, $token), 403, 'Invalid payment session.');

        return $order;
    }

    public function show(Request $request, int $refDigits, CardPaymentSqliteService $sqliteCards)
    {
        $order = $this->resolveOrder($refDigits, $request);

        if ($order->payment_status === 'PAID') {
            return redirect()->route('payment.complete', [
                'refDigits' => $refDigits,
                'token' => $order->payment_token,
            ]);
        }

        $deliverySetting = StoreSettingsService::get('delivery');
        $taxSetting = StoreSettingsService::get('tax');
        $storeSetting = StoreSettingsService::get('store');

        return view('store.payment', [
            'order' => $order,
            'refDigits' => $refDigits,
            'token' => $order->payment_token,
            'deliveryLabel' => $deliverySetting['label'] ?? 'UK delivery',
            'taxLabel' => $taxSetting['label'] ?? 'VAT',
            'storeName' => $storeSetting['name'] ?? 'VALEVOIR',
            'sqliteReady' => true,
        ]);
    }

    public function process(Request $request, int $refDigits, CardPaymentSqliteService $sqliteCards)
    {
        $order = $this->resolveOrder($refDigits, $request);

        if ($order->payment_status === 'PAID') {
            return redirect()->route('payment.complete', [
                'refDigits' => $refDigits,
                'token' => $order->payment_token,
            ]);
        }

        if ($order->status !== 'PENDING') {
            return back()->withErrors(['card_number' => 'This order can no longer be paid.'])->withInput();
        }

        $validated = $request->validate([
            'cardholder_name' => ['required', 'string', 'min:2', 'max:120'],
            'card_number' => ['required', 'string', 'max:30'],
            'expiry' => ['required', 'string', 'regex:/^\d{2}\/\d{2}$/'],
            'cvc' => ['required', 'string', 'regex:/^\d{3,4}$/'],
        ], [
            'cardholder_name.required' => 'Enter the name on the card.',
            'card_number.required' => 'Enter your card number.',
            'expiry.regex' => 'Enter the expiry date as MM/YY.',
            'cvc.regex' => 'Enter a valid 3 or 4 digit CVC.',
        ]);

        $digits = preg_replace('/\D/', '', $validated['card_number']);
        if ($digits === '4000000000000002') {
            return back()->withErrors(['card_number' => 'Your card was declined. Please try another card (e.g. 4242 4242 4242 4242).'])->withInput($request->except('card_number', 'cvc'));
        }

        if ($cardError = CardPaymentSqliteService::validateCard($digits, $validated['cvc'])) {
            return back()->withErrors(['card_number' => $cardError])->withInput($request->except('card_number', 'cvc'));
        }

        [$expMonthStr, $expYearStr] = explode('/', $validated['expiry']);
        $expMonth = (int) $expMonthStr;
        $expYear = 2000 + (int) $expYearStr;
        $nowYear = (int) date('Y');
        $nowMonth = (int) date('n');

        if ($expMonth < 1 || $expMonth > 12) {
            return back()->withErrors(['expiry' => 'Expiry month must be between 01 and 12.'])->withInput($request->except('card_number', 'cvc'));
        }
        if ($expYear < $nowYear || ($expYear === $nowYear && $expMonth < $nowMonth)) {
            return back()->withErrors(['expiry' => 'This card has expired.'])->withInput($request->except('card_number', 'cvc'));
        }

        // Store last 4 digits for display + one-way irreversible bcrypt hash of the 16 digits (CVC & plain PAN never persisted)
        $last4 = substr($digits, -4);
        $cardHash = Hash::make(substr($digits, -16));
        $expiry = $validated['expiry'];
        $brand = CardPaymentSqliteService::detectBrand($digits);
        $cardholder = trim($validated['cardholder_name']);

        DB::transaction(function () use ($order, $sqliteCards, $last4, $cardHash, $expiry, $brand, $cardholder) {
            $locked = Order::where('id', $order->id)->lockForUpdate()->firstOrFail();
            if ($locked->payment_status === 'PAID') {
                return;
            }
            if ($locked->status !== 'PENDING') {
                abort(409, 'Order can no longer be paid.');
            }

            // 1. Store card last 4 digits, one-way 16-digit hash, expiry, brand & cardholder name in SQLite (CVC discarded)
            $sqliteRecord = $sqliteCards->recordCardLast4($locked, $last4, $cardHash, $brand, $cardholder, $expiry);

            // 2. Record payment & confirm order in MySQL
            Payment::create([
                'order_id' => $locked->id,
                'provider' => 'card',
                'provider_ref' => 'sqlite_card_' . $sqliteRecord->id,
                'status' => 'PAID',
                'amount_pence' => $locked->total_pence,
                'test_mode' => true,
            ]);

            $locked->update([
                'payment_status' => 'PAID',
                'status' => 'CONFIRMED',
                'paid_at' => now(),
            ]);

            OrderEvent::create([
                'order_id' => $locked->id,
                'type' => 'PAYMENT_RECEIVED',
                'message' => "Card payment successful ({$brand} •••• {$last4}, exp {$expiry}).",
            ]);
        });

        return redirect()->route('payment.complete', [
            'refDigits' => $refDigits,
            'token' => $order->payment_token,
        ]);
    }

    public function complete(Request $request, int $refDigits, CardPaymentSqliteService $sqliteCards)
    {
        $order = $this->resolveOrder($refDigits, $request);
        $cardRecord = $sqliteCards->findForOrder($order->id);
        $deliverySetting = StoreSettingsService::get('delivery');
        $taxSetting = StoreSettingsService::get('tax');
        $storeSetting = StoreSettingsService::get('store');

        return view('store.payment-complete', [
            'order' => $order,
            'cardRecord' => $cardRecord,
            'deliveryLabel' => $deliverySetting['label'] ?? 'UK delivery',
            'taxLabel' => $taxSetting['label'] ?? 'VAT',
            'storeName' => $storeSetting['name'] ?? 'VALEVOIR',
        ]);
    }
}
