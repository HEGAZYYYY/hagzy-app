# Hagzy Production Build Script
# Usage: .\build_prod.ps1 -ApiUrl "https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api"
param(
    [Parameter(Mandatory=$false)]
    [string]$ApiUrl = "https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api",
    [Parameter(Mandatory=$false)]
    [string]$SupabaseUrl = $env:SUPABASE_URL,
    [Parameter(Mandatory=$false)]
    [string]$SupabaseAnonKey = $env:SUPABASE_ANON_KEY
)

$ErrorActionPreference = "Stop"

$commonDefines = @("--dart-define=HAGZY_API_URL=$ApiUrl")
if ($SupabaseUrl) { $commonDefines += "--dart-define=SUPABASE_URL=$SupabaseUrl" }
if ($SupabaseAnonKey) { $commonDefines += "--dart-define=SUPABASE_ANON_KEY=$SupabaseAnonKey" }

Write-Host "Building Hagzy customer web app pointing to $ApiUrl..."
flutter build web --release @commonDefines

Write-Host ""
Write-Host "Customer build complete: build\web\"
Write-Host ""
Write-Host "Building Hagzy admin web app..."
flutter build web --release @commonDefines `
    --dart-define=HAGZY_ADMIN_APP=true `
    --output=build/web-admin

Write-Host ""
Write-Host "Admin build complete: build\web-admin\"
Write-Host ""
Write-Host "Deploy build\web\ to your hosting provider (Firebase, Netlify, Vercel, etc.)"
