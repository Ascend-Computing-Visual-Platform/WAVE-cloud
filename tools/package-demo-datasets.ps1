[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$OutputRoot,

  [string]$RarExe = 'C:\Program Files\WinRAR\Rar.exe',

  [ValidateRange(1000, 10000)]
  [int]$DroneVolumeSizeMB = 3900,

  [switch]$Resume
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$configPath = Join-Path $repoRoot 'demo_cases\cases.json'
$generatedRoot = Join-Path $repoRoot 'artifacts\demo-readiness\generated'

if (-not (Test-Path -LiteralPath $RarExe -PathType Leaf)) {
  throw "RAR command not found: $RarExe"
}

$config = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
$caseById = @{}
foreach ($case in $config.cases) {
  $caseById[$case.id] = $case
}

$packages = @(
  [pscustomobject]@{
    Id = 'rf-spectrum-coexistence'
    Name = '01_RF-Spectrum'
    Items = @('images', 'labels', 'splits', 'classes.txt', 'dataset.yaml', 'DATASET_QA.txt', 'README.txt')
    Split = $false
  },
  [pscustomobject]@{
    Id = 'kvasir-polyp-segmentation'
    Name = '02_Kvasir-SEG'
    Items = @('images', 'masks', 'kavsir_bboxes.json')
    Split = $false
  },
  [pscustomobject]@{
    Id = 'mot17-traffic-tracking'
    Name = '03_MOT17'
    Items = @('annotations', 'images', 'labels_with_ids')
    Split = $false
  },
  [pscustomobject]@{
    Id = 'pipeline-corrosion-segmentation'
    Name = '04_Corrosion-Pipelines'
    Items = @('annotations', 'images', 'README.md')
    Split = $false
  },
  [pscustomobject]@{
    Id = 'wm811k-wafer-classification'
    Name = '05_WM811K-902'
    Items = @('Center', 'Donut', 'Edge Local', 'Edge Ring', 'Local', 'near full', 'none', 'random', 'Scratch')
    Split = $false
  },
  [pscustomobject]@{
    Id = 'anti-drone-edge-detection'
    Name = '06_Anti-Drone'
    Items = @('train', 'valid', 'test', 'data.yaml')
    Split = $true
  }
)

$outputFull = [System.IO.Path]::GetFullPath($OutputRoot)
foreach ($package in $packages) {
  $sourceFull = [System.IO.Path]::GetFullPath([string]$caseById[$package.Id].default_root)
  if ($outputFull.StartsWith($sourceFull + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Output directory cannot be inside source dataset: $sourceFull"
  }
}

[System.IO.Directory]::CreateDirectory($outputFull) | Out-Null
$materialsRoot = Join-Path $outputFull '00_实施材料'
[System.IO.Directory]::CreateDirectory($materialsRoot) | Out-Null

$existingArchives = @(Get-ChildItem -LiteralPath $outputFull -File -ErrorAction SilentlyContinue | Where-Object {
  $_.Name -match '^0[1-6]_.+\.rar$'
})
if (@($existingArchives).Count -gt 0 -and -not $Resume) {
  throw "Output already contains package archives. Use a new empty directory: $outputFull"
}

Copy-Item -LiteralPath $configPath -Destination (Join-Path $materialsRoot 'cases.json')
Copy-Item -LiteralPath (Join-Path $repoRoot 'demo_cases\README.md') -Destination (Join-Path $materialsRoot 'README.md')
Copy-Item -LiteralPath (Join-Path $repoRoot 'demo_cases\readiness-report.md') -Destination (Join-Path $materialsRoot 'readiness-report.md')
Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\cross-disciplinary-6-demo-plan.md') -Destination (Join-Path $materialsRoot 'cross-disciplinary-6-demo-plan.md')

$allArchiveFiles = [System.Collections.Generic.List[System.IO.FileInfo]]::new()
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

foreach ($package in $packages) {
  $case = $caseById[$package.Id]
  $source = [System.IO.Path]::GetFullPath([string]$case.default_root)
  if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "Source dataset missing: $source"
  }
  foreach ($item in $package.Items) {
    if (-not (Test-Path -LiteralPath (Join-Path $source $item))) {
      throw "Required package item missing: $source\$item"
    }
  }

  $archive = Join-Path $outputFull ($package.Name + '.rar')
  $args = @('a', '-m0', '-r', '-s-', '-htb', '-idq', '-o-', '-x*.cache', '-x.idea')
  if ($package.Split) {
    $args += "-v$($DroneVolumeSizeMB)m"
  }
  $args += $archive
  $args += $package.Items

  [System.IO.FileInfo[]]$existingCaseFiles = if ($package.Split) {
    @(Get-ChildItem -LiteralPath $outputFull -File | Where-Object { $_.Name -like "$($package.Name).part*.rar" } | Sort-Object Name)
  }
  elseif (Test-Path -LiteralPath $archive -PathType Leaf) {
    @(Get-Item -LiteralPath $archive)
  }
  else {
    @()
  }

  if ($Resume -and @($existingCaseFiles).Count -gt 0) {
    Write-Host "[RESUME] Verify existing $($case.title)"
  }
  else {
    Write-Host "[PACKAGE] $($case.title)"
    Push-Location -LiteralPath $source
    try {
      & $RarExe @args
      if ($LASTEXITCODE -ne 0) {
        throw "RAR creation failed with exit code ${LASTEXITCODE}: $archive"
      }
    }
    finally {
      Pop-Location
    }
  }

  [System.IO.FileInfo[]]$archiveFiles = if ($package.Split) {
    @(Get-ChildItem -LiteralPath $outputFull -File | Where-Object { $_.Name -like "$($package.Name).part*.rar" } | Sort-Object Name)
  }
  else {
    @(Get-Item -LiteralPath $archive)
  }
  if (@($archiveFiles).Count -eq 0) {
    throw "No archive files produced for $($package.Id)"
  }
  foreach ($file in $archiveFiles) {
    $allArchiveFiles.Add($file)
  }

  & $RarExe t -idq $archiveFiles[0].FullName
  if ($LASTEXITCODE -ne 0) {
    throw "RAR integrity test failed: $($archiveFiles[0].FullName)"
  }

  $caseMaterialSource = Join-Path $generatedRoot $package.Id
  $caseMaterialTarget = Join-Path $materialsRoot $package.Id
  if (Test-Path -LiteralPath $caseMaterialSource) {
    Copy-Item -LiteralPath $caseMaterialSource -Destination $caseMaterialTarget -Recurse
  }

  $notice = @(
    "# $($case.title)",
    '',
    "- 案例 ID：$($case.id)",
    "- 数据来源：$($case.source.name)",
    "- 来源链接：$($case.source.url)",
    "- 许可：$($case.source.license)",
    "- 许可状态：$($case.source.license_status)",
    "- 使用范围：$($case.source.usage_scope)",
    "- 分卷数量：$(@($archiveFiles).Count)",
    '',
    '请从单个 .rar 或 .part1.rar 开始解压。分卷必须全部放在同一目录。',
    '训练时使用 00_实施材料中的 manifest.csv 和 task-spec.json，不要自行重新随机划分。',
    '',
    '## 分发限制',
    ''
  )
  if ($case.source.license_status -in @('unresolved', 'terms-review-required')) {
    $notice += '当前许可或条款尚未完全确认，仅限项目组内部学术研究使用；禁止公开上传、商用或再次分发。'
  }
  elseif ($case.source.license_status -eq 'verified-restricted') {
    $notice += '仅限科研教育用途；不得商业使用或公开商用部署。'
  }
  else {
    $notice += '使用和再分发时必须保留来源、作者与许可信息。'
  }
  $notice += @('', '## 尚待确认', '')
  foreach ($gate in $case.external_gates) {
    $notice += "- $gate"
  }
  [System.IO.File]::WriteAllLines((Join-Path $outputFull ($package.Name + '_说明.md')), $notice, $utf8NoBom)
}

$hashLines = foreach ($file in $allArchiveFiles | Sort-Object Name) {
  $hash = Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256
  "$($hash.Hash.ToLowerInvariant())  $($file.Name)"
}
[System.IO.File]::WriteAllLines((Join-Path $outputFull 'SHA256SUMS.txt'), $hashLines, $utf8NoBom)

$totalBytes = ($allArchiveFiles | Measure-Object -Property Length -Sum).Sum
$globalNotice = @(
  '# WAVE 六案例数据集分发包',
  '',
  "生成日期：$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')",
  "归档总大小：$([math]::Round($totalBytes / 1GB, 2)) GB",
  "归档文件/分卷数：$($allArchiveFiles.Count)",
  '',
  '1. 先阅读每案的 `_说明.md` 和许可限制。',
  '2. 用 SHA256SUMS.txt 校验下载后的所有 RAR 文件。',
  '3. 反无人机数据从 `06_Anti-Drone.part1.rar` 解压，所有分卷必须位于同一目录。',
  '4. 固定划分、训练 TaskSpec 和部署契约位于 `00_实施材料`。',
  '5. 许可未确认的数据只允许项目组内部学术研究，不得公开上传或再次分发。'
)
[System.IO.File]::WriteAllLines((Join-Path $outputFull '_README_先读.md'), $globalNotice, $utf8NoBom)

Write-Host "[DONE] $outputFull"
Write-Host "[DONE] archives=$($allArchiveFiles.Count), totalGB=$([math]::Round($totalBytes / 1GB, 2))"
