@extends('admin.layout')
@section('title', 'Order ' . $order->ref() . ' | VALEVOIR Admin')

@section('content')
@php
  $gbp = fn (int $p) => '£' . number_format($p / 100, 2);
  $ship = $order->shipping_address ?? [];
  $bill = $order->billing_address;
  $included = ($order->subtotal_pence + $order->delivery_pence - $order->discount_pence) === $order->total_pence;
@endphp

<div class="row between wrap">
  <div>
    <a href="{{ route('admin.orders') }}" class="mu">← Orders</a>
    <h1 class="page-title" style="margin:0">Order {{ $order->ref() }}</h1>
    <p class="mu">{{ $order->created_at?->format('d M Y, H:i') }}</p>
  </div>
  <div class="row gap wrap">
    <span class="pill pay-{{ strtolower($order->payment_status) }}">{{ $payLabels[$order->payment_status] ?? $order->payment_status }}</span>
    <span class="pill ful-{{ strtolower($order->fulfilment) }}">{{ $fulLabels[$order->fulfilment] ?? $order->fulfilment }}</span>
    <span class="pill os-{{ strtolower($order->status) }}">{{ $statusLabels[$order->status] ?? $order->status }}</span>
    <a class="btn" href="{{ route('admin.invoice', $order) }}" target="_blank" rel="noreferrer">Print invoice</a>
  </div>
</div>

<div class="order-grid">
  <div>
    <section class="card">
      <h2>Items</h2>
      <table class="tbl">
        <thead><tr><th>Product</th><th class="r">Price</th><th class="r">Qty</th><th class="r">Total</th></tr></thead>
        <tbody>
          @foreach($order->items as $i)
            <tr>
              <td>{{ $i->title }}<br><small class="mu">{{ $i->sku ?: 'No SKU' }}</small></td>
              <td class="r">{{ $gbp($i->price_pence) }}</td>
              <td class="r">{{ $i->quantity }}</td>
              <td class="r">{{ $gbp($i->price_pence * $i->quantity) }}</td>
            </tr>
          @endforeach
        </tbody>
      </table>
      <dl class="totals">
        <div><dt>Subtotal</dt><dd>{{ $gbp($order->subtotal_pence) }}</dd></div>
        <div><dt>Delivery</dt><dd>{{ $order->delivery_pence ? $gbp($order->delivery_pence) : 'Free' }}</dd></div>
        @if($order->discount_pence > 0)
          <div><dt>Discount{{ $order->discount_code ? " ({$order->discount_code})" : '' }}</dt><dd>−{{ $gbp($order->discount_pence) }}</dd></div>
        @endif
        @if($order->tax_pence > 0)
          <div><dt>{{ $included ? 'Includes ' . ($tax['label'] ?? 'VAT') : ($tax['label'] ?? 'VAT') }}</dt><dd>{{ $gbp($order->tax_pence) }}</dd></div>
        @endif
        <div class="grand"><dt>Total</dt><dd>{{ $gbp($order->total_pence) }}</dd></div>
      </dl>
    </section>

    <section class="card">
      <h2>Card Payment (Read from SQLite)</h2>
      @if($cardRecord)
        <table class="tbl">
          <thead><tr><th>Card Last 4</th><th>Expiry</th><th>Brand</th><th>Cardholder</th><th>Paid At</th><th class="r">Amount</th></tr></thead>
          <tbody>
            <tr>
              <td><span class="pill pay-paid">{{ \App\Services\CardPaymentSqliteService::formatDisplay($cardRecord->card_last4) }}</span></td>
              <td>{{ $cardRecord->card_expiry ?? '—' }}</td>
              <td>{{ $cardRecord->card_brand }}</td>
              <td>{{ $cardRecord->cardholder_name }}</td>
              <td>{{ $cardRecord->paid_at?->format('d M Y, H:i') ?? $cardRecord->created_at?->format('d M Y, H:i') }}</td>
              <td class="r">{{ $gbp((int) $cardRecord->amount_pence) }}</td>
            </tr>
          </tbody>
        </table>
        @if($cardRecord->card_hash)
          <div style="margin-top:10px;font-size:12px">
            <b>16-Digit Card Hash (One-Way):</b><br>
            <code style="word-break:break-all;display:inline-block;margin-top:4px">{{ $cardRecord->card_hash }}</code>
          </div>
        @endif
        <p class="mu" style="margin:10px 0 0;font-size:12px">Source: <code>{{ basename($sqlitePath) }}</code> (SQLite record #{{ $cardRecord->id }})</p>
      @else
        <p class="mu" style="margin:0">No card last-4 record found in SQLite for this order yet.</p>
      @endif
    </section>

    @if($order->payments->isNotEmpty())
      <section class="card">
        <h2>Payments (MySQL)</h2>
        <table class="tbl">
          <thead><tr><th>Date</th><th>Provider</th><th>Status</th><th class="r">Amount</th></tr></thead>
          <tbody>
            @foreach($order->payments as $p)
              <tr>
                <td>{{ $p->created_at?->format('d M Y, H:i') }}</td>
                <td>{{ $p->provider }}@if($p->provider_ref)<br><small class="mu">{{ $p->provider_ref }}</small>@endif</td>
                <td>{{ $payLabels[$p->status] ?? $p->status }}</td>
                <td class="r">{{ $gbp($p->amount_pence) }}</td>
              </tr>
            @endforeach
          </tbody>
        </table>
      </section>
    @endif

    <section class="card">
      <h2>Timeline</h2>
      <ol class="timeline">
        @foreach($order->events as $e)
          <li>
            <span class="dot"></span>
            <div>
              <div>{{ $e->message }}</div>
              <small class="mu">{{ $e->created_at?->format('d M Y, H:i') }} · {{ $e->actor?->name ?? 'System' }}</small>
            </div>
          </li>
        @endforeach
      </ol>
    </section>
  </div>

  <div>
    <section class="card">
      <h2>Customer</h2>
      <p style="margin:0">
        <b>{{ $ship['name'] ?? $order->email }}</b><br>
        <a href="mailto:{{ $order->email }}">{{ $order->email }}</a>
        @if(!empty($ship['phone']))<br>{{ $ship['phone'] }}@endif
      </p>
    </section>

    <section class="card">
      <h2>Delivery address</h2>
      <address class="addr">
        @foreach(array_filter([$ship['name'] ?? '', $ship['line1'] ?? '', $ship['line2'] ?? '', $ship['city'] ?? '', $ship['county'] ?? '', $ship['postcode'] ?? '', 'United Kingdom']) as $line)
          <div>{{ $line }}</div>
        @endforeach
        @if(!empty($ship['phone']))<div class="mu">{{ $ship['phone'] }}</div>@endif
      </address>
      @if($order->carrier || $order->tracking_number)
        <p class="mu" style="margin-bottom:0">Tracking: {{ trim(($order->carrier ?? '') . ' ' . ($order->tracking_number ?? '')) }}</p>
      @endif
    </section>

    <section class="card">
      <h2>Billing address</h2>
      @if($bill)
        <address class="addr">
          @foreach(array_filter([$bill['name'] ?? '', $bill['line1'] ?? '', $bill['line2'] ?? '', $bill['city'] ?? '', $bill['county'] ?? '', $bill['postcode'] ?? '', 'United Kingdom']) as $line)
            <div>{{ $line }}</div>
          @endforeach
        </address>
      @else
        <span class="mu">Same as delivery address</span>
      @endif
    </section>

    <div class="card stack" aria-label="Order actions">
      <h2>Actions</h2>

      @if(!$closed && count($nextStatuses) > 0)
        <form method="POST" action="{{ route('admin.orders.action', $order) }}" class="row gap">
          @csrf
          <input type="hidden" name="action" value="set_status">
          <select name="status" aria-label="New status" class="grow">
            @foreach($nextStatuses as $ns)
              <option value="{{ $ns }}">{{ $statusLabels[$ns] ?? $ns }}</option>
            @endforeach
          </select>
          <button class="btn" type="submit">Update status</button>
        </form>
      @endif

      @if(!$closed)
        <div class="row gap wrap">
          @if($order->payment_status === 'PAID')
            @if($canMoney)
              <form method="POST" action="{{ route('admin.orders.action', $order) }}" style="margin:0">
                @csrf
                <input type="hidden" name="action" value="mark_unpaid">
                <button class="btn" type="submit">Mark as unpaid</button>
              </form>
            @endif
          @else
            <form method="POST" action="{{ route('admin.orders.action', $order) }}" style="margin:0">
              @csrf
              <input type="hidden" name="action" value="mark_paid">
              <button class="btn" type="submit">Mark as paid</button>
            </form>
          @endif

          <form method="POST" action="{{ route('admin.orders.action', $order) }}" style="margin:0">
            @csrf
            <input type="hidden" name="action" value="{{ $order->fulfilment === 'FULFILLED' ? 'mark_unfulfilled' : 'mark_fulfilled' }}">
            <button class="btn" type="submit">{{ $order->fulfilment === 'FULFILLED' ? 'Mark as unfulfilled' : 'Mark as fulfilled' }}</button>
          </form>
        </div>

        <div class="row gap wrap">
          @if($canCancel)
            <form method="POST" action="{{ route('admin.orders.action', $order) }}" style="margin:0" onsubmit="return confirm('Cancel this order and return items to stock?')">
              @csrf
              <input type="hidden" name="action" value="cancel">
              <button class="btn danger" type="submit">Cancel order</button>
            </form>
          @endif
          @if($canMoney && $canRefund)
            <form method="POST" action="{{ route('admin.orders.action', $order) }}" style="margin:0" onsubmit="return confirm('Mark this order as refunded?')">
              @csrf
              <input type="hidden" name="action" value="refund">
              <input type="hidden" name="restock" value="1">
              <button class="btn danger" type="submit">Mark as refunded</button>
            </form>
          @endif
        </div>

        <form method="POST" action="{{ route('admin.orders.action', $order) }}" class="stack">
          @csrf
          <input type="hidden" name="action" value="set_tracking">
          <span class="lbl">Tracking</span>
          <div class="two-col">
            <input name="carrier" value="{{ $order->carrier }}" maxlength="40" placeholder="Carrier">
            <input name="trackingNumber" value="{{ $order->tracking_number }}" maxlength="60" placeholder="Tracking number">
          </div>
          <button class="btn" type="submit">Save tracking</button>
        </form>
      @else
        <p class="mu">This order is {{ strtolower($statusLabels[$order->status] ?? $order->status) }}. You can still add notes.</p>
      @endif

      <form method="POST" action="{{ route('admin.orders.action', $order) }}" class="stack">
        @csrf
        <input type="hidden" name="action" value="add_note">
        <label class="lbl" for="note">Internal note <small class="mu">(not shown to the customer)</small></label>
        <textarea id="note" name="note" rows="3" maxlength="2000" required></textarea>
        <button class="btn" type="submit">Add note</button>
      </form>
    </div>
  </div>
</div>
@endsection
