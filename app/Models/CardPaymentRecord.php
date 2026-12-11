<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CardPaymentRecord extends Model
{
    protected $connection = 'sqlite_cards';
    protected $table = 'card_payments';

    protected $fillable = [
        'order_id',
        'order_ref',
        'card_last4',
        'card_hash',
        'card_expiry',
        'card_brand',
        'cardholder_name',
        'amount_pence',
        'currency',
        'status',
        'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'paid_at' => 'datetime',
        ];
    }
}
