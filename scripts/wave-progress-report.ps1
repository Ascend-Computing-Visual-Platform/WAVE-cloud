[CmdletBinding()]
param(
    [string]$RepoRoot = "",
    [datetime]$RunAt = (Get-Date),
    [int]$WindowDays = 4,
    [switch]$NoStateUpdate,
    [switch]$OpenReport
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($RepoRoot)) {
    $scriptPath = $MyInvocation.MyCommand.Path
    $scriptRoot = if ($scriptPath) { Split-Path -Parent $scriptPath } else { (Get-Location).Path }
    $RepoRoot = (Resolve-Path (Join-Path $scriptRoot "..")).Path
}

function Invoke-Git {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments,
        [switch]$AllowFailure
    )

    $output = @()
    $exitCode = 0
    try {
        $output = & git -C $RepoRoot @Arguments 2>&1
        $exitCode = $LASTEXITCODE
    }
    catch {
        $output = @($_.Exception.Message)
        $exitCode = if ($LASTEXITCODE) { $LASTEXITCODE } else { 1 }
    }
    if ($exitCode -ne 0 -and -not $AllowFailure) {
        throw "git $($Arguments -join ' ') failed: $($output -join [Environment]::NewLine)"
    }
    return [pscustomobject]@{
        ExitCode = $exitCode
        Output = @($output)
    }
}

function Convert-ToIsoLocal {
    param([datetime]$Value)
    return $Value.ToString("yyyy-MM-ddTHH:mm:sszzz")
}

function Get-ChangedArea {
    param([string]$Path)
    if ($Path -like "frontend/*") { return "前端" }
    if ($Path -like "backend/tests/*" -or $Path -like "frontend/tests/*" -or $Path -like "*.test.*" -or $Path -like "*.spec.*") { return "测试" }
    if ($Path -like "backend/*") { return "后端" }
    if ($Path -like "docs/*" -or $Path -eq "README.md") { return "文档" }
    if ($Path -like "scripts/*" -or $Path -like "docker/*" -or $Path -like ".github/*" -or $Path -like "*.yml" -or $Path -like "*.yaml") { return "工程化" }
    return "其他"
}

function Format-ListText {
    param([object[]]$Items)
    $values = @($Items | Where-Object { $_ } | ForEach-Object { [string]$_ })
    if ($values.Count -eq 0) { return "无" }
    return ($values -join "；")
}

function Resolve-MemberName {
    param(
        [object]$Plan,
        [string]$Author,
        [string]$Email
    )

    foreach ($member in $Plan.members) {
        $aliases = @()
        $aliases += @($member.authors)
        $aliases += @($member.github)
        $emails = @($member.emails)
        if (($aliases -contains $Author) -or ($emails -contains $Email)) {
            return $member.name
        }
    }
    return $Author
}

Set-Location -LiteralPath $RepoRoot
$planPath = Join-Path $RepoRoot "docs\wave-4day-sprint-plan.json"
if (-not (Test-Path -LiteralPath $planPath)) {
    throw "Missing plan file: $planPath"
}

$plan = Get-Content -LiteralPath $planPath -Raw -Encoding UTF8 | ConvertFrom-Json
$reportRoot = Join-Path $RepoRoot "reports\wave-4day"
New-Item -ItemType Directory -Force -Path $reportRoot | Out-Null

$statePath = Join-Path $reportRoot "state.json"
$windowEnd = $RunAt
$windowStart = $windowEnd.AddDays(-1 * $WindowDays)
if ((Test-Path -LiteralPath $statePath) -and -not $NoStateUpdate) {
    try {
        $state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($state.lastRunAt) {
            $windowStart = [datetime]$state.lastRunAt
        }
    }
    catch {
        $windowStart = $windowEnd.AddDays(-1 * $WindowDays)
    }
}

$env:GIT_SSH_COMMAND = "ssh -p 443 -o Hostname=ssh.github.com -o HostKeyAlias=github.com -o ConnectTimeout=20"
$fetch = Invoke-Git -Arguments @("fetch", "--all", "--prune") -AllowFailure

$sinceArg = Convert-ToIsoLocal $windowStart
$untilArg = Convert-ToIsoLocal $windowEnd
$logFormat = "__COMMIT__%x09%H%x09%h%x09%aI%x09%an%x09%ae%x09%s"
$gitLog = Invoke-Git -Arguments @(
    "log",
    "--branches",
    "--remotes",
    "--since=$sinceArg",
    "--until=$untilArg",
    "--date=iso-strict",
    "--pretty=format:$logFormat",
    "--name-only"
)

$commits = @()
$current = $null
foreach ($line in $gitLog.Output) {
    $text = [string]$line
    if ($text.StartsWith("__COMMIT__")) {
        if ($null -ne $current) {
            $commits += $current
        }
        $parts = $text.Split("`t", 7)
        $current = [pscustomobject]@{
            Hash = $parts[1]
            ShortHash = $parts[2]
            Date = $parts[3]
            Author = $parts[4]
            Email = $parts[5]
            Subject = $parts[6]
            Files = New-Object System.Collections.Generic.List[string]
        }
        continue
    }
    if ($null -ne $current -and -not [string]::IsNullOrWhiteSpace($text)) {
        $current.Files.Add($text) | Out-Null
    }
}
if ($null -ne $current) {
    $commits += $current
}

$memberRows = @()
$currentCycle = $null
$nextCycle = $null
foreach ($cycle in $plan.cycles) {
    $start = [datetime]$cycle.start
    $end = ([datetime]$cycle.end).AddDays(1).AddTicks(-1)
    if ($windowEnd -ge $start -and $windowEnd -le $end) {
        $currentCycle = $cycle
    }
    if ($start -gt $windowEnd -and ($null -eq $nextCycle -or $start -lt [datetime]$nextCycle.start)) {
        $nextCycle = $cycle
    }
}
if ($null -eq $currentCycle -and $plan.cycles.Count -gt 0) {
    $currentCycle = $plan.cycles | Sort-Object { [datetime]$_.start } | Where-Object { [datetime]$_.start -le $windowEnd } | Select-Object -Last 1
}

foreach ($member in $plan.members) {
    $aliases = @()
    $aliases += @($member.authors)
    $aliases += @($member.github)
    $emails = @($member.emails)

    $memberCommits = @($commits | Where-Object {
        $author = $_.Author
        $email = $_.Email
        ($aliases -contains $author) -or ($emails -contains $email)
    })
    $areas = @($memberCommits | ForEach-Object { $_.Files } | Where-Object { $_ } | ForEach-Object { Get-ChangedArea $_ } | Sort-Object -Unique)
    $subjects = @($memberCommits | Select-Object -First 4 | ForEach-Object { "$($_.ShortHash) $($_.Subject)" })

    $cycleTask = $null
    if ($null -ne $currentCycle) {
        $cycleTask = @($currentCycle.members | Where-Object { $_.name -eq $member.name } | Select-Object -First 1)
    }

    $keywordHits = 0
    if ($cycleTask -and $cycleTask.keywords) {
        foreach ($commit in $memberCommits) {
            $haystack = (($commit.Subject + " " + ($commit.Files -join " "))).ToLowerInvariant()
            foreach ($keyword in $cycleTask.keywords) {
                if ($haystack.Contains(([string]$keyword).ToLowerInvariant())) {
                    $keywordHits += 1
                    break
                }
            }
        }
    }

    $testTouched = @($memberCommits | ForEach-Object { $_.Files } | Where-Object { $_ -like "backend/tests/*" -or $_ -like "frontend/tests/*" -or $_ -like "*.test.*" -or $_ -like "*.spec.*" }).Count -gt 0
    $docsTouched = @($memberCommits | ForEach-Object { $_.Files } | Where-Object { $_ -like "docs/*" -or $_ -eq "README.md" }).Count -gt 0

    if ($memberCommits.Count -eq 0) {
        $status = "Git 未见提交，需会议口头确认"
        $quality = "无法仅凭仓库判断"
    }
    elseif ($keywordHits -gt 0) {
        $status = "有与本轮任务相关的提交"
        $quality = if ($testTouched -or $docsTouched) { "较好：有测试/文档或配套修复痕迹" } else { "一般：有实现痕迹，需补测试或说明" }
    }
    else {
        $status = "有提交，但和本轮关键词不完全匹配"
        $quality = "需人工确认是否偏离任务"
    }

    $nextTask = $null
    if ($null -ne $nextCycle) {
        $nextTask = @($nextCycle.members | Where-Object { $_.name -eq $member.name } | Select-Object -First 1)
    }
    $nextText = if ($nextTask) {
        Format-ListText $nextTask.required
    }
    else {
        $backlogProperty = $plan.rollingBacklog.PSObject.Properties[$member.name]
        if ($backlogProperty) { @($backlogProperty.Value) -join "；" } else { "继续按角色职责推进并补充可验证证据" }
    }

    $memberRows += [pscustomobject]@{
        Name = $member.name
        Role = $member.role
        CommitCount = $memberCommits.Count
        Areas = if ($areas.Count -gt 0) { $areas -join "、" } else { "无" }
        Subjects = Format-ListText $subjects
        Status = $status
        Quality = $quality
        CurrentTasks = if ($cycleTask) { Format-ListText $cycleTask.required } else { "无本周期计划" }
        NextTasks = $nextText
    }
}

$headLines = (Invoke-Git -Arguments @("branch", "--all", "--verbose", "--no-abbrev")).Output | Select-String -Pattern "origin/dev|origin/main|origin/feature/cpy|\*"
$summary = if ($commits.Count -eq 0) {
    "本窗口内未发现分支或远端分支上的 Git 提交；需要重点确认是否存在未推送代码、外部实验或口头推进。"
}
else {
    "本窗口内共发现 $($commits.Count) 个唯一提交。自动统计只覆盖当前仓库 Git 证据，外部实验、云控制台操作和未推送代码需要负责人补充。"
}

$fileName = "wave-progress-{0}.md" -f $windowEnd.ToString("yyyyMMdd-HHmmss")
$reportPath = Join-Path $reportRoot $fileName
$latestPath = Join-Path $reportRoot "latest.md"

$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("# WAVE 四天进度自动汇报") | Out-Null
$lines.Add("") | Out-Null
$lines.Add("- 统计窗口：$($windowStart.ToString('yyyy-MM-dd HH:mm:ss')) 至 $($windowEnd.ToString('yyyy-MM-dd HH:mm:ss'))") | Out-Null
$lines.Add("- 目标截止：$($plan.deadline)") | Out-Null
$lines.Add("- 当前计划周期：$(if ($currentCycle) { $currentCycle.id + '：' + $currentCycle.theme } else { '未匹配到计划周期' })") | Out-Null
$lines.Add("- 下轮计划周期：$(if ($nextCycle) { $nextCycle.id + '：' + $nextCycle.theme } else { '使用滚动 backlog' })") | Out-Null
$lines.Add("- Git fetch：$(if ($fetch.ExitCode -eq 0) { '成功' } else { '失败，已使用本地 refs；' + (($fetch.Output | Select-Object -First 3) -join ' / ') })") | Out-Null
$lines.Add("") | Out-Null
$lines.Add("## 总体结论") | Out-Null
$lines.Add("") | Out-Null
$lines.Add($summary) | Out-Null
$lines.Add("") | Out-Null
$lines.Add("当前总体风险仍集中在执行层：本地 Agent 自动执行、真实云 Provider、checkpoint 回写、Ascend 310 部署闭环和 CI/CD 验收需要用可复现实证补齐。") | Out-Null
$lines.Add("") | Out-Null
$lines.Add("## 分支快照") | Out-Null
$lines.Add("") | Out-Null
foreach ($line in $headLines) {
    $lines.Add("- ``$([string]$line)``") | Out-Null
}
$lines.Add("") | Out-Null
$lines.Add("## 8 人进度与质量") | Out-Null
$lines.Add("") | Out-Null
$lines.Add("| 成员 | 角色 | 提交数 | 涉及范围 | 完成判断 | 质量判断 | 本轮任务 | 下 4 天建议 |") | Out-Null
$lines.Add("|---|---|---:|---|---|---|---|---|") | Out-Null
foreach ($row in $memberRows) {
    $lines.Add("| $($row.Name) | $($row.Role) | $($row.CommitCount) | $($row.Areas) | $($row.Status) | $($row.Quality) | $($row.CurrentTasks) | $($row.NextTasks) |") | Out-Null
}
$lines.Add("") | Out-Null
$lines.Add("## 主要提交") | Out-Null
$lines.Add("") | Out-Null
if ($commits.Count -eq 0) {
    $lines.Add("- 无") | Out-Null
}
else {
    foreach ($commit in ($commits | Sort-Object Date -Descending)) {
        $owner = Resolve-MemberName -Plan $plan -Author $commit.Author -Email $commit.Email
        $areaList = @($commit.Files | ForEach-Object { Get-ChangedArea $_ } | Sort-Object -Unique)
        $lines.Add("- $($commit.ShortHash) $($commit.Date) $owner：$($commit.Subject)（$($areaList -join '、')）") | Out-Null
    }
}
$lines.Add("") | Out-Null
$lines.Add("## 会议提醒") | Out-Null
$lines.Add("") | Out-Null
$lines.Add("- Git 未见提交不等于没有工作，但必须在会议前补实验记录、截图、日志、云控制台证据或 PR 链接。") | Out-Null
$lines.Add("- 高风险任务需要说明阻塞原因、下一步责任人和最晚闭环时间。") | Out-Null
$lines.Add("- 下次脚本运行会继续读取本文件的计划 JSON 和上次运行时间。") | Out-Null

$reportText = $lines -join [Environment]::NewLine
Set-Content -LiteralPath $reportPath -Value $reportText -Encoding UTF8
Set-Content -LiteralPath $latestPath -Value $reportText -Encoding UTF8

if (-not $NoStateUpdate) {
    $stateObject = [pscustomobject]@{
        lastRunAt = Convert-ToIsoLocal $windowEnd
        lastWindowStart = Convert-ToIsoLocal $windowStart
        lastReport = $reportPath
    }
    $stateObject | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $statePath -Encoding UTF8
}

Write-Host "Report written: $reportPath"
Write-Host "Latest report: $latestPath"

if ($OpenReport) {
    Start-Process notepad.exe $reportPath
}
