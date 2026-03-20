Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $s.GetInstalledVoices()
if ($voices.Count -eq 0) { Write-Output "No SAPI voices installed." }
else { $voices | ForEach-Object { $v = $_.VoiceInfo; Write-Output "$($v.Name) - $($v.Culture) - Gender: $($v.Gender) - Age: $($v.Age)" } }