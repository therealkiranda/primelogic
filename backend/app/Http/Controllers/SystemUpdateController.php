<?php
namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SystemUpdateController extends Controller
{
    public function status(): JsonResponse
    {
        $versionFile = base_path('../VERSION');
        $installed = is_file($versionFile) ? trim((string) file_get_contents($versionFile)) : '1.0.0';
        $statusFile = config('updates.status_file');
        $status = is_file($statusFile) ? json_decode((string) file_get_contents($statusFile), true) : null;
        $request = dirname($statusFile).'/request';
        if (is_file($request) && time() - (int) filemtime($request) > 60) {
            @unlink($request);
            $status = ['state' => 'failed', 'message' => 'The update runner did not pick up the request. Check: systemctl status primelogic-update.path'];
            file_put_contents($statusFile, json_encode($status));
        }
        $historyFile = config('updates.history_file');
        $history = is_file($historyFile) ? json_decode((string) file_get_contents($historyFile), true) : [];
        return response()->json([
            'installed_version' => $installed ?: '1.0.0',
            'status' => is_array($status) ? $status : ['state' => 'idle'],
            'history' => is_array($history) ? array_slice($history, 0, 10) : [],
            'runner_configured' => $this->runnerReady(),
        ]);
    }

    public function check(): JsonResponse
    {
        try {
            $release = $this->latestVerifiedRelease();
            $versionFile = base_path('../VERSION');
            $installed = is_file($versionFile) ? trim((string) file_get_contents($versionFile)) : '1.0.0';
            return response()->json([
                'installed_version' => $installed ?: '1.0.0',
                'latest_version' => $release['manifest']['version'],
                'update_available' => version_compare($release['manifest']['version'], $installed ?: '1.0.0', '>'),
                'release' => [
                    'tag' => $release['manifest']['tag'],
                    'name' => $release['release']['name'] ?? $release['manifest']['tag'],
                    'notes' => $release['release']['body'] ?? '',
                    'published_at' => $release['release']['published_at'] ?? null,
                    'package_size' => $release['package']['size'] ?? null,
                    'verified' => true,
                    'sha256' => $release['manifest']['sha256'],
                ],
            ]);
        } catch (\Throwable $e) {
            if (str_contains($e->getMessage(), 'No signed GitHub release has been published yet')) {
                $versionFile = base_path('../VERSION');
                $installed = is_file($versionFile) ? trim((string) file_get_contents($versionFile)) : '1.0.0';
                return response()->json([
                    'installed_version' => $installed ?: '1.0.0',
                    'latest_version' => null,
                    'update_available' => false,
                    'release' => null,
                    'message' => 'No signed release has been published yet. This installation is configured to check the official GitHub release channel.',
                ]);
            }
            Log::warning('Prime Logic update check failed: '.$e->getMessage());
            return response()->json(['message' => 'Could not verify the latest release: '.$e->getMessage()], 502);
        }
    }

    public function install(Request $request): JsonResponse
    {
        abort_unless($request->user()?->role === 'super_admin', 403, 'Only the super administrator can install platform updates.');
        if (!$this->runnerReady()) {
            return response()->json(['message' => 'Update runner is not installed. Run scripts/install-updater-helper.sh as root.'], 503);
        }
        $dir = dirname(config('updates.status_file'));
        $current = is_file(config('updates.status_file')) ? json_decode((string) file_get_contents(config('updates.status_file')), true) : [];
        if (in_array($current['state'] ?? '', ['starting', 'downloading', 'installing'], true)
            && time() - (int) filemtime(config('updates.status_file')) < 1800) {
            return response()->json(['message' => 'An update is already running.'], 409);
        }
        // A root-owned systemd path unit watches this file. PHP never runs sudo or a shell.
        $handle = @fopen($dir.'/request', 'x');
        if ($handle === false) {
            Log::error('Update request file could not be created in '.$dir);
            return response()->json(['message' => 'An update is already queued, or storage/app/updates is not writable.'], 409);
        }
        fclose($handle);
        file_put_contents(config('updates.status_file'), json_encode(['state' => 'starting', 'message' => 'Waiting for the update runner.', 'started_at' => date(DATE_ATOM)]));
        Log::info('Prime Logic update requested by user '.$request->user()->id);
        return response()->json(['message' => 'Update queued. The server will verify the signed package before applying it.'], 202);
    }

    private function runnerReady(): bool
    {
        return is_file(dirname(config('updates.status_file')).'/runner.ready');
    }

    private function latestVerifiedRelease(): array
    {
        $repo = config('updates.repository');
        $response = Http::acceptJson()->withUserAgent('PrimeLogic-Updater/1.0')->timeout(20)->get("https://api.github.com/repos/{$repo}/releases/latest");
        if ($response->status() === 404) {
            throw new \RuntimeException('No signed GitHub release has been published yet. The update checker is configured and will detect the first published release.');
        }
        if (!$response->successful()) {
            throw new \RuntimeException('GitHub returned HTTP '.$response->status().'.');
        }
        $release = $response->json();
        if (!is_array($release) || empty($release['assets']) || !is_array($release['assets'])) {
            throw new \RuntimeException('No published release assets were found.');
        }
        $assets = collect($release['assets'])->keyBy('name');
        foreach (['manifest.json', 'manifest.sig'] as $required) {
            if (!$assets->has($required)) throw new \RuntimeException("Release is missing {$required}.");
        }
        $manifestResponse = Http::timeout(20)->get($assets['manifest.json']['browser_download_url']);
        $signatureResponse = Http::timeout(20)->get($assets['manifest.sig']['browser_download_url']);
        if (!$manifestResponse->successful() || !$signatureResponse->successful()) {
            throw new \RuntimeException('Could not download the release signature files.');
        }
        $raw = $manifestResponse->body();
        $manifest = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        $signature = base64_decode(trim($signatureResponse->body()), true);
        $pem = @file_get_contents(config('updates.public_key_file'));
        if (!$pem || !$signature || !function_exists('sodium_crypto_sign_verify_detached')) {
            throw new \RuntimeException('Ed25519 verification is not available on this server.');
        }
        $der = base64_decode(preg_replace('/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s+/', '', $pem), true);
        $publicKey = $der ? substr($der, -SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES) : '';
        if (strlen($publicKey) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES ||
            !sodium_crypto_sign_verify_detached($signature, $raw, $publicKey)) {
            throw new \RuntimeException('Release signature is invalid. Update rejected.');
        }
        if (($manifest['schema'] ?? null) !== 1 || ($manifest['product'] ?? null) !== 'primelogic' || ($manifest['algorithm'] ?? null) !== 'Ed25519' || empty($manifest['version']) || empty($manifest['tag']) || empty($manifest['package']) ||
            empty($manifest['sha256']) || !preg_match('/^[a-f0-9]{64}$/i', $manifest['sha256'])) {
            throw new \RuntimeException('Signed manifest has an invalid schema.');
        }
        if (($release['tag_name'] ?? '') !== $manifest['tag'] ||
            !str_starts_with($manifest['tag'], 'v') ||
            ltrim($manifest['tag'], 'v') !== $manifest['version']) {
            throw new \RuntimeException('Release tag and signed version do not match.');
        }
        $package = $assets->get($manifest['package']);
        if (!$package) throw new \RuntimeException('Signed package asset is missing from the release.');
        return ['release' => $release, 'manifest' => $manifest, 'package' => $package];
    }
}
