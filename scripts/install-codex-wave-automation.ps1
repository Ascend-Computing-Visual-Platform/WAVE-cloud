[CmdletBinding()]
param(
    [string]$RepoRoot = "D:\GitHub\WAVE-cloud",
    [string]$AutomationId = "wave-4day-progress-report",
    [string]$AutomationName = "WAVE 4-Day Progress Report",
    [string]$CodexDb = "C:\Users\ASUS\.codex\sqlite\codex-dev.db"
)

$ErrorActionPreference = "Stop"

function Quote-SqlText {
    param([string]$Value)
    return "'" + $Value.Replace("'", "''") + "'"
}

if (-not (Test-Path -LiteralPath $RepoRoot)) {
    throw "Repo root not found: $RepoRoot"
}
if (-not (Test-Path -LiteralPath $CodexDb)) {
    throw "Codex automation DB not found: $CodexDb"
}

$sqlite = (Get-Command sqlite3 -ErrorAction Stop).Source
$startAt = [datetimeoffset]::new(2026, 7, 9, 20, 0, 0, [TimeSpan]::FromHours(8))
$nextRunAt = $startAt.ToUnixTimeMilliseconds()
$nowMs = [datetimeoffset]::Now.ToUnixTimeMilliseconds()
$backupPath = "{0}.bak-wave-{1}" -f $CodexDb, ([datetime]::Now.ToString("yyyyMMdd-HHmmss"))
Copy-Item -LiteralPath $CodexDb -Destination $backupPath -Force
Write-Host "Backup written: $backupPath"
$cwdJson = ConvertTo-Json @($RepoRoot) -Compress
$rrule = "FREQ=DAILY;INTERVAL=4;BYHOUR=20;BYMINUTE=0;BYSECOND=0"
$prompt = @"
你是 WAVE 项目的四天进度监控 Codex automation。每次运行时：

1. 进入 `D:\GitHub\WAVE-cloud`。
2. 优先刷新远端 Git refs；如果网络、权限或 `.git/FETCH_HEAD` 写入失败，就明确记录限制并使用本地已有 refs。
3. 读取 `docs/members.md`、`docs/wave-4day-sprint-plan.json`、`docs/project-progress.md`、`docs/train-studio.md`。
4. 统计上一个 4 天窗口内所有本地分支和远端分支的提交，把 GitHub author 归并到真实姓名：
   - Vedaru / Loner459 = Vedaru
   - mratgnothing / Mr.A.T.G / mratgnothing = mratgnothing
   - SakiMidare / sakimidare = sakimidare
   - hyyqrzcjs / hyyqrzcjs09 = hyyqrzcjs09
   - PeacefulCloud / Admin / PeacefulCloud = PeacefulCloud
   - ZBH031 = ZBH031
   - jgwy = jgwy
   - ichuan256 = ichuan256
5. 评估 8 人是否完成本轮任务、质量如何、是否有测试/文档/部署证据。
6. 规划下 4 天任务，重点围绕低代码视觉平台完整链路：数据标注、模型训练、自动调参、性能测试、模型部署、项目管理、AI/服务/系统管理，以及华为云 OBS/ModelArts/SWR/FunctionGraph/Ascend 310/Agent 执行闭环。
7. 运行或复用 `scripts/wave-progress-report.ps1` 生成 `reports/wave-4day/latest.md`；如果脚本失败，修复脚本或直接生成同等内容报告。
8. 在 automation 结果中给mratgnothing一个简短中文摘要：总体结论、8 人完成情况、质量风险、下 4 天安排、需要 PM 介入事项。

注意：不要把没有 Git/文档/测试/部署证据的工作写成已完成；可以标注为“需会议口头确认”。不要直接推送代码。
"@

$sql = @"
INSERT INTO automations (
  id,
  name,
  prompt,
  status,
  next_run_at,
  last_run_at,
  cwds,
  rrule,
  model,
  reasoning_effort,
  created_at,
  updated_at
) VALUES (
  $(Quote-SqlText $AutomationId),
  $(Quote-SqlText $AutomationName),
  $(Quote-SqlText $prompt),
  'ACTIVE',
  $nextRunAt,
  NULL,
  $(Quote-SqlText $cwdJson),
  $(Quote-SqlText $rrule),
  NULL,
  NULL,
  $nowMs,
  $nowMs
)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  prompt = excluded.prompt,
  status = 'ACTIVE',
  next_run_at = excluded.next_run_at,
  cwds = excluded.cwds,
  rrule = excluded.rrule,
  model = excluded.model,
  reasoning_effort = excluded.reasoning_effort,
  updated_at = excluded.updated_at;
"@

$tempSql = Join-Path $env:TEMP ("install-codex-wave-automation-{0}.sql" -f ([guid]::NewGuid().ToString("N")))
try {
    Set-Content -LiteralPath $tempSql -Value $sql -Encoding UTF8
    & $sqlite $CodexDb ".read $tempSql"
    if ($LASTEXITCODE -ne 0) {
        throw "sqlite insert failed"
    }
}
finally {
    if (Test-Path -LiteralPath $tempSql) {
        Remove-Item -LiteralPath $tempSql -Force
    }
}

Write-Host "Codex automation upserted: $AutomationName"
& $sqlite -header -column $CodexDb "select id, name, status, datetime(next_run_at / 1000, 'unixepoch', 'localtime') as next_run_local, cwds, rrule from automations where id = '$AutomationId';"
