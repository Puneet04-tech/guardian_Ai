Add-Type -AssemblyName System.Speech
$txt = Get-Content presentation/script.txt -Raw
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try { $s.SelectVoice('Microsoft Zira Desktop') } catch { }
$s.Rate = 0
$s.SetOutputToWaveFile('voice.wav')
$s.Speak($txt)
$s.SetOutputToDefaultAudioDevice()
Write-Output 'voice.wav created'