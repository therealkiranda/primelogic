# Prime Logic v1.0.0 — Source Audit

## Corrected in this package

1. **Homepage 3D experience:** retained the existing Three.js sphere and added directional pointer selection, mouse-wheel selection, keyboard navigation and visible service selector tabs. The sphere responds to the selected service while the selected title and description are shown in the hero.
2. **Service content:** updated the four spotlight services to Web Design & Development, Web Hosting & Cloud, Mobile App Development and Social Media Marketing.
3. **Secondary-page 3D element:** replaced the static CSS `PL` orb with the shared animated Three.js sphere and selectable service labels. This prevents the large static orb from being a content-obscuring layer.
4. **Homepage portfolio visibility:** added a selected-projects section for Grand Lumiere Hotel PMS and HostPanel.
5. **Single-domain deployment:** corrected the prior destructive build deployment that copied Vite `dist/` over Laravel `public/` and could overwrite `public/index.php`. The Vite entry is now stored at `backend/public/spa/index.html`; hashed assets are in `backend/public/assets/`.
6. **SPA routing:** updated the Laravel SPA controller to serve `public/spa/index.html`, leaving Laravel API routes and front controller intact.
7. **Install/update:** corrected frontend asset synchronization, retained the Laravel front controller, added SQLite config for feature tests, and added database license issuance for purchased quantity rather than silently issuing one key for multiple units.
8. **Git:** updated ignore rules so Laravel's required `public/index.php` and `.htaccess` are included in the initial Git commit.
9. **Installer safety:** refuses to overwrite a non-empty app directory and configures both localhost and 127.0.0.1 MySQL accounts.

## Known defects / incomplete functionality not represented as finished

- Customer portal data pages and most admin management pages still show demo data or nonfunctional action buttons. They are not a finished SaaS back office.
- The backend has customer authentication, contact intake, public catalogue, order creation, admin CRUD endpoints and basic licensing endpoints, but the frontend is not fully connected to all of them.
- Payment gateway checkout and signed webhooks are not implemented. The current order workflow is manual/unpaid until an administrator changes payment status.
- Password-reset email, transactional email, admin MFA, protected downloads, release file distribution and offline licensing SDK verification are not implemented.
- Licensing activation concurrency and domain ownership verification need additional hardening before commercial distribution.
- The installer configures the existing domain vhost and may replace HostPanel-generated Nginx content. Review the generated vhost and verify HostPanel compatibility before running it on a server with other sites.

## Test status

- Shell syntax: passed for `install.sh` and `update.sh`.
- PHP syntax: passed for all 43 PHP files.
- npm install / Vite build / full TypeScript check: not completed because the package registry request timed out in the build environment.
- Composer install / PHPUnit: not run because Composer and vendor dependencies were unavailable.
- Browser / Chrome / mobile touch / target VM Nginx testing: not run; no connected target VM/browser session was available.

This is an audited source package with fixes, not a claim of production certification. Complete the listed integration work and run the target-server acceptance tests before taking commercial payments or publishing it as a finished licensing platform.


## HostPanel deployment warning

The generic installer is not safe for the existing HostPanel VM02: it assumes PHP 8.3, installs MySQL/Nginx packages, and rewrites the HostPanel-managed vhost. This package now makes `install.sh` refuse to run when `/opt/hostpanel` is present and includes `HOSTPANEL-INSTALL.md`. Final Nginx integration must be applied through HostPanel's supported custom configuration mechanism; the exact mechanism has not yet been verified against the live panel.
