<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InventoryMovement;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\Payment;
use App\Models\Variant;
use App\Services\CardPaymentSqliteService;
use App\Services\StoreSettingsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class OrdersController extends Controller
{
    public const STATUS_LABEL = [
        'PENDING' => 'Pending',
        'CONFIRMED' => 'Confirmed',
        'PROCESSING' => 'Processing',
        'DISPATCHED' => 'Dispatched',
        'DELIVERED' => 'Delivered',
        'CANCELLED' => 'Cancelled',
        'REFUNDED' => 'Refunded',
    ];

    public const PAY_LABEL = [
        'UNPAID' => 'Unpaid',
        'PAID' => 'Paid',
        'PARTIALLY_REFUNDED' => 'Part refunded',
        'REFUNDED' => 'Refunded',
        'FAILED' => 'Failed',
    ];

    public const FUL_LABEL = [
        'UNFULFILLED' => 'Unfulfilled',
        'FULFILLED' => 'Fulfilled',
    ];

    public const NEXT_STATUS = [
        'PENDING' => ['CONFIRMED', 'PROCESSING'],
        'CONFIRMED' => ['PROCESSING', 'DISPATCHED'],
        'PROCESSING' => ['DISPATCHED'],
        'DISPATCHED' => ['DELIVERED'],
        'DELIVERED' => [],
        'CANCELLED' => [],
        'REFUNDED' => [],
    ];

    public const CAN_CANCEL = ['PENDING', 'CONFIRMED', 'PROCESSING'];
    public const CAN_REFUND = ['CONFIRMED', 'PROCESSING', 'DISPATCHED', 'DELIVERED'];
    public const TERMINAL = ['CANCELLED', 'REFUNDED'];

    private function buildFilteredQuery(Request $request)
    {
        $query = Order::with(['items', 'customer']);

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $digits = preg_replace('/\D/', '', $q);
            $num = (preg_match('/^#?\d{4,}$/', $q) && $digits !== '') ? ((int) $digits - 1000) : null;

            $query->where(function ($sub) use ($q, $num) {
                if ($num !== null && $num > 0) {
                    $sub->orWhere('number', $num);
                }
                $sub->orWhere('email', 'like', "%{$q}%")
                    ->orWhere('tracking_number', 'like', "%{$q}%")
                    ->orWhereHas('customer', function ($cq) use ($q) {
                        $cq->where('first_name', 'like', "%{$q}%")
                            ->orWhere('last_name', 'like', "%{$q}%");
                    });
            });
        }

        if ($status = $request->query('status')) {
            if (array_key_exists($status, self::STATUS_LABEL)) {
                $query->where('status', $status);
            }
        }
        if ($payment = $request->query('payment')) {
            if (array_key_exists($payment, self::PAY_LABEL)) {
                $query->where('payment_status', $payment);
            }
        }
        if ($fulfilment = $request->query('fulfilment')) {
            if (array_key_exists($fulfilment, self::FUL_LABEL)) {
                $query->where('fulfilment', $fulfilment);
            }
        }
        if ($from = $request->query('from')) {
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
                $query->where('created_at', '>=', $from . ' 00:00:00');
            }
        }
        if ($to = $request->query('to')) {
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
                $query->where('created_at', '<=', $to . ' 23:59:59');
            }
        }

        match ($request->query('sort')) {
            'oldest' => $query->orderBy('created_at'),
            'total_desc' => $query->orderByDesc('total_pence'),
            'total_asc' => $query->orderBy('total_pence'),
            default => $query->orderByDesc('created_at'),
        };

        return $query;
    }

    public function index(Request $request, CardPaymentSqliteService $sqliteCards)
    {
        $orders = $this->buildFilteredQuery($request)->paginate(20)->withQueryString();
        $cardMap = $sqliteCards->findByOrderIds($orders->pluck('id')->all());

        return view('admin.orders.index', [
            'orders' => $orders,
            'cardMap' => $cardMap,
            'statusLabels' => self::STATUS_LABEL,
            'payLabels' => self::PAY_LABEL,
            'fulLabels' => self::FUL_LABEL,
            'filtered' => collect(['q', 'status', 'payment', 'fulfilment', 'from', 'to'])
                ->contains(fn ($k) => filled($request->query($k))),
        ]);
    }

    public function show(Order $order, CardPaymentSqliteService $sqliteCards)
    {
        $order->load(['items', 'payments', 'events.actor', 'customer']);
        $cardRecord = $sqliteCards->findForOrder($order->id);
        $tax = StoreSettingsService::get('tax');
        $user = Auth::guard('admin')->user();

        return view('admin.orders.show', [
            'order' => $order,
            'cardRecord' => $cardRecord,
            'sqlitePath' => $sqliteCards->sqliteFilePath(),
            'tax' => $tax,
            'canMoney' => $user->canManageMoney(),
            'statusLabels' => self::STATUS_LABEL,
            'payLabels' => self::PAY_LABEL,
            'fulLabels' => self::FUL_LABEL,
            'nextStatuses' => self::NEXT_STATUS[$order->status] ?? [],
            'canCancel' => in_array($order->status, self::CAN_CANCEL, true),
            'canRefund' => in_array($order->status, self::CAN_REFUND, true) && $order->payment_status === 'PAID',
            'closed' => in_array($order->status, self::TERMINAL, true),
        ]);
    }

    public function action(Request $request, Order $order)
    {
        $user = Auth::guard('admin')->user();
        $action = (string) $request->input('action');

        if (in_array($action, ['mark_unpaid', 'refund'], true) && !$user->canManageMoney()) {
            return $this->actionError($request, 'Only an owner or admin can perform that action.', 403);
        }

        try {
            $message = DB::transaction(function () use ($request, $order, $user, $action) {
                $o = Order::where('id', $order->id)->lockForUpdate()->firstOrFail();
                $closed = in_array($o->status, self::TERMINAL, true);

                if ($closed && $action !== 'add_note') {
                    abort(409, 'This order is ' . strtolower(self::STATUS_LABEL[$o->status]) . ' and can only be given notes.');
                }

                $ev = fn (string $type, string $msg) => OrderEvent::create([
                    'order_id' => $o->id,
                    'actor_id' => $user->id,
                    'type' => $type,
                    'message' => $msg,
                ]);

                switch ($action) {
                    case 'set_status':
                        $to = (string) $request->input('status');
                        $allowed = self::NEXT_STATUS[$o->status] ?? [];
                        if (!in_array($to, $allowed, true)) {
                            abort(409, 'Invalid status transition.');
                        }
                        $ful = in_array($to, ['DISPATCHED', 'DELIVERED'], true);
                        $updates = ['status' => $to];
                        if ($ful && $o->fulfilment !== 'FULFILLED') {
                            $updates['fulfilment'] = 'FULFILLED';
                            $updates['fulfilled_at'] = now();
                        }
                        $oldLabel = self::STATUS_LABEL[$o->status];
                        $o->update($updates);
                        $ev('STATUS_CHANGED', "Status changed from {$oldLabel} to " . self::STATUS_LABEL[$to] . '.');
                        return 'Status updated.';

                    case 'mark_paid':
                        if ($o->payment_status === 'PAID') {
                            abort(409, 'This order is already marked as paid.');
                        }
                        Payment::create([
                            'order_id' => $o->id,
                            'provider' => 'manual',
                            'status' => 'PAID',
                            'amount_pence' => $o->total_pence,
                            'test_mode' => false,
                        ]);
                        $updates = ['payment_status' => 'PAID', 'paid_at' => now()];
                        if ($o->status === 'PENDING') {
                            $updates['status'] = 'CONFIRMED';
                        }
                        $o->update($updates);
                        $ev('PAYMENT_MARKED_PAID', 'Marked as paid by an admin.' . (isset($updates['status']) ? ' Order confirmed.' : ''));
                        return 'Marked as paid.';

                    case 'mark_unpaid':
                        if ($o->payment_status !== 'PAID') {
                            abort(409, 'Only paid orders can be marked as unpaid.');
                        }
                        Payment::where('order_id', $o->id)->where('status', 'PAID')->update(['status' => 'UNPAID']);
                        $o->update(['payment_status' => 'UNPAID', 'paid_at' => null]);
                        $ev('PAYMENT_MARKED_UNPAID', 'Marked as unpaid by an admin.');
                        return 'Marked as unpaid.';

                    case 'mark_fulfilled':
                    case 'mark_unfulfilled':
                        $to = $action === 'mark_fulfilled' ? 'FULFILLED' : 'UNFULFILLED';
                        if ($o->fulfilment === $to) {
                            abort(409, 'Order is already ' . strtolower($to) . '.');
                        }
                        $o->update([
                            'fulfilment' => $to,
                            'fulfilled_at' => $to === 'FULFILLED' ? now() : null,
                        ]);
                        $ev('FULFILMENT_CHANGED', 'Marked as ' . strtolower($to) . '.');
                        return 'Fulfilment updated.';

                    case 'cancel':
                        if (!in_array($o->status, self::CAN_CANCEL, true)) {
                            abort(409, "Only orders that haven't been dispatched can be cancelled.");
                        }
                        $units = $this->restockOrder($o, 'ORDER_CANCELLED', "Order {$o->ref()} cancelled");
                        $o->update(['status' => 'CANCELLED', 'cancelled_at' => now()]);
                        $ev('ORDER_CANCELLED', "Order cancelled. {$units} unit" . ($units === 1 ? '' : 's') . ' returned to stock.');
                        return 'Order cancelled.';

                    case 'refund':
                        if (!in_array($o->status, self::CAN_REFUND, true) || $o->payment_status !== 'PAID') {
                            abort(409, 'This order cannot be refunded in its current state.');
                        }
                        Payment::create([
                            'order_id' => $o->id,
                            'provider' => 'manual',
                            'status' => 'REFUNDED',
                            'amount_pence' => $o->total_pence,
                            'test_mode' => false,
                        ]);
                        $restock = filter_var($request->input('restock', false), FILTER_VALIDATE_BOOLEAN);
                        $units = $restock ? $this->restockOrder($o, 'ORDER_REFUNDED', "Order {$o->ref()} refunded") : 0;
                        $o->update(['status' => 'REFUNDED', 'payment_status' => 'REFUNDED']);
                        $ev('ORDER_REFUNDED', 'Marked as refunded.' . ($restock ? " {$units} unit(s) returned to stock." : ' Stock was not changed.'));
                        return 'Order marked as refunded.';

                    case 'set_tracking':
                        $carrier = trim((string) $request->input('carrier', ''));
                        $tracking = trim((string) $request->input('trackingNumber', ''));
                        $o->update([
                            'carrier' => $carrier !== '' ? mb_substr($carrier, 0, 60) : null,
                            'tracking_number' => $tracking !== '' ? mb_substr($tracking, 0, 80) : null,
                        ]);
                        $ev('TRACKING_UPDATED', $tracking !== '' ? "Tracking set: " . trim("{$carrier} {$tracking}") . '.' : 'Tracking removed.');
                        return 'Tracking saved.';

                    case 'add_note':
                        $note = trim((string) $request->input('note', ''));
                        if ($note === '') {
                            abort(422, 'Write a note first.');
                        }
                        $ev('NOTE_ADDED', mb_substr($note, 0, 2000));
                        return 'Note added.';

                    default:
                        abort(422, 'Unknown action.');
                }
            });

            if ($request->expectsJson()) {
                return response()->json(['ok' => true, 'message' => $message]);
            }

            return back()->with('toast', $message);
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            return $this->actionError($request, $e->getMessage(), $e->getStatusCode());
        }
    }

    private function restockOrder(Order $order, string $reason, string $note): int
    {
        $sums = InventoryMovement::where('order_id', $order->id)
            ->select('variant_id', DB::raw('SUM(delta) as net'))
            ->groupBy('variant_id')
            ->get();

        $units = 0;
        foreach ($sums as $row) {
            $held = -(int) $row->net;
            if ($held <= 0) {
                continue;
            }
            Variant::where('id', $row->variant_id)->increment('stock', $held);
            InventoryMovement::create([
                'variant_id' => $row->variant_id,
                'delta' => $held,
                'reason' => $reason,
                'order_id' => $order->id,
                'note' => $note,
            ]);
            $units += $held;
        }

        return $units;
    }

    private function actionError(Request $request, string $msg, int $status)
    {
        if ($request->expectsJson()) {
            return response()->json(['error' => $msg], $status);
        }

        return back()->with('toast_err', $msg);
    }

    public function export(Request $request, CardPaymentSqliteService $sqliteCards)
    {
        $orders = $this->buildFilteredQuery($request)->limit(5000)->get();
        $cardMap = $sqliteCards->findByOrderIds($orders->pluck('id')->all());

        $safe = static function ($v): string {
            $s = (string) ($v ?? '');
            if ($s !== '' && preg_match('/^[=+\-@\t\r]/', $s)) {
                return "'" . $s;
            }
            return $s;
        };

        return response()->streamDownload(function () use ($orders, $cardMap, $safe) {
            $out = fopen('php://output', 'w');
            fputcsv($out, [
                'Order', 'Date (UTC)', 'Status', 'Payment', 'Card Last 4 (SQLite)',
                'Fulfilment', 'Email', 'Name', 'Phone', 'Address', 'Postcode',
                'Items', 'Subtotal (£)', 'Delivery (£)', 'Discount (£)', 'Tax (£)', 'Total (£)',
                'Carrier', 'Tracking',
            ]);
            foreach ($orders as $o) {
                $a = $o->shipping_address ?? [];
                $card = $cardMap->get($o->id);
                $addr = implode(', ', array_filter([$a['line1'] ?? '', $a['line2'] ?? '', $a['city'] ?? '', $a['county'] ?? '']));
                $items = $o->items->map(fn ($i) => "{$i->title} x{$i->quantity}")->implode('; ');
                fputcsv($out, array_map($safe, [
                    $o->ref(),
                    $o->created_at?->toIso8601String(),
                    $o->status,
                    $o->payment_status,
                    $card ? ($card->card_brand . ' **** ' . $card->card_last4) : '',
                    $o->fulfilment,
                    $o->email,
                    $a['name'] ?? '',
                    $a['phone'] ?? '',
                    $addr,
                    $a['postcode'] ?? '',
                    $items,
                    number_format($o->subtotal_pence / 100, 2, '.', ''),
                    number_format($o->delivery_pence / 100, 2, '.', ''),
                    number_format($o->discount_pence / 100, 2, '.', ''),
                    number_format($o->tax_pence / 100, 2, '.', ''),
                    number_format($o->total_pence / 100, 2, '.', ''),
                    $o->carrier ?? '',
                    $o->tracking_number ?? '',
                ]));
            }
            fclose($out);
        }, 'valevoir-orders.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function invoice(Order $order, CardPaymentSqliteService $sqliteCards)
    {
        $order->load(['items', 'payments']);
        $store = StoreSettingsService::get('store');
        $tax = StoreSettingsService::get('tax');
        $cardRecord = $sqliteCards->findForOrder($order->id);

        return view('admin.invoice', [
            'order' => $order,
            'store' => $store,
            'tax' => $tax,
            'cardRecord' => $cardRecord,
        ]);
    }

    public function cardPayments(Request $request, CardPaymentSqliteService $sqliteCards)
    {
        $q = $request->query('q');
        $records = $sqliteCards->listAll($q);
        $stats = $sqliteCards->stats();

        $orderNumbers = $records->getCollection()
            ->pluck('order_id')
            ->unique()
            ->all();

        $ordersById = Order::whereIn('id', $orderNumbers)->get()->keyBy('id');

        return view('admin.card-payments', [
            'records' => $records,
            'ordersById' => $ordersById,
            'stats' => $stats,
            'sqlitePath' => $sqliteCards->sqliteFilePath(),
            'q' => $q,
        ]);
    }
}
