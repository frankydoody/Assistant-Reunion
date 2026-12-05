#Requires -Version 5.1
<#
.SYNOPSIS
  Démarre l'assistant de planification de réunions (projet INF 5114).

.DESCRIPTION
  Vérifie et installe tout ce qui est nécessaire, puis démarre le serveur et
  ouvre l'application dans le navigateur. La fenêtre reste ouverte : elle
  affiche le journal du serveur. Ctrl+C arrête le serveur.

  Étapes : Node.js (installé avec winget au besoin), fichier .env, dépendances
  npm, données fictives, port libre, construction du tableau de bord, démarrage.

.PARAMETER Reinstaller
  Force la réinstallation des dépendances npm.

.PARAMETER TesterGemini
  Vérifie la clé et le modèle Gemini avant de démarrer (utilise 1 requête du quota).

.PARAMETER SansNavigateur
  N'ouvre pas le navigateur automatiquement.

.EXAMPLE
  Double-cliquer sur startup.cmd
  ou, dans PowerShell :  powershell -ExecutionPolicy Bypass -File .\startup.ps1
#>
param(
  [switch]$Reinstaller,
  [switch]$TesterGemini,
  [switch]$SansNavigateur
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
$Host.UI.RawUI.WindowTitle = 'Assistant de planification - serveur'

$Racine = $PSScriptRoot
$Projet = Join-Path $Racine 'Projet'
$NodeMinimum = 20
$EstWindows = ($env:OS -eq 'Windows_NT')
$script:Etape = 0

# --- Affichage -----------------------------------------------------------------

function Ecrire-Etape([string]$texte) {
  $script:Etape++
  Write-Host ''
  Write-Host ("[{0}] {1}" -f $script:Etape, $texte) -ForegroundColor Cyan
}
function Ecrire-Ok([string]$texte)        { Write-Host "    OK   $texte" -ForegroundColor Green }
function Ecrire-Info([string]$texte)      { Write-Host "         $texte" -ForegroundColor Gray }
function Ecrire-Attention([string]$texte) { Write-Host "    !    $texte" -ForegroundColor Yellow }
function Arreter([string]$texte)          { throw $texte }

function Attendre-Fermeture {
  Write-Host ''
  Read-Host 'Appuyez sur Entrée pour fermer cette fenêtre' | Out-Null
}

# --- Outils ----------------------------------------------------------------------

# Une fenêtre déjà ouverte garde l'ancienne liste des dossiers de programmes
# (PATH). Après une installation, on relit la liste à jour dans Windows, puis
# on ajoute au besoin le dossier habituel de Node.js : plus besoin de rouvrir
# la fenêtre.
function Rafraichir-Path {
  if (-not $EstWindows) { return }
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $utilisateur = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$machine;$utilisateur"
  $dossiers = @(
    (Join-Path $env:ProgramFiles 'nodejs'),
    (Join-Path $env:LOCALAPPDATA 'Programs\nodejs'),
    (Join-Path $env:APPDATA 'npm')
  )
  foreach ($dossier in $dossiers) {
    if ($dossier -and (Test-Path -LiteralPath $dossier) -and ($env:Path -split ';' -notcontains $dossier)) {
      $env:Path = "$dossier;$env:Path"
    }
  }
}

function Lire-VersionNode {
  $commande = Get-Command node -ErrorAction SilentlyContinue
  if (-not $commande) { return $null }
  try {
    $texte = (& node -v 2>$null | Out-String).Trim()
    if ($texte -match '^v(\d+)\.(\d+)\.(\d+)') {
      return [pscustomobject]@{ Texte = $texte; Majeure = [int]$Matches[1] }
    }
  } catch { }
  return $null
}

function Commande-Npm {
  if ($EstWindows) {
    $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if ($npm) { return $npm.Source }
  }
  $npm = Get-Command npm -ErrorAction SilentlyContinue
  if ($npm) { return $npm.Source }
  return $null
}

function Executer-Npm([string[]]$arguments, [string]$messageErreur) {
  & $script:Npm @arguments
  if ($LASTEXITCODE -ne 0) { Arreter "$messageErreur (code $LASTEXITCODE)." }
}

function Lire-Env([string]$chemin) {
  $valeurs = @{}
  if (-not (Test-Path $chemin)) { return $valeurs }
  foreach ($ligne in Get-Content -LiteralPath $chemin -Encoding UTF8) {
    if ($ligne.TrimStart().StartsWith('#')) { continue }
    if ($ligne -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
      $valeurs[$Matches[1]] = $Matches[2].Trim('"', "'")
    }
  }
  return $valeurs
}

function Port-Occupe([int]$port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $tentative = $client.BeginConnect('127.0.0.1', $port, $null, $null)
    if ($tentative.AsyncWaitHandle.WaitOne(500)) { $client.EndConnect($tentative); return $true }
    return $false
  } catch { return $false } finally { $client.Close() }
}

function Ouvrir-Navigateur([string]$url) {
  if ($SansNavigateur) { return }
  try {
    if ($EstWindows) { Start-Process $url } else { Start-Process 'xdg-open' $url -ErrorAction SilentlyContinue }
  } catch { Ecrire-Info "Ouvrez $url dans votre navigateur." }
}

# --- Démarrage ---------------------------------------------------------------------

$codeSortie = 0
try {
  Write-Host ''
  Write-Host '  Assistant de planification de réunions - INF 5114' -ForegroundColor White
  Write-Host '  Vérification, installation et démarrage' -ForegroundColor DarkGray

  # 1. Système et dossier du projet
  Ecrire-Etape 'Système et fichiers du projet'
  Ecrire-Info ("PowerShell {0}" -f $PSVersionTable.PSVersion)
  if (-not (Test-Path (Join-Path $Projet 'package.json'))) {
    Arreter "Dossier Projet introuvable à côté du script ($Projet). Lancez startup.ps1 depuis la racine du dépôt."
  }
  Ecrire-Ok "Projet trouvé : $Projet"

  # 2. Node.js
  Ecrire-Etape "Node.js (version $NodeMinimum ou plus récente)"
  $node = Lire-VersionNode
  if (-not $node) { Rafraichir-Path; $node = Lire-VersionNode }
  if (-not $node -or $node.Majeure -lt $NodeMinimum) {
    if ($node) { Ecrire-Attention "Node.js $($node.Texte) est trop ancien." } else { Ecrire-Attention 'Node.js est absent.' }
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if (-not $EstWindows -or -not $winget) {
      Arreter "Installez Node.js $NodeMinimum ou plus récent depuis https://nodejs.org (version LTS), puis relancez ce script."
    }
    Ecrire-Info 'Installation de Node.js LTS avec winget (une fenêtre d''autorisation peut apparaître)...'
    & winget install --id OpenJS.NodeJS.LTS --exact --silent --accept-source-agreements --accept-package-agreements
    Rafraichir-Path
    $node = Lire-VersionNode
    if (-not $node -or $node.Majeure -lt $NodeMinimum) {
      Arreter 'Node.js est installé, mais il reste introuvable (dossier inhabituel). Fermez cette fenêtre et relancez startup.cmd.'
    }
  }
  Ecrire-Ok "Node.js $($node.Texte)"

  $script:Npm = Commande-Npm
  if (-not $script:Npm) { Arreter 'npm est introuvable. Réinstallez Node.js depuis https://nodejs.org.' }
  Ecrire-Ok ("npm {0}" -f ((& $script:Npm -v 2>$null | Out-String).Trim()))

  # 3. Configuration (.env)
  Ecrire-Etape 'Configuration (Projet\.env)'
  $fichierEnv = Join-Path $Projet '.env'
  $envRacine = Join-Path $Racine '.env'
  if (-not (Test-Path $fichierEnv)) {
    if (Test-Path $envRacine) {
      Copy-Item -LiteralPath $envRacine -Destination $fichierEnv
      Ecrire-Ok '.env trouvé à la racine : copié dans Projet\.env.'
    } else {
      Copy-Item -LiteralPath (Join-Path $Projet '.env.example') -Destination $fichierEnv
      Ecrire-Attention 'Aucun .env : Projet\.env a été créé à partir de .env.example.'
    }
  } elseif ((Test-Path $envRacine) -and ((Get-Item -LiteralPath $envRacine).LastWriteTime -gt (Get-Item -LiteralPath $fichierEnv).LastWriteTime)) {
    # .env déposé à la racine après un premier lancement : il remplace la copie
    # créée alors (l'ancienne est gardée sous Projet\.env.ancien).
    Copy-Item -LiteralPath $fichierEnv -Destination (Join-Path $Projet '.env.ancien') -Force
    Copy-Item -LiteralPath $envRacine -Destination $fichierEnv -Force
    Ecrire-Ok '.env plus récent trouvé à la racine : copié dans Projet\.env (ancien fichier gardé sous Projet\.env.ancien).'
  }
  $config = Lire-Env $fichierEnv
  $port = 3100
  if ($config.ContainsKey('PORT') -and $config['PORT'] -match '^\d+$') { $port = [int]$config['PORT'] }
  $cle = ''
  if ($config.ContainsKey('GEMINI_API_KEY')) { $cle = $config['GEMINI_API_KEY'] }
  $mode = ''
  if ($config.ContainsKey('IA_MODE')) { $mode = $config['IA_MODE'] }
  if ($mode -eq 'simulee' -or (-not $cle -and $mode -ne 'gemini')) {
    Ecrire-Attention 'IA simulée : aucune clé Gemini dans Projet\.env (ou IA_MODE=simulee). La démo fonctionne quand même.'
  } elseif (-not $cle) {
    Arreter 'IA_MODE=gemini, mais GEMINI_API_KEY est vide dans Projet\.env.'
  } else {
    $modele = 'gemini-3.1-flash-lite'
    if ($config.ContainsKey('GEMINI_MODELE') -and $config['GEMINI_MODELE']) { $modele = $config['GEMINI_MODELE'] }
    Ecrire-Ok "IA : Gemini ($modele), clé présente."
  }
  $adresse = ''
  if ($config.ContainsKey('COURRIEL_ADRESSE')) { $adresse = $config['COURRIEL_ADRESSE'] }
  if ($adresse) {
    if ($config.ContainsKey('COURRIEL_MOT_DE_PASSE') -and $config['COURRIEL_MOT_DE_PASSE']) {
      Ecrire-Ok "Boîte réelle : $adresse (vérifier avec npm run tester-courriel)"
    } else {
      Ecrire-Attention "Boîte réelle : COURRIEL_MOT_DE_PASSE manque pour $adresse. Le mode démo reste offert."
    }
  } else {
    Ecrire-Info 'Boîte réelle : à configurer depuis l''écran d''accueil (« Configurer mon compte »), ou essayer la démo.'
  }
  Ecrire-Ok "Port : $port"

  # 4. Dépendances npm
  Ecrire-Etape 'Dépendances (npm)'
  Push-Location $Projet
  try {
    $modules = Join-Path $Projet 'node_modules'
    $marqueur = Join-Path $modules '.package-lock.json'
    $verrou = Join-Path $Projet 'package-lock.json'
    $aInstaller = $Reinstaller -or -not (Test-Path -LiteralPath $marqueur)
    if (-not $aInstaller -and (Test-Path $verrou)) {
      $aInstaller = (Get-Item -LiteralPath $verrou -Force).LastWriteTime -gt (Get-Item -LiteralPath $marqueur -Force).LastWriteTime
    }
    if ($aInstaller) {
      Ecrire-Info 'Installation des dépendances (première fois : environ une minute)...'
      Executer-Npm @('install', '--no-audit', '--no-fund') 'L''installation des dépendances a échoué. Vérifiez la connexion Internet'
      Ecrire-Ok 'Dépendances installées.'
    } else {
      Ecrire-Ok 'Dépendances déjà à jour.'
    }

    # 5. Données fictives
    Ecrire-Etape 'Données de démonstration'
    Executer-Npm @('run', '--silent', 'verifier-donnees') 'Les données fictives sont invalides'
    Ecrire-Ok 'Données fictives valides.'

    if ($TesterGemini -and $cle) {
      Ecrire-Etape 'Test de Gemini'
      & $script:Npm run --silent tester-gemini
      if ($LASTEXITCODE -ne 0) { Ecrire-Attention 'Gemini ne répond pas correctement : voir le message ci-dessus. L''application démarre quand même.' }
    }

    # 6. Port
    Ecrire-Etape "Port $port"
    $url = "http://localhost:$port"
    if (Port-Occupe $port) {
      $dejaLance = $false
      try { $dejaLance = (Invoke-RestMethod -Uri "$url/api/sante" -TimeoutSec 3).ok -eq $true } catch { }
      if ($dejaLance) {
        Ecrire-Ok "L'application tourne déjà sur $url : ouverture du navigateur."
        Ouvrir-Navigateur $url
        return
      }
      Arreter "Le port $port est utilisé par un autre programme. Changez PORT dans Projet\.env (par exemple PORT=3200), puis relancez."
    }
    Ecrire-Ok 'Port libre.'

    # 7. Tableau de bord
    Ecrire-Etape 'Construction du tableau de bord'
    Executer-Npm @('run', '--silent', 'construire') 'La construction du tableau de bord a échoué'
    Ecrire-Ok 'Tableau de bord construit.'

    # 8. Serveur
    Ecrire-Etape 'Démarrage du serveur'
    Ecrire-Info "Adresse : $url"
    Ecrire-Info 'Le navigateur s''ouvre dès que le serveur est prêt. Cette fenêtre affiche le journal du serveur.'
    Ecrire-Info 'Pour arrêter : Ctrl+C.'
    Write-Host ''
    if ($SansNavigateur) { $env:OUVRIR_NAVIGATEUR = 'non' } else { Remove-Item Env:OUVRIR_NAVIGATEUR -ErrorAction SilentlyContinue }
    & $script:Npm run --silent serveur
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne $null) {
      Ecrire-Attention "Le serveur s'est arrêté (code $LASTEXITCODE)."
    } else {
      Ecrire-Info 'Serveur arrêté.'
    }
  } finally {
    Pop-Location
  }
} catch {
  $codeSortie = 1
  Write-Host ''
  Write-Host "    ÉCHEC : $($_.Exception.Message)" -ForegroundColor Red
} finally {
  Attendre-Fermeture
}
exit $codeSortie
