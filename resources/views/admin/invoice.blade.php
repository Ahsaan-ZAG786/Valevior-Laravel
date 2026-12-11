<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Invoice {{ $order->ref() }}</title>
  <link rel="stylesheet" href="/css/admin.css">
</head>
<body>
@php
  $gbp = fn (int $p) => '£' . number_format($p / 100, 2);
  $ship = $order->shipping_address ?? [];
  $bill = $order->billing_address ?? $ship;
  $included = ($order->subtotal_pence + $order->delivery_pence - $order->discount_pence) === $order->total_pence;
@endphp
<main class="invoice">
  <div class="row between no-print" style="margin-bottom:16px">
    <a href="{{ route('admin.orders.show', $order) }}">← Back to order</a>
    <button class="btn" type="button" onclick="window.print()">Print invoice</button>
  </div>

  <header class="row between wrap" style="align-items:flex-start">
    <div>
      <div class="wordmark">{{ strtoupper($store['name'] ?? 'VALEVOIR') }}</div>
      @foreach($store['addressLines'] ?? [] as $line)
        <div>{{ $line }}</div>
      @endforeach
      @if(!empty($store['email']))<div>{{ $store['email'] }}</div>@endif
      @if(!empty($store['phone']))<div>{{ $store['phone'] }}</div>@endif
      @if(!empty($store['taxNumber']))<div>Tax number: {{ $store['taxNumber'] }}</div>@endif
    </div>
    <div class="r">
      <h1 style="font-size:28px">Invoice</h1>
      <div>Order {{ $order->ref() }}</div>
      <div>Date: {{ $order->created_at?->format('d M Y') }}</div>
      <div>Payment: {{ $order->payment_status === 'PAID' ? 'Paid' : ($order->payment_status === 'REFUNDED' ? 'Refunded' : 'Awaiting payment') }}</div>
      @if($cardRecord)
        <div>Card: {{ $cardRecord->card_brand }} {{ \App\Services\CardPaymentSqliteService::formatDisplay($cardRecord->card_last4) }}</div>
      @endif
    </div>
  </header>

  <div class="two-col" style="margin:24px 0">
    <div>
      <b>Bill to</b>
      @foreach(array_filter([$bill['name'] ?? '', $bill['line1'] ?? '', $bill['line2'] ?? '', $bill['city'] ?? '', $bill['county'] ?? '', $bill['postcode'] ?? '', 'United Kingdom']) as $l)
        <div>{{ $l }}</div>
      @endforeach
      <div>{{ $order->email }}</div>
    </div>
    <div>
      <b>Deliver to</b>
      @foreach(array_filter([$ship['name'] ?? '', $ship['line1'] ?? '', $ship['line2'] ?? '', $ship['city'] ?? '', $ship['county'] ?? '', $ship['postcode'] ?? '', 'United Kingdom']) as $l)
        <div>{{ $l }}</div>
      @endforeach
    </div>
  </div>

  <table class="tbl">
    <thead><tr><th>Item</th><th class="r">Price</th><th class="r">Qty</th><th class="r">Total</th></tr></thead>
    <tbody>
      @foreach($order->items as $i)
        <tr>
          <td>{{ $i->title }}@if($i->sku)<br><small>{{ $i->sku }}</small>@endif</td>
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
      <div><dt>Discount</dt><dd>−{{ $gbp($order->discount_pence) }}</dd></div>
    @endif
    @if($order->tax_pence > 0)
      <div><dt>{{ $included ? 'Includes ' . ($tax['label'] ?? 'VAT') : ($tax['label'] ?? 'VAT') }}</dt><dd>{{ $gbp($order->tax_pence) }}</dd></div>
    @endif
    <div class="grand"><dt>Total</dt><dd>{{ $gbp($order->total_pence) }}</dd></div>
  </dl>
</main>
</body>
</html>
