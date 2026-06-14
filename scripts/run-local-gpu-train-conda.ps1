param(
  [string]$CondaEnv = "yolo26",
  [string]$DatasetPath = "E:\test_drone_data",
  [string]$Model = "yolo11n.yaml",
  [int]$Epochs = 1,
  [int]$ImgSz = 320,
  [string]$Batch = "4",
  [int]$Workers = 0,
  [string]$Device = "0",
  [double]$Fraction = 0.05,
  [string]$RunName = ""
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $RunName) {
  $RunName = "local-gpu-smoke-" + (Get-Date -Format "yyyyMMdd-HHmmss")
}

$dataset = Resolve-Path -LiteralPath $DatasetPath
$runRoot = Join-Path $repoRoot "artifacts\train-runs"
$runDir = Join-Path $runRoot $RunName
New-Item -ItemType Directory -Force -Path $runDir | Out-Null

Push-Location $repoRoot
try {
  conda run -n $CondaEnv python tools/wave_train.py `
    --task detect `
    --data $dataset.Path `
    --output $runDir `
    --model $Model `
    --epochs $Epochs `
    --imgsz $ImgSz `
    --batch $Batch `
    --workers $Workers `
    --device $Device `
    --fraction $Fraction `
    --name $RunName

  Write-Host "WAVE_TRAIN_RUN_DIR=$runDir"
}
finally {
  Pop-Location
}
