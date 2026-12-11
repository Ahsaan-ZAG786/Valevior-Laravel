<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\CardPaymentRecord;
use App\Models\Order;
use App\Models\Variant;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

class ValevoirFlowTest extends TestCase
{
    use RefreshDatabase;

    private string $tempSqlite;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tempSqlite = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'valevoir_test_cards_' . uniqid() . '.sqlite';
        \Illuminate\Support\Facades\DB::purge('sqlite_cards');
        Config::set('database.connections.sqlite_cards.database', $this->tempSqlite);
        $this->seed(DatabaseSeeder::class);
    }

    protected function tearDown(): void
    {
        \Illuminate\Support\Facades\DB::purge('sqlite_cards');
        if (file_exists($this->tempSqlite)) {
            @unlink($this->tempSqlite);
        }
        parent::tearDown();
    }

    public function test_full_checkout_to_separate_payment_page_to_sqlite_and_admin_display(): void
    {
        // 1. Storefront & Catalog
        $this->get('/')->assertOk()->assertSee('VALEVOIR');

        $catalogRes = $this->getJson('/api/store/catalog')->assertOk();
        $catalogRes->assertJsonStructure(['collections', 'products']);
        $this->assertGreaterThanOrEqual(10, count($catalogRes->json('products')));

        $variant = Variant::whereHas('product', fn ($q) => $q->where('status', 'ACTIVE'))
            ->where('stock', '>', 0)
            ->firstOrFail();
        $initialStock = $variant->stock;

        // 2. Place Order on Checkout -> returns separate Payment Page URL
        $checkoutRes = $this->postJson('/api/store/checkout', [
            'email' => 'buyer@example.co.uk',
            'name' => 'Jane Smith',
            'phone' => '07700900123',
            'shipping' => [
                'line1' => '10 Downing Street',
                'line2' => '',
                'city' => 'London',
                'county' => 'Greater London',
                'postcode' => 'SW1A 2AA',
            ],
            'marketingOptIn' => true,
            'idempotencyKey' => 'vv-test-' . uniqid(),
            'items' => [
                ['variantId' => $variant->id, 'quantity' => 1],
            ],
        ]);

        $checkoutRes->assertStatus(201);
        $paymentUrl = $checkoutRes->json('paymentUrl');
        $this->assertNotEmpty($paymentUrl);
        $this->assertStringContainsString('/payment/', $paymentUrl);

        $order = Order::firstOrFail();
        $this->assertEquals('PENDING', $order->status);
        $this->assertEquals('UNPAID', $order->payment_status);
        $this->assertEquals($initialStock - 1, $variant->fresh()->stock);

        // 3. Visit the completely separate Payment Page
        $this->get($paymentUrl)
            ->assertOk()
            ->assertSee('Complete your payment')
            ->assertSee($order->ref());

        // 4a. Random / fake card numbers must be rejected
        $payPostUrl = route('payment.process', ['refDigits' => $order->refDigits()]);
        foreach (['8585 8585 8585 8585', '4444 4444 4444 4444', '4242 4242 4242 8765'] as $badCard) {
            $this->post($payPostUrl, [
                'token' => $order->payment_token,
                'cardholder_name' => 'Jane Smith',
                'card_number' => $badCard,
                'expiry' => '12/34',
                'cvc' => '456',
            ])->assertSessionHasErrors('card_number');
        }
        $this->assertEquals('UNPAID', $order->fresh()->payment_status);
        $this->assertEquals(0, CardPaymentRecord::count());

        // 4b. Submit valid Luhn Visa card on the separate Payment Page
        $payRes = $this->post($payPostUrl, [
            'token' => $order->payment_token,
            'cardholder_name' => 'Jane Smith',
            'card_number' => '4532 0151 1283 0366',
            'expiry' => '12/34',
            'cvc' => '456',
        ]);

        $payRes->assertRedirect(route('payment.complete', [
            'refDigits' => $order->refDigits(),
            'token' => $order->payment_token,
        ]));

        // Verify confirmation page (no Card used banner)
        $this->get($payRes->headers->get('Location'))
            ->assertOk()
            ->assertSee('Payment successful')
            ->assertDontSee('Card used:');

        // Verify MySQL order updated
        $order->refresh();
        $this->assertEquals('PAID', $order->payment_status);
        $this->assertEquals('CONFIRMED', $order->status);
        $this->assertNotNull($order->paid_at);

        // Verify last 4 digits + one-way 16-digit bcrypt hash + expiry + brand + cardholder stored in SQLite (CVC & plain PAN discarded)
        $this->assertFileExists($this->tempSqlite);
        $sqliteRecord = CardPaymentRecord::where('order_id', $order->id)->first();
        $this->assertNotNull($sqliteRecord);
        $this->assertEquals('0366', $sqliteRecord->card_last4);
        $this->assertNotEmpty($sqliteRecord->card_hash);
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('4532015112830366', $sqliteRecord->card_hash));
        $this->assertNotEquals('4532015112830366', $sqliteRecord->card_hash);
        $this->assertEquals('12/34', $sqliteRecord->card_expiry);
        $this->assertEquals('Visa', $sqliteRecord->card_brand);
        $this->assertEquals('Jane Smith', $sqliteRecord->cardholder_name);
        $this->assertEquals($order->ref(), $sqliteRecord->order_ref);
        $this->assertArrayNotHasKey('cvc', $sqliteRecord->toArray());

        // 5. Admin Panel reads from SQLite & displays card last 4 + expiry
        $admin = AdminUser::where('role', 'OWNER')->firstOrFail();

        $this->actingAs($admin, 'admin')
            ->get('/admin/orders')
            ->assertOk()
            ->assertSee($order->ref())
            ->assertSee('0366')
            ->assertSee($sqliteRecord->card_hash);

        $this->actingAs($admin, 'admin')
            ->get('/admin/orders/' . $order->id)
            ->assertOk()
            ->assertSee('Card Payment (Read from SQLite)')
            ->assertSee('0366')
            ->assertSee('12/34')
            ->assertSee($sqliteRecord->card_hash);

        $this->actingAs($admin, 'admin')
            ->get('/admin/card-payments')
            ->assertOk()
            ->assertSee('0366')
            ->assertSee('12/34')
            ->assertSee($sqliteRecord->card_hash)
            ->assertSee($order->ref());

        $this->actingAs($admin, 'admin')
            ->get('/invoice/' . $order->id)
            ->assertOk()
            ->assertSee($order->ref())
            ->assertSee('0366');

        $this->actingAs($admin, 'admin')
            ->get('/admin')
            ->assertOk()
            ->assertSee('0366')
            ->assertSee($sqliteRecord->card_hash);
    }

    public function test_admin_login_products_inventory_and_settings(): void
    {
        $this->get('/admin')->assertRedirect('/login');

        $this->post('/login', [
            'email' => env('ADMIN_SEED_EMAIL', 'admin@valevoir.co.uk'),
            'password' => env('ADMIN_SEED_PASSWORD', 'ValevoirAdmin123!'),
        ])->assertRedirect('/admin');

        $this->get('/admin/products')->assertOk()->assertSee('Demo Three-Tier Heated Airer');
        $this->get('/admin/products/new')->assertOk()->assertSee('Add product');
        $this->get('/admin/inventory')->assertOk()->assertSee('Inventory');
        $this->get('/admin/settings')->assertOk()->assertSee('Store details');

        $created = $this->postJson('/api/admin/products', [
            'title' => 'Laravel Test Airer',
            'descriptionHtml' => '<p>Test description</p>',
            'status' => 'ACTIVE',
            'variants' => [[
                'title' => 'Default',
                'price' => '99.00',
                'sku' => 'LARAVEL-TEST-1',
                'stock' => 10,
                'enabled' => true,
            ]],
        ]);
        $created->assertStatus(201);
        $pid = $created->json('id');

        $this->get('/admin/products/' . $pid)->assertOk()->assertSee('Laravel Test Airer');

        $this->putJson('/api/admin/settings/delivery', [
            'label' => 'Standard UK',
            'flatPence' => 395,
            'freeOverPence' => 5000,
        ])->assertOk()->assertJson(['flatPence' => 395]);
    }

    public function test_https_proxy_headers_generate_https_form_action_on_payment_page(): void
    {
        $variant = Variant::whereHas('product', fn ($q) => $q->where('status', 'ACTIVE'))
            ->where('stock', '>', 0)
            ->firstOrFail();

        $checkoutRes = $this->withHeaders([
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'valevior-laravel-production.up.railway.app',
        ])->postJson('/api/store/checkout', [
            'email' => 'proxy@example.co.uk',
            'name' => 'Proxy Tester',
            'shipping' => [
                'line1' => '10 Downing Street',
                'city' => 'London',
                'postcode' => 'SW1A 2AA',
            ],
            'idempotencyKey' => 'vv-proxy-' . uniqid(),
            'items' => [['variantId' => $variant->id, 'quantity' => 1]],
        ])->assertStatus(201);

        $paymentUrl = $checkoutRes->json('paymentUrl');
        $this->assertStringStartsWith('https://', $paymentUrl);

        $order = Order::firstOrFail();
        $this->withHeaders([
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'valevior-laravel-production.up.railway.app',
        ])->get('/payment/' . $order->refDigits() . '?token=' . $order->payment_token)
            ->assertOk()
            ->assertSee('action="https://valevior-laravel-production.up.railway.app/payment/' . $order->refDigits() . '"', false);
    }
}
