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
  [string]$RunName = "",
  [string]$DatasetFormat = "yolo",
  [string]$Optimizer = "adamw",
  [double]$Lr = 0.001,
  [string]$Export = "",
  [switch]$Distill,
  [string]$Teacher = "",
  [string]$Prune = "",
  [double]$PruneRatio = 0.2,
  [string]$Quantize = "",
  [string]$QuantBackend = "torch"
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

$runnerArgs = @(
  "tools/wave_train.py",
  "--task", "detect",
  "--data", $dataset.Path,
  "--output", $runDir,
  "--model", $Model,
  "--epochs", "$Epochs",
  "--imgsz", "$ImgSz",
  "--batch", $Batch,
  "--workers", "$Workers",
  "--device", $Device,
  "--fraction", "$Fraction",
  "--name", $RunName,
  "--dataset-format", $DatasetFormat,
  "--optimizer", $Optimizer,
  "--lr", "$Lr"
)
if ($Export) { $runnerArgs += @("--export", $Export) }
if ($Distill) { $runnerArgs += "--distill" }
if ($Teacher) { $runnerArgs += @("--teacher", $Teacher) }
if ($Prune) { $runnerArgs += @("--prune", $Prune, "--prune-ratio", "$PruneRatio") }
if ($Quantize) { $runnerArgs += @("--quantize", $Quantize, "--quant-backend", $QuantBackend) }

Push-Location $repoRoot
try {
  conda run -n $CondaEnv python @runnerArgs

  Write-Host "WAVE_TRAIN_RUN_DIR=$runDir"
}
finally {
  Pop-Location
}
