# سنجش پایداری واقعی منابع (بدون VPN): هر هدف ۴ بار «کامل» دانلود می‌شود (نه فقط ۲ کیلوبایت).
# ستون‌ها: موفق/۴ · میانهٔ زمان · حجم · CORS (برای اینکه مرورگرِ اپ بتواند بخواند باید * یا آدرس سایت شما باشد) · اعتبار محتوا
# اجرا:  powershell -ExecutionPolicy Bypass -File tests\probe-net.ps1
# پروکسی لازم بود:  $env:PX="http://10.218.93.169:8080"  قبل از اجرا
param([int]$N = 4, [string]$Origin = "https://pourimoto.github.io")
$tmp = Join-Path $env:TEMP "qn-probe.bin"
$proxy = @(); if ($env:PX) { $proxy = @("--proxy", $env:PX) }
$T = @(
 @{k="API  alquran  surah 112 (alafasy)";   u="https://api.alquran.cloud/v1/surah/112/ar.alafasy"; json=$true},
 @{k="API  alquran  edition list";          u="https://api.alquran.cloud/v1/edition?format=audio&language=ar&type=versebyverse"; json=$true},
 @{k="API  quranhub surah 112 (basit)";     u="https://api.quranhub.com/v1/surah/112/ar.abdulbasitmurattal.hafs"; json=$true},
 @{k="API  quranhub edition list";          u="https://api.quranhub.com/v1/edition/"; json=$true},
 @{k="AUDIO everyayah 112:1 alafasy";       u="https://everyayah.com/data/Alafasy_128kbps/112001.mp3"},
 @{k="AUDIO everyayah 112:1 basit";         u="https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/112001.mp3"},
 @{k="AUDIO islamic.network 112:1 alafasy"; u="https://cdn.islamic.network/quran/audio/128/ar.alafasy/6222.mp3"},
 @{k="AUDIO verses.quran.com 112:1";        u="https://verses.quran.com/Alafasy/mp3/112001.mp3"},
 @{k="AUDIO quran.foundation 112:1";        u="https://verses.quran.foundation/Alafasy/mp3/112001.mp3"},
 @{k="SURAH quranicaudio (کل سوره ۱۱۲)";    u="https://download.quranicaudio.com/qdc/abu_bakr_shatri/murattal/112.mp3"}
)
$rows = @()
foreach ($t in $T) {
  $times = @(); $ok = 0; $size = 0; $cors = "-"; $valid = "-"
  for ($i = 0; $i -lt $N; $i++) {
    $h = & curl.exe -s -L @proxy --connect-timeout 10 --max-time 30 -H "Origin: $Origin" -D - -o $tmp -w "`n__%{http_code}|%{time_total}|%{size_download}" $t.u 2>$null
    $m = [regex]::Match(($h -join "`n"), "__(\d+)\|([\d.]+)\|(\d+)")
    if (-not $m.Success) { continue }
    $code = [int]$m.Groups[1].Value; $sec = [double]::Parse($m.Groups[2].Value, [Globalization.CultureInfo]::InvariantCulture); $size = [int]$m.Groups[3].Value
    if ($code -eq 200 -and $size -gt 1000) {
      $good = $true
      if ($t.json) { $txt = Get-Content $tmp -Raw -ErrorAction SilentlyContinue; $good = ($txt -match '"ayahs"' -or $txt -match '"identifier"'); $valid = if ($good) {"JSON ok"} else {"JSON بد"} }
      if ($good) { $ok++; $times += $sec }
    }
    $c = [regex]::Match(($h -join "`n"), "(?im)^access-control-allow-origin:\s*(.+)$"); if ($c.Success) { $cors = $c.Groups[1].Value.Trim() }
  }
  $med = if ($times.Count) { ($times | Sort-Object)[[int][math]::Floor(($times.Count - 1) / 2)] } else { $null }
  $rows += [pscustomobject]@{ هدف = $t.k; موفق = "$ok/$N"; میانه_ثانیه = if ($med -ne $null) { "{0:N1}" -f $med } else { "-" }; حجم_KB = [int]($size / 1024); CORS = $cors; محتوا = $valid }
}
Remove-Item $tmp -ErrorAction SilentlyContinue
$rows | Format-Table -AutoSize | Out-String -Width 200 | Tee-Object -FilePath "probe-net-result.txt"
Write-Host "نتیجه در probe-net-result.txt ذخیره شد؛ همان فایل را بفرستید."
