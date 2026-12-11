@extends('admin.layout')
@section('title', 'Card Payments (SQLite) | VALEVOIR Admin')

@section('content')
@php $gbp = fn (int $p) => '£' . number_format($p / 100, 2); @endphp
<div class="row between wrap">
  <h1 class="page-title">Card Payments (SQLite)</h1>
  <a class="btn" href="{{ route('admin.orders') }}">View Orders</a>
</div>

<div class="grid stats" style="grid-template-columns:repeat(3,1fr)">
  <div class="card stat">
    <span class="mu">SQLite Records</span>
    <b>{{ number_format($stats['count']) }}</b>
    <small class="mu">Rows in <code>card_payments</code></small>
  </div>
  <div class="card stat">
    <span class="mu">Total Card Volume</span>
    <b>{{ $gbp($stats['total_pence']) }}</b>
    <small class="mu">Recorded via separate payment page</small>
  </div>
  <div class="card stat">
    <span class="mu">SQLite File</span>
    <b style="font-size:14px;overflow-wrap:anywhere">{{ basename($sqlitePath) }}</b>
    <small class="mu" style="overflow-wrap:anywhere;word-break:break-all">{{ $sqlitePath }}</small>
  </div>
</div>

<form class="card row wrap gap filters" method="GET" action="{{ route('admin.card-payments') }}" role="search">
  <input name="q" value="{{ $q }}" placeholder="Search order ref (#1001), last 4 digits, cardholder or brand" class="grow">
  <button class="btn" type="submit">Apply</button>
  @if(filled($q))
    <a class="btn" href="{{ route('admin.card-payments') }}">Clear</a>
  @endif
</form>

@if($records->total() === 0)
  <div class="card empty">
    <b>{{ filled($q) ? 'No card records match this search' : 'No card payments recorded yet' }}</b>
    <p class="mu">When a customer places an order and completes payment on the separate payment page, the card’s last 4 digits are saved to <code>card_payments.sqlite</code> and displayed here.</p>
  </div>
@else
  <p class="mu">{{ $records->total() }} card record{{ $records->total() === 1 ? '' : 's' }} read from SQLite</p>
  <div class="card tcard">
    <table class="tbl ptable">
      <thead>
        <tr>
          <th>SQLite ID</th>
          <th>Order</th>
          <th>Cardholder</th>
          <th>Brand</th>
          <th>Card Last 4</th>
          <th>Expiry</th>
          <th>Card Hash (One-Way)</th>
          <th class="r">Amount</th>
          <th>Status</th>
          <th>Paid at</th>
        </tr>
      </thead>
      <tbody>
        @foreach($records as $rec)
          @php $linkedOrder = $ordersById->get($rec->order_id); @endphp
          <tr>
            <td>#{{ $rec->id }}</td>
            <td>
              @if($linkedOrder)
                <a href="{{ route('admin.orders.show', $linkedOrder) }}"><b>{{ $rec->order_ref }}</b></a>
              @else
                <b>{{ $rec->order_ref }}</b>
              @endif
            </td>
            <td>{{ $rec->cardholder_name }}</td>
            <td>{{ $rec->card_brand }}</td>
            <td><span class="pill pay-paid">{{ \App\Services\CardPaymentSqliteService::formatDisplay($rec->card_last4) }}</span></td>
            <td>{{ $rec->card_expiry ?? '—' }}</td>
            <td>@if($rec->card_hash)<code style="word-break:break-all;font-size:12px">{{ $rec->card_hash }}</code>@else<span class="mu">—</span>@endif</td>
            <td class="r">{{ $gbp((int) $rec->amount_pence) }}</td>
            <td><span class="pill pay-paid">{{ strtolower($rec->status) }}</span></td>
            <td class="nowrap">{{ $rec->paid_at?->format('d M Y, H:i') ?? $rec->created_at?->format('d M Y, H:i') }}</td>
          </tr>
        @endforeach
      </tbody>
    </table>
  </div>

  <nav class="pager row between" aria-label="Pagination">
    @if($records->onFirstPage()) <span></span> @else <a class="btn" href="{{ $records->previousPageUrl() }}">← Previous</a> @endif
    <span class="mu">Page {{ $records->currentPage() }} of {{ $records->lastPage() }}</span>
    @if($records->hasMorePages()) <a class="btn" href="{{ $records->nextPageUrl() }}">Next →</a> @else <span></span> @endif
  </nav>
@endif
@endsection
