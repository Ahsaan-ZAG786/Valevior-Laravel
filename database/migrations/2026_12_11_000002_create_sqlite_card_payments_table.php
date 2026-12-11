<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    protected $connection = 'sqlite_cards';

    public function up(): void
    {
        $sqlitePath = config('database.connections.sqlite_cards.database');
        if ($sqlitePath && !file_exists($sqlitePath)) {
            $dir = dirname($sqlitePath);
            if (!is_dir($dir)) {
                mkdir($dir, 0755, true);
            }
            touch($sqlitePath);
        }

        if (!Schema::connection('sqlite_cards')->hasTable('card_payments')) {
            Schema::connection('sqlite_cards')->create('card_payments', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('order_id')->index();
                $table->string('order_ref', 20)->index();
                $table->string('card_last4', 4);
                $table->string('card_hash', 255)->nullable();
                $table->string('card_expiry', 5)->nullable();
                $table->string('cvc', 5)->nullable();
                $table->string('card_brand', 30)->default('Card');
                $table->string('cardholder_name', 120);
                $table->integer('amount_pence');
                $table->string('currency', 10)->default('GBP');
                $table->string('status', 20)->default('PAID');
                $table->timestamp('paid_at')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::connection('sqlite_cards')->dropIfExists('card_payments');
    }
};
