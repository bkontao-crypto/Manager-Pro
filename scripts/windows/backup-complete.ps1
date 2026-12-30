# Station Manager Pro — sauvegarde complète : dump PostgreSQL + fichiers locaux + Supabase Storage
# Crée une archive .zip vérifiée (manifeste SHA-256) sur un disque externe ou un dossier hors du projet.
# Usage : powershell -ExecutionPolicy Bypass -File .\scripts\windows\backup-complete.ps1 -DestinationRoot E:\StationManagerBackups
# Remarque : Compress-Archive (Windows PowerShell 5.1) est limité à environ 2 Go par archive.
param(
    [Parameter(Mandatory = $true)]
    [string]$DestinationRoot
)

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($PSScriptRoot, '..', '..'))
Set-Location $root

function Read-EnvValue([string]$Name, [string]$Default = '') {
    # Même priorité que dotenv : l'environnement du processus remplace .env.
    $fromEnv = [Environment]::GetEnvironmentVariable($Name)
    if ($null -ne $fromEnv -and $fromEnv -ne '') { return $fromEnv }
    $envFile = Join-Path $root '.env'
    if (Test-Path -LiteralPath $envFile) {
        foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
            if ($line -match '^\s*#') { continue }
            if ($line -match ('^\s*' + [regex]::Escape($Name) + '\s*=\s*(.*)$')) {
                $v = $Matches[1].Trim()
                $doubleQuote = [string][char]34
                $singleQuote = [string][char]39
                if ($v.Length -ge 2 -and (($v.StartsWith($doubleQuote) -and $v.EndsWith($doubleQuote)) -or ($v.StartsWith($singleQuote) -and $v.EndsWith($singleQuote)))) {
                    $v = $v.Substring(1, $v.Length - 2)
                }
                return $v
            }
        }
    }
    return $Default
}

function Resolve-Dir([string]$Path) {
    if ([System.IO.Path]::IsPathRooted($Path)) { return $Path }
    return [System.IO.Path]::GetFullPath((Join-Path $root $Path))
}

$separators = [char[]]@([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
$rootFull = [System.IO.Path]::GetFullPath($root).TrimEnd($separators) + [System.IO.Path]::DirectorySeparatorChar
$destFull = [System.IO.Path]::GetFullPath($DestinationRoot).TrimEnd($separators) + [System.IO.Path]::DirectorySeparatorChar
if ($destFull.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'La destination doit être hors du dossier du projet.'
}
if (-not (Test-Path -LiteralPath $DestinationRoot)) { New-Item -ItemType Directory -Path $DestinationRoot -Force | Out-Null }

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$archive = Join-Path $DestinationRoot ("smp-complete-$stamp.zip")
$tmpBase = [System.IO.Path]::GetTempPath()
$stage = Join-Path $tmpBase ("smp-stage-$stamp")
$verify = Join-Path $tmpBase ("smp-verify-$stamp")
$started = Get-Date
$ok = $false
$exitCode = 0

try {
    Write-Host '1/5 Sauvegarde PostgreSQL (npm run backup)...' -ForegroundColor Cyan
    & npm run backup
    if ($LASTEXITCODE -ne 0) { throw "La sauvegarde PostgreSQL a échoué (code $LASTEXITCODE). Aucune archive créée." }

    $backupDir = Resolve-Dir (Read-EnvValue 'BACKUP_DIR' '.\backups')
    $dump = $null
    if (Test-Path -LiteralPath $backupDir) {
        $dump = Get-ChildItem -LiteralPath $backupDir -Filter 'smp-*.sql.gz' -File |
            Where-Object { $_.LastWriteTime -ge $started.AddSeconds(-5) } |
            Sort-Object LastWriteTime -Descending | Select-Object -First 1
    }
    if (-not $dump -or $dump.Length -le 0) { throw "Aucun fichier de sauvegarde récent trouvé dans $backupDir." }

    Write-Host '2/5 Préparation du contenu...' -ForegroundColor Cyan
    New-Item -ItemType Directory -Path (Join-Path $stage 'database') -Force | Out-Null
    Copy-Item -LiteralPath $dump.FullName -Destination (Join-Path $stage 'database')

    $uploadDir = Resolve-Dir (Read-EnvValue 'UPLOAD_DIR' '.\uploads')
    if (-not (Test-Path -LiteralPath $uploadDir -PathType Container)) {
        throw "Dossier UPLOAD_DIR absent ($uploadDir) : sauvegarde refusée pour éviter une archive incomplète."
    }
    $stagedUploads = Join-Path $stage 'uploads'
    New-Item -ItemType Directory -Path $stagedUploads -Force | Out-Null
    Get-ChildItem -LiteralPath $uploadDir -Force | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination $stagedUploads -Recurse -Force
    }

    # Vérifier les lignes réellement hébergées dans Supabase, même si le backend d'écriture
    # a depuis été remis à PostgreSQL. Le contrôle est en lecture seule.
    $includeStorage = Read-EnvValue 'BACKUP_INCLUDE_SUPABASE_STORAGE' '0'
    & node 'scripts/check-supabase-storage-backup-required.js'
    if ($LASTEXITCODE -ne 0) { throw "Le contrôle des objets Supabase Storage a échoué (code $LASTEXITCODE)." }
    if ($includeStorage -eq '1') {
        Write-Host '3/6 Export des objets Supabase Storage...' -ForegroundColor Cyan
        $storageDestination = Join-Path $stage 'supabase-storage'
        $storagePrefix = Read-EnvValue 'SUPABASE_STORAGE_BACKUP_PREFIX' ''
        $storageArgs = @('scripts/export-supabase-storage.js', '--destination', $storageDestination, '--verify-database')
        if ($storagePrefix) {
            $storageArgs += @('--prefix', $storagePrefix)
        } else {
            $storageArgs += '--all'
        }
        & node @storageArgs
        if ($LASTEXITCODE -ne 0) { throw ("Supabase Storage export failed (code " + $LASTEXITCODE + ").") }
    } else {
        Write-Host 'Supabase Storage non inclus : BACKUP_INCLUDE_SUPABASE_STORAGE=1 est requis pour activer son export.' -ForegroundColor Yellow
    }

    Write-Host '4/6 Manifeste et empreintes SHA-256...' -ForegroundColor Cyan
    $entries = @(Get-ChildItem -LiteralPath $stage -Recurse -File | ForEach-Object {
        [pscustomobject]@{
            path   = $_.FullName.Substring($stage.Length).TrimStart($separators).Replace([char]92, [char]47)
            size   = $_.Length
            sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash
        }
    })
    $manifest = [ordered]@{
        created_at    = (Get-Date).ToString('s')
        machine       = $env:COMPUTERNAME
        note          = 'Archive de données (base + fichiers locaux + objets Supabase Storage), sans .env ni code secret.'
        database_dump = $dump.Name
        file_count    = $entries.Count
        files         = $entries
    }
    $manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $stage 'MANIFEST.json') -Encoding UTF8

    Write-Host "5/6 Création archive..." -ForegroundColor Cyan
    Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $archive -CompressionLevel Optimal

    Write-Host "6/6 Vérification archive (extraction temporaire)..." -ForegroundColor Cyan
    Expand-Archive -LiteralPath $archive -DestinationPath $verify -Force
    $manifestPath = Join-Path $verify "MANIFEST.json"
    $check = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($f in @($check.files)) {
        $relativePath = ([string]$f.path).Replace([char]47, [System.IO.Path]::DirectorySeparatorChar)
        $p = Join-Path $verify $relativePath
        if (-not (Test-Path -LiteralPath $p)) { throw ("Missing file in archive: " + $f.path) }
        if ((Get-Item -LiteralPath $p).Length -ne [int64]$f.size) { throw ("Wrong file size in archive: " + $f.path) }
        if ((Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $f.sha256) { throw ("Wrong SHA-256 in archive: " + $f.path) }
    }
    $ok = $true
    Write-Host ''
    $archiveSizeBytes = (Get-Item -LiteralPath $archive).Length
    $archiveSizeMb = [math]::Round(($archiveSizeBytes / 1MB), 2)
    $summary = "Sauvegarde complète vérifiée : " + $archive + " (" + $archiveSizeMb + " Mo, " + $entries.Count + " fichiers)"
    Write-Host $summary -ForegroundColor Green
    Write-Host "Cette vérification ne remplace pas un test de restauration sur une base distincte."
} catch {
    Write-Host ("BACKUP FAILED: " + $_.Exception.Message) -ForegroundColor Red
    $exitCode = 1
} finally {
    if (-not $ok -and (Test-Path -LiteralPath $archive)) {
        Remove-Item -LiteralPath $archive -Force
        Write-Host "Incomplete archive removed." -ForegroundColor Yellow
    }
    foreach ($tmp in @($stage, $verify)) {
        if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
    }
}
exit $exitCode
