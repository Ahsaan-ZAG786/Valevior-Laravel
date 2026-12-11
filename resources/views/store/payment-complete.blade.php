<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Order Confirmed — {{ $order->ref() }} | {{ $storeName }}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;1,400&family=Hanken+Grotesk:wght@400;500;600&display=swap">
  <style>
    :root{--bg:#F7F4EE;--ink:#26282A;--st:#DDD5C6;--ol:#5F6B52;--ln:#E4DECF;--mu:#6B6B66;--sf:#fff;color-scheme:light}
    @media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#1E1F1D;--ink:#EEE9DE;--st:#3A3B36;--ol:#A3B38F;--ln:#33342F;--mu:#A5A399;--sf:#262723;color-scheme:dark}}
    *{box-sizing:border-box}
    body{margin:0;background:var(--bg);color:var(--ink);font:400 15px/1.55 'Hanken Grotesk',system-ui,sans-serif}
    h1,h2,h3{font-family:Newsreader,Georgia,serif;font-weight:400;line-height:1.15;margin:0}
    a{color:inherit}
    .w{max-width:780px;margin:0 auto;padding:0 20px}
    .mu{color:var(--mu)}
    header{background:var(--bg);border-bottom:1px solid var(--ln)}
    .hd{display:flex;align-items:center;justify-content:space-between;height:64px}
    .logo{font:500 24px Newsreader,serif;letter-spacing:.14em;text-decoration:none}
    .okb{border:1px solid var(--ol);background:var(--sf);padding:22px;margin:28px 0 18px}
    .box{border:1px solid var(--ln);background:var(--sf);padding:20px;margin-bottom:18px}
    .coln{display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:14px}
    .coln.tot{border-top:1px solid var(--ln);margin-top:8px;padding-top:10px;font-weight:600;font-size:17px}
    .btn{display:inline-block;background:var(--ink);color:var(--bg);border:1px solid var(--ink);padding:12px 22px;text-decoration:none;font-weight:500}
    .btn:hover{background:transparent;color:var(--ink)}
    .nt{font-size:13px;background:var(--st);padding:12px 14px;margin-bottom:18px}
  </style>
</head>
<body>
  <header>
    <div class="w hd">
      <a class="logo" href="/">{{ strtoupper($storeName) }}</a>
      <a href="/#shop" style="text-decoration:none;font-size:14px" class="mu">Shop</a>
    </div>
  </header>

  <main class="w" style="padding-bottom:56px">
    <div class="okb">
      <h1 style="font-size:34px;margin-bottom:8px">Payment successful</h1>
      <p style="margin:0;font-size:16px">
        <b>Order {{ $order->ref() }}</b> is confirmed and placed.
        Total paid: <b>{{ \App\Services\StoreSettingsService::gbp($order->total_pence) }}</b>.
      </p>
    </div>

    <div class="box">
      <h2 style="font-size:22px;margin-bottom:12px">Order summary</h2>
      @foreach($order->items as $item)
        <div class="coln">
          <span>{{ $item->title }} × {{ $item->quantity }}</span>
          <span>{{ \App\Services\StoreSettingsService::gbp($item->price_pence * $item->quantity) }}</span>
        </div>
      @endforeach
      <div class="coln" style="border-top:1px solid var(--ln);margin-top:8px;padding-top:8px">
        <span>Subtotal</span>
        <span>{{ \App\Services\StoreSettingsService::gbp($order->subtotal_pence) }}</span>
      </div>
      <div class="coln">
        <span>{{ $deliveryLabel }}</span>
        <span>{{ $order->delivery_pence ? \App\Services\StoreSettingsService::gbp($order->delivery_pence) : 'Free' }}</span>
      </div>
      @if($order->tax_pence > 0)
        <div class="coln">
          <span>{{ $taxLabel }}</span>
          <span>{{ \App\Services\StoreSettingsService::gbp($order->tax_pence) }}</span>
        </div>
      @endif
      <div class="coln tot">
        <span>Total paid</span>
        <span>{{ \App\Services\StoreSettingsService::gbp($order->total_pence) }}</span>
      </div>
    </div>

    @php($ship = $order->shipping_address ?? [])
    <div class="box">
      <h2 style="font-size:22px;margin-bottom:8px">Delivery address</h2>
      <div class="mu" style="font-size:14px">
        {{ $ship['name'] ?? '' }}<br>
        {{ $ship['line1'] ?? '' }}@if(!empty($ship['line2'])), {{ $ship['line2'] }}@endif<br>
        {{ $ship['city'] ?? '' }}@if(!empty($ship['county'])), {{ $ship['county'] }}@endif<br>
        {{ $ship['postcode'] ?? '' }}, United Kingdom<br>
        {{ $order->email }}
      </div>
    </div>

    <a class="btn" href="/#shop">Continue shopping</a>
  </main>

  <script>
    try {
      const s = JSON.parse(localStorage.getItem('vv') || '{}');
      s.cart = {};
      s.idem = null;
      s.last = {
        ref: @json($order->ref()),
        total: {{ $order->total_pence }},
        paid: true,
        demo: false
      };
      localStorage.setItem('vv', JSON.stringify(s));
    } catch (e) {}
  </script>
</body>
</html>
