param(
  [string]$DatasetPath = "E:\test_drone_data",
  [string]$Image = "wave-trainer:latest",
  [string]$Model = "yolo11n.yaml",
  [int]$Epochs = 1,
  [int]$ImgSz = 320,
  [string]$Batch = "4",
  [int]$Workers = 2,
  [string]$Device = "0",
  [double]$Fraction = 0.2,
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
  docker build -f docker/trainer.Dockerfile -t $Image .

  docker run --rm --gpus all `
    --mount "type=bind,source=$($dataset.Path),target=/workspace/dataset,readonly" `
    --mount "type=bind,source=$runDir,target=/workspace/artifacts" `
    $Image `
    --task detect `
    --data /workspace/dataset `
    --output /workspace/artifacts `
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
