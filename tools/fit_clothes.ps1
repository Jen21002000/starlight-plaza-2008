param(
    [Parameter(Mandatory=$true)][string]$Body,
    [Parameter(Mandatory=$true)][string]$ClothesDir,
    [string]$OutDir = "public\clothes",
    [string]$Region = "auto",
    [double]$Offset = 0.008,
    [string]$WrapMode = "OUTSIDE"
)

# Automatically locate Blender on Windows
$blender = Get-Command blender -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $blender) {
    $candidates = Get-ChildItem "C:\Program Files\Blender Foundation\Blender*\blender.exe" -ErrorAction SilentlyContinue | Sort-Object Name -Descending
    if ($candidates) { $blender = $candidates[0].FullName }
}

if (-not $blender) {
    Write-Error "Blender was not found! Install Blender (free) from https://www.blender.org/download/ and re-run."
    exit 1
}

$scriptPath = Join-Path $PSScriptRoot "auto_fit_clothes.py"
Write-Host "Using Blender: $blender" -ForegroundColor Cyan
Write-Host "Body:          $Body" -ForegroundColor Cyan
Write-Host "ClothesDir:    $ClothesDir" -ForegroundColor Cyan
Write-Host "OutDir:        $OutDir" -ForegroundColor Cyan

& $blender --background --python $scriptPath -- `
    --body $Body `
    --garments-dir $ClothesDir `
    --out-dir $OutDir `
    --region $Region `
    --offset $Offset `
    --wrap-mode $WrapMode
