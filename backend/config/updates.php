<?php
return [
    'repository' => env('PRIMELOGIC_UPDATE_REPOSITORY', 'therealkiranda/primelogic'),
    'public_key_file' => env('PRIMELOGIC_UPDATE_PUBLIC_KEY_FILE', __DIR__.'/update-public.pem'),
    'status_file' => storage_path('app/updates/status.json'),
    'history_file' => storage_path('app/updates/history.json'),
    'helper' => env('PRIMELOGIC_UPDATE_HELPER', '/usr/local/sbin/primelogic-update'),
    'installed_version_file' => base_path('../../VERSION'),
];
