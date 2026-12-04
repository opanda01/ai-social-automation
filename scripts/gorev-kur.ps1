# Oturum açılınca worker'ı otomatik başlatan Görev Zamanlayıcı görevini kaydeder (bir kez çalıştırılır).
$kok = Split-Path -Parent $PSScriptRoot
$eylem = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$kok\scripts\baslat.ps1`""
$tetik = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$ayar = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'ReelsWorker' -Action $eylem -Trigger $tetik -Settings $ayar -Description 'Reels otomasyon worker' -Force | Out-Null
Write-Host 'Görev kaydedildi: ReelsWorker (oturum açılınca başlar).'
