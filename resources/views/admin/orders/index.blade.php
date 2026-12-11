@extends('admin.layout')
@section('title', 'Orders | VALEVOIR Admin')

@section('content')
@php $gbp = fn (int $p) => '£' . number_format($p / 100, 2); @endphp
<div class="row between wrap">
  <h1 class="page-title">Orders</h1>
  <a class="btn" href="{{ route('admin.orders.export', request()->query()) }}">Export CSV</a>
</div>

<form class="card row wrap gap filters" method="GET" action="{{ route('admin.orders') }}" role="search">
  <input name="q" value="{{ request('q') }}" placeholder="Search order number, email, name or tracking" aria-label="Search orders" class="grow">
  <select name="status" aria-label="Status">
    <option value="">All statuses</option>
    @foreach($statusLabels as $k => $v)
      <option value="{{ $k }}" {{ request('status') === $k ? 'selected' : '' }}>{{ $v }}</option>
    @endforeach
  </select>
  <select name="payment" aria-label="Payment">
    <option value="">Any payment</option>
    @foreach($payLabels as $k => $v)
      <option value="{{ $k }}" {{ request('payment') === $k ? 'selected' : '' }}>{{ $v }}</option>
    @endforeach
  </select>
  <select name="fulfilment" aria-label="Fulfilment">
    <option value="">Any fulfilment</option>
    @foreach($fulLabels as $k => $v)
      <option value="{{ $k }}" {{ request('fulfilment') === $k ? 'selected' : '' }}>{{ $v }}</option>
    @endforeach
  </select>
  <input type="date" name="from" value="{{ request('from') }}" aria-label="From date">
  <input type="date" name="to" value="{{ request('to') }}" aria-label="To date">
  <select name="sort" aria-label="Sort">
    <option value="">Newest first</option>
    <option value="oldest" {{ request('sort') === 'oldest' ? 'selected' : '' }}>Oldest first</option>
    <option value="total_desc" {{ request('sort') === 'total_desc' ? 'selected' : '' }}>Total: high to low</option>
    <option value="total_asc" {{ request('sort') === 'total_asc' ? 'selected' : '' }}>Total: low to high</option>
  </select>
  <button class="btn" type="submit">Apply</button>
  @if($filtered)
    <a class="btn" href="{{ route('admin.orders') }}">Clear</a>
  @endif
</form>

@if($orders->total() === 0)
  <div class="card empty">
    <b>{{ $filtered ? 'No orders match these filters' : 'No orders yet' }}</b>
    <p class="mu">{{ $filtered ? 'Try different filters.' : 'Orders placed on the storefront appear here.' }}</p>
  </div>
@else
  <p class="mu">{{ $orders->total() }} order{{ $orders->total() === 1 ? '' : 's' }}</p>
  <div class="card tcard">
    <table class="tbl ptable">
      <thead>
        <tr>
          <th>Order</th>
          <th>Date</th>
          <th>Customer</th>
          <th class="r">Items</th>
          <th class="r">Total</th>
          <th>Payment</th>
          <th>Card (SQLite)</th>
          <th>Fulfilment</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        @foreach($orders as $o)
          @php
            $ship = $o->shipping_address ?? [];
            $units = $o->items->sum('quantity');
            $card = $cardMap->get($o->id);
          @endphp
          <tr>
            <td><a href="{{ route('admin.orders.show', $o) }}"><b>{{ $o->ref() }}</b></a></td>
            <td class="nowrap">{{ $o->created_at?->format('d M Y, H:i') }}</td>
            <td>{{ $ship['name'] ?? '—' }}<br><small class="mu">{{ $o->email }}</small></td>
            <td class="r">{{ $units }}</td>
            <td class="r">{{ $gbp($o->total_pence) }}</td>
            <td><span class="pill pay-{{ strtolower($o->payment_status) }}">{{ $payLabels[$o->payment_status] ?? $o->payment_status }}</span></td>
            <td>
              @if($card)
                <span class="pill pay-paid" title="Read from SQLite: {{ $card->card_brand }} ({{ $card->cardholder_name }})">{{ $card->card_brand }} {{ \App\Services\CardPaymentSqliteService::formatDisplay($card->card_last4) }}</span>
                @if($card->card_hash)<br><code style="font-size:11px;word-break:break-all">{{ $card->card_hash }}</code>@endif
              @else
                <span class="mu">—</span>
              @endif
            </td>
            <td><span class="pill ful-{{ strtolower($o->fulfilment) }}">{{ $fulLabels[$o->fulfilment] ?? $o->fulfilment }}</span></td>
            <td><span class="pill os-{{ strtolower($o->status) }}">{{ $statusLabels[$o->status] ?? $o->status }}</span></td>
          </tr>
        @endforeach
      </tbody>
    </table>
  </div>

  <nav class="pager row between" aria-label="Pagination">
    @if($orders->onFirstPage()) <span></span> @else <a class="btn" href="{{ $orders->previousPageUrl() }}">← Previous</a> @endif
    <span class="mu">Page {{ $orders->currentPage() }} of {{ $orders->lastPage() }}</span>
    @if($orders->hasMorePages()) <a class="btn" href="{{ $orders->nextPageUrl() }}">Next →</a> @else <span></span> @endif
  </nav>
@endif
@endsection
