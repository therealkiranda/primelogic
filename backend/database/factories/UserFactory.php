<?php
namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use App\Models\User;

class UserFactory extends Factory
{
    protected $model = User::class;
    protected static ?string $password = null;

    public function definition(): array
    {
        $id = Str::uuid()->toString();

        return [
            'name' => 'Prime Logic Test User',
            'email' => 'test+' . $id . '@example.test',
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'company' => null,
            'role' => 'customer',
            'status' => 'active',
            'remember_token' => Str::random(10),
        ];
    }
}
