# Prime Logic Laravel API

Laravel 12 application deployed under the single domain `primelogic.com.np`. The web root must be `backend/public`; the React build is copied there by `install.sh`.

## Local development

```bash
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

## API

Public routes: `/api/public/config`, `/api/public/products`, `/api/public/products/{slug}`, `/api/public/pages/{slug}`, `/api/auth/register`, `/api/auth/login`, `/api/contact`, `/api/licenses/activate`, `/api/licenses/validate`.

Authenticated customer routes: `/api/auth/me`, `/api/auth/logout`, `/api/customer/profile`, `/api/customer/orders`, `/api/customer/licenses`, `/api/customer/tickets`, `/api/checkout/intent`.

Admin routes use Sanctum authentication and the `admin` middleware under `/api/admin/*`.

## Operational rules

- Never expose this project root as the web root; expose only `public/`.
- Keep `.env`, `vendor/`, `storage/`, database backups and Git deploy credentials private.
- `checkout/intent` creates an unpaid order; it does not charge a card or confirm payment.
- License signing is optional in the current foundation. Do not claim offline-verifiable signatures until Ed25519 signing and a client verification SDK are implemented and tested.
- Run migrations with `php artisan migrate --force`; do not use `migrate:fresh` against production.
