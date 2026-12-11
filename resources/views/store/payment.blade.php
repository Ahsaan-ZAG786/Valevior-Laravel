<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Payment — Order {{ $order->ref() }} | {{ $storeName }}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;1,400&family=Hanken+Grotesk:wght@400;500;600&display=swap">
  <style>
    :root{--bg:#F7F4EE;--ink:#26282A;--st:#DDD5C6;--ol:#5F6B52;--ln:#E4DECF;--mu:#6B6B66;--sf:#fff;color-scheme:light}
    @media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#1E1F1D;--ink:#EEE9DE;--st:#3A3B36;--ol:#A3B38F;--ln:#33342F;--mu:#A5A399;--sf:#262723;color-scheme:dark}}
    *{box-sizing:border-box}
    body{margin:0;background:var(--bg);color:var(--ink);font:400 15px/1.55 'Hanken Grotesk',system-ui,sans-serif}
    h1,h2,h3{font-family:Newsreader,Georgia,serif;font-weight:400;line-height:1.15;margin:0}
    a{color:inherit}
    button,input{font:inherit;color:inherit}
    :focus-visible{outline:2px solid var(--ol);outline-offset:2px}
    .w{max-width:1120px;margin:0 auto;padding:0 20px}
    .mu{color:var(--mu)}
    #ann{background:var(--ink);color:var(--bg);text-align:center;font-size:13px;padding:7px 12px}
    header{background:var(--bg);border-bottom:1px solid var(--ln)}
    .hd{display:flex;align-items:center;justify-content:space-between;height:64px;gap:16px}
    .logo{font:500 24px Newsreader,serif;letter-spacing:.14em;text-decoration:none}
    .steps{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--mu);margin:24px 0 8px}
    .steps .cur{color:var(--ink);font-weight:600}
    .cogrid{display:grid;grid-template-columns:1.25fr 1fr;gap:36px;align-items:start;padding:12px 0 56px}
    .pay-card{border:1px solid var(--ln);background:var(--sf);padding:26px;display:grid;gap:16px}
    .pay-head{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--ln);padding-bottom:14px}
    .brand-pill{font-size:12px;padding:3px 10px;border:1px solid var(--ln);background:var(--bg);letter-spacing:.04em}
    .cof{display:grid;gap:14px}
    .cof label{display:grid;gap:5px;font-weight:500;font-size:14px}
    .cof input{padding:11px 12px;border:1px solid #C9C5B8;background:var(--sf);width:100%}
    .row2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    .btn{display:inline-block;background:var(--ink);color:var(--bg);border:1px solid var(--ink);padding:13px 22px;text-decoration:none;cursor:pointer;font-weight:500;text-align:center;transition:background .2s,color .2s}
    .btn:hover{background:transparent;color:var(--ink)}
    .btn:disabled{opacity:.6;cursor:wait}
    .btn.sm{padding:6px 12px;font-size:13px;background:transparent;color:var(--ink)}
    .btn.sm:hover{background:var(--ink);color:var(--bg)}
    .cerr{background:#FBF1F1;color:#9B2C2C;border:1px solid #E5BDBD;padding:11px 14px;font-size:14px}
    .nt{font-size:13px;background:var(--st);padding:12px 14px;line-height:1.45}
    .cosum{border:1px solid var(--ln);padding:22px;background:var(--sf)}
    .cosum h2{font-size:24px;margin-bottom:14px}
    .coln{display:flex;justify-content:space-between;gap:12px;padding:7px 0;font-size:14px}
    .coln.tot{border-top:1px solid var(--ln);margin-top:8px;padding-top:12px;font-weight:600;font-size:17px}
    .addr-box{margin-top:16px;padding-top:14px;border-top:1px solid var(--ln);font-size:13px}
    footer{border-top:1px solid var(--ln);padding:28px 0;font-size:13px;color:var(--mu)}
    @media(max-width:860px){.cogrid,.row2{grid-template-columns:1fr}}
  </style>
</head>
<body>
  <div id="ann">Secure card payment · Order {{ $order->ref() }}</div>
  <header>
    <div class="w hd">
      <a class="logo" href="/">{{ strtoupper($storeName) }}</a>
      <a href="/#shop" style="text-decoration:none;font-size:14px" class="mu">← Return to shop</a>
    </div>
  </header>

  <main class="w">
    <div class="steps">
      <span>1. Basket</span>
      <span>›</span>
      <span>2. Checkout details</span>
      <span>›</span>
      <span class="cur">3. Payment</span>
      <span>›</span>
      <span>4. Confirmation</span>
    </div>

    <h1 style="font-size:38px;margin-bottom:18px">Complete your payment</h1>

    <div class="cogrid">
      <section class="pay-card" aria-label="Card payment form">
        <div class="pay-head">
          <div>
            <h2 style="font-size:24px">Card details</h2>
            <p class="mu" style="margin:4px 0 0;font-size:13px">Order {{ $order->ref() }} · {{ $order->email }}</p>
          </div>
          <span class="brand-pill" id="brand-badge">Card</span>
        </div>

        @if($errors->any())
          <div class="cerr" id="pay-err" role="alert">
            @foreach($errors->all() as $error)
              <div>{{ $error }}</div>
            @endforeach
          </div>
        @else
          <div class="cerr" id="pay-err" role="alert" style="display:none"></div>
        @endif

        <form method="POST" action="{{ route('payment.process', ['refDigits' => $refDigits]) }}" class="cof" id="pay-form">
          @csrf
          <input type="hidden" name="token" value="{{ $token }}">

          <label>
            Name on card
            <input type="text" name="cardholder_name" id="cardholder_name" value="{{ old('cardholder_name', $order->shipping_address['name'] ?? '') }}" maxlength="120" required autocomplete="cc-name" placeholder="e.g. Jane Smith">
          </label>

          <label>
            Card number
            <input type="text" name="card_number" id="card_number" inputmode="numeric" maxlength="23" required autocomplete="cc-number" placeholder="4242 4242 4242 4242">
          </label>

          <div class="row2">
            <label>
              Expiry (MM/YY)
              <input type="text" name="expiry" id="expiry" value="{{ old('expiry') }}" inputmode="numeric" maxlength="5" required autocomplete="cc-exp" placeholder="12/34">
            </label>
            <label>
              CVC
              <input type="password" name="cvc" id="cvc" inputmode="numeric" maxlength="4" required autocomplete="cc-csc" placeholder="123">
            </label>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <span class="mu" style="font-size:12px">Quick test: Visa <code>4242 4242 4242 4242</code> · Decline: <code>4000 0000 0000 0002</code></span>
            <button type="button" class="btn sm" id="fill-test">Fill test card</button>
          </div>

          <button type="submit" class="btn" id="pay-btn">
            Pay {{ \App\Services\StoreSettingsService::gbp($order->total_pence) }} &amp; Confirm Order
          </button>

          <div class="nt">
            <b>Security notice:</b> Only the <b>last 4 digits</b> of your card are recorded for order verification (stored separately in SQLite). Your full card number and CVC are never saved.
          </div>
        </form>
      </section>

      <aside class="cosum">
        <h2>Order {{ $order->ref() }}</h2>
        @foreach($order->items as $item)
          <div class="coln">
            <span>{{ $item->title }} × {{ $item->quantity }}</span>
            <span>{{ \App\Services\StoreSettingsService::gbp($item->price_pence * $item->quantity) }}</span>
          </div>
        @endforeach

        <div class="coln" style="border-top:1px solid var(--ln);margin-top:8px;padding-top:10px">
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
          <span>Total to pay</span>
          <span>{{ \App\Services\StoreSettingsService::gbp($order->total_pence) }}</span>
        </div>

        @php($ship = $order->shipping_address ?? [])
        <div class="addr-box">
          <div style="font-weight:600;margin-bottom:4px">Delivering to</div>
          <div class="mu">
            {{ $ship['name'] ?? '' }}<br>
            {{ $ship['line1'] ?? '' }}@if(!empty($ship['line2'])), {{ $ship['line2'] }}@endif<br>
            {{ $ship['city'] ?? '' }}@if(!empty($ship['county'])), {{ $ship['county'] }}@endif<br>
            {{ $ship['postcode'] ?? '' }}, United Kingdom
          </div>
        </div>
      </aside>
    </div>
  </main>

  <footer>
    <div class="w">
      {{ $storeName }} · Separate Payment Gateway · Order {{ $order->ref() }}
    </div>
  </footer>

  <script>
    (function () {
      const cardEl = document.getElementById('card_number');
      const expEl = document.getElementById('expiry');
      const cvcEl = document.getElementById('cvc');
      const badge = document.getElementById('brand-badge');
      const form = document.getElementById('pay-form');
      const btn = document.getElementById('pay-btn');

      function detectBrand(digits) {
        if (!digits) return 'Card';
        if (digits.startsWith('4')) return 'Visa';
        if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) return 'Mastercard';
        if (/^3[47]/.test(digits)) return 'American Express';
        if (/^(6011|64[4-9]|65)/.test(digits)) return 'Discover';
        if (/^(30[0-5]|36|38)/.test(digits)) return 'Diners Club';
        if (/^35(2[89]|[3-8]\d)/.test(digits)) return 'JCB';
        return 'Unknown';
      }

      function updateBrand(digits) {
        const b = detectBrand(digits);
        badge.textContent = b === 'Unknown' ? 'Invalid card' : b;
      }

      function luhnOk(digits) {
        if (digits.length < 13 || digits.length > 19) return false;
        let sum = 0, alt = false;
        for (let i = digits.length - 1; i >= 0; i--) {
          let n = parseInt(digits[i], 10);
          if (alt) { n *= 2; if (n > 9) n -= 9; }
          sum += n;
          alt = !alt;
        }
        return sum % 10 === 0;
      }

      function validateClientCard() {
        const d = cardEl.value.replace(/\D/g, '');
        const c = cvcEl.value.replace(/\D/g, '');
        const brand = detectBrand(d);
        const lengths = {
          'Visa': [13, 16, 19],
          'Mastercard': [16],
          'American Express': [15],
          'Discover': [16, 19],
          'Diners Club': [14],
          'JCB': [16]
        }[brand] || [];
        if (/^(\d)\1+$/.test(d)) return 'This card number is not valid. Enter a real card number.';
        if (!lengths.includes(d.length)) return 'Unrecognised card number. Enter a valid Visa, Mastercard, American Express, or Discover card.';
        if (!luhnOk(d)) return 'Invalid card number (failed card checksum). Please check the digits.';
        const expCvc = brand === 'American Express' ? 4 : 3;
        if (c.length !== expCvc) return brand + ' cards require a ' + expCvc + '-digit CVC.';
        return null;
      }

      cardEl.addEventListener('input', function () {
        const d = this.value.replace(/\D/g, '').slice(0, 19);
        this.value = d.replace(/(.{4})/g, '$1 ').trim();
        updateBrand(d);
      });

      expEl.addEventListener('input', function () {
        const d = this.value.replace(/\D/g, '').slice(0, 4);
        this.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
      });

      cvcEl.addEventListener('input', function () {
        this.value = this.value.replace(/\D/g, '').slice(0, 4);
      });

      document.getElementById('fill-test').addEventListener('click', function () {
        if (!document.getElementById('cardholder_name').value.trim()) {
          document.getElementById('cardholder_name').value = 'Test Customer';
        }
        cardEl.value = '4242 4242 4242 4242';
        expEl.value = '12/34';
        cvcEl.value = '123';
        updateBrand('4242424242424242');
      });

      form.addEventListener('submit', function (e) {
        const errBox = document.getElementById('pay-err');
        const msg = validateClientCard();
        if (msg) {
          e.preventDefault();
          errBox.textContent = msg;
          errBox.style.display = 'block';
          return;
        }
        errBox.style.display = 'none';
        btn.disabled = true;
        btn.textContent = 'Processing payment…';
      });
    })();
  </script>
</body>
</html>
