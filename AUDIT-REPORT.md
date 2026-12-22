# Prime Logic v1.0.1 — Source Audit

## Changes in 1.0.1

1. Removed unnecessary Sanctum stateful API middleware. The frontend authenticates with Sanctum personal access tokens in the Authorization Bearer header; it does not use cookie-based SPA authentication or the CSRF-cookie flow.
2. Removed credentialed cookie mode from the frontend API fetch client.
3. Added a scrollable mobile admin drawer navigation and body scroll lock while the drawer is open.
4. Added dedicated routes for each settings category and a dedicated System Updates page. The previous inline scroll-to-updates behaviour and placeholder alert handlers in the Settings cards were removed.
5. Added a settings editor that loads and saves values through the existing `/api/admin/settings` endpoints. These values are persisted; a setting only changes runtime behaviour where the corresponding feature reads that setting.
6. Changed `/api/health` to report the actual root `VERSION` file rather than a hardcoded release number.
7. Added `scripts/install-hostpanel.sh` for fresh installations on an already configured HostPanel website. It does not install or rewrite Nginx, PHP, MySQL, HostPanel or SSL.
8. Updated the secure updater to refresh its installed root-owned runner after a successful update.

## Deployment and updater review

- The GitHub release workflow builds the frontend and places the generated Vite files under `backend/public/spa` and `backend/public/assets` before creating the signed update ZIP.
- The signed updater verifies the Ed25519 manifest signature and package SHA-256 before extracting, backs up code and MySQL, preserves `.env`, `backend/storage` and `backend/public/storage`, applies migrations, rebuilds Laravel caches and has a rollback path.
- The existing server's root-owned updater helper is a separate installed copy. After pulling this source update on VM02, reinstall that helper once using `scripts/install-updater-helper.sh` so the new self-refresh behaviour is active for subsequent updates.
- The signed update workflow still requires the repository's `PRIMELOGIC_UPDATE_SIGNING_KEY` secret to match `backend/config/update-public.pem`. No private signing key is included in this source ZIP.

## Known limitations

- The Settings editor persists arbitrary section values through the existing settings API. It does not automatically wire every setting into every business workflow; each feature must explicitly consume its relevant key.
- Product, order, customer, license, release, support and CMS screens still contain demo/preview data or incomplete management actions. They should not be treated as a finished operational back office.
- Payment gateway checkout and signed webhooks, transactional email delivery, password-reset email, admin MFA, protected downloads and complete licensing hardening remain incomplete.
- No live VM02 Nginx, HostPanel, Chrome Android or SSL certificate test was possible from this source-only audit.

## Validation performed for this package

- PHP syntax checks passed for changed PHP files.
- Bash syntax checks passed for the installer and updater scripts.
- Frontend dependency installation/build and TypeScript checks could not be completed in this environment because the npm registry dependency download timed out. The GitHub Actions release workflow is configured to run TypeScript build and backend PHPUnit before publishing a signed release.
