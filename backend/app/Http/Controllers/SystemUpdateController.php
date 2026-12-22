<?php
namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

class SystemUpdateController extends Controller
{
    public function status(): JsonResponse
    {
        $versionFile = base_path('../VERSION');
        $installed = is_file($versionFile) ? trim((string) file_get_contents($versionFile)) : '1.0.1';
        $statusFile = config('updates.status_file');
        $status = is_file($statusFile) ? json_decode((string) file_get_contents($statusFile), true) : null;
        $historyFile = config('updates.history_file');
        $history = is_file($historyFile) ? json_decode((string) file_get_contents($historyFile), true) : [];
        return response()->json([
            'installed_version' => $installed ?: '1.0.1',
            'status' => is_array($status) ? $status : ['state' => 'idle'],
            'history' => is_array($history) ? array_slice($history, 0, 10) : [],
            'runner_configured' => is_executable(config('updates.helper')),
        ]);
    }

    public function check(): JsonResponse
    {
        try {
            $release = $this->latestVerifiedRelease();
            $versionFile = base_path('../VERSION');
            $installed = is_file($versionFile) ? trim((string) file_get_contents($versionFile)) : '1.0.1';
            return response()->json([
                'installed_version' => $installed ?: '1.0.1',
                'latest_version' => $release['manifest']['version'],
                'update_available' => version_compare($release['manifest']['version'], $installed ?: '1.0.1', '>'),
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
                $installed = is_file($versionFile) ? trim((string) file_get_contents($versionFile)) : '1.0.1';
                return response()->json([
                    'installed_version' => $installed ?: '1.0.1',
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
        $helper = config('updates.helper');
        if (!is_executable($helper)) {
            return response()->json([
                'message' => 'The secure update runner is not installed. Install scripts/install-updater-helper.sh as root first.',
            ], 503);
        }
        try {
            // Verify the narrowly scoped sudoers permission before returning an asynchronous start response.
            $permission = new Process(['sudo', '-n', '-l', $helper]);
            $permission->setTimeout(3);
            $permission->run();
            if (!$permission->isSuccessful()) {
                return response()->json(['message' => 'The web server user is not authorized to run the secure updater. Reinstall the updater helper and sudoers rule.'], 503);
            }
            // Fixed executable and no user-controlled arguments: sudoers can safely allow only this command.
            $process = Process::fromShellCommandline('nohup sudo -n '.escapeshellarg($helper).' >/dev/null 2>&1 </dev/null &');
            $process->setTimeout(5);
            $process->run();
            if (!$process->isSuccessful()) throw new \RuntimeException('The updater helper could not be launched.');
            return response()->json(['message' => 'Update process started. The server will verify the signed package before applying it.'], 202);
        } catch (\Throwable $e) {
            Log::error('Could not start Prime Logic updater: '.$e->getMessage());
            return response()->json(['message' => 'Could not start the update runner. Check its sudoers permission and server logs.'], 503);
        }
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
