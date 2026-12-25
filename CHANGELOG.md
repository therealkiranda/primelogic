## 1.0.8 — 2026-12-25
- Initialize and refresh Laravel Sanctum CSRF cookies before state-changing API requests.
- Send the decoded XSRF-TOKEN cookie in the X-XSRF-TOKEN header for POST, PUT, PATCH and DELETE requests, fixing CSRF token mismatch during admin actions and system updates.

## 1.0.7 — 2026-12-25
- Replaced the raw JSON administration settings editor with labeled, typed form controls and accessible boolean switches.
- Added responsive mobile layouts for admin settings, dashboard panels, tables, checkout, authentication and public pages.
- Fixed the public mobile navigation toggle so the hamburger menu opens the navigation drawer.

## 1.0.5 — 2026-12-25
- Connected the public product catalogue and product detail pages to published Laravel products.
- Connected public CMS rendering, including pages created with custom slugs.
- Replaced customer demo data with authenticated orders, licenses, support tickets and profile data.
- Replaced the fake checkout confirmation with server-priced Laravel order creation and configurable manual bank-transfer instructions.
- Added private printable customer invoices with browser Print / Save as PDF.
- Added administrator customer suspension/reactivation and enforced account status on authenticated API routes.
- Added password reset endpoints and UI using Laravel's password broker, with explicit SMTP configuration checks.
- Hardened license activation with stable instance identity and non-mutating domain validation.
- Added private product release uploads, publishing, SHA-256 metadata and active-license-only customer downloads.
- Added feature tests for checkout, account suspension, mail configuration, invoice privacy and release download authorization.

## 1.0.4 — 2026-12-25
- Merged the CMS Pages & Sections manager into the main branch.
- Connected CMS page listing, creation, editing, JSON content validation, SEO metadata, and draft/published status to the Laravel admin API.
- Fixed frontend TypeScript imports required by the CMS integration.

## 1.0.3
- Updater starts through a systemd path unit (no sudo from PHP).
- Separate rate limits per endpoint.
- Frontend API base defaults to /api.
- Settings pages and System Updates routes connected.
- Licence key hashes hidden from API responses.

# Changelog

## 1.0.2 — 2026-12-22 (deployment and updater correction)

- Added the required Laravel `backend/resources/views` directory to source and release packages.
- Added CI and release-package checks to prevent publishing an archive without the Laravel views directory.
- Made the updater reject an incomplete package before enabling maintenance mode.
- Added the missing Laravel resources directory to the updater ownership adjustment.
- Added `mysqldump --no-tablespaces` so database backups do not require the MySQL PROCESS privilege.

## 1.0.0 — 2026-12-19 (audited source package)

- Preserved the homepage Three.js sphere and added pointer-direction, wheel, keyboard and service-tab selection for the service spotlight.
- Added the requested service labels: Web Design & Development, Web Hosting & Cloud, Mobile App Development and Social Media Marketing.
- Replaced the static PL orb used by secondary content pages with the shared animated 3D sphere and service selector.
- Added a homepage selected-projects showcase for Grand Lumiere Hotel PMS and HostPanel.
- Corrected the single-domain deployment layout: React files now live in `backend/public/assets` and `backend/public/spa`; Laravel's `backend/public/index.php` is preserved.
- Updated the SPA controller and install/update scripts to use the corrected public layout.
- Kept customer uploads, storage and `.env` outside release asset synchronization.
- Added `/api/health` endpoint.
- Fixed a duplicate React import in ContentPage.

## Known incomplete scope

- Customer portal and most admin data tables remain demo/presentation data and are not fully wired to API endpoints.
- Payment provider integration, MFA, transactional email, password reset delivery, protected downloads, release distribution and offline licence verification remain incomplete.
- No target-server deployment or full browser test was performed during packaging.
