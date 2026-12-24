# Drives the program's window on a test machine as a person would: opens it, waits for a word, clicks with the mouse,
# takes a picture. Prints one line of JSON. Used by run.mjs only.
param(
    [Parameter(Mandatory = $true)][string]$Exe,
    [Parameter(Mandatory = $true)][string]$Lang,
    [Parameter(Mandatory = $true)][string]$Shot,      # picture before the click; <Shot>-after.png after it
    [string]$WaitFor = '',                            # text (part) that must be in the window before the click
    [string]$Click = '',                              # name of the button or link to click
    [string]$Then = '',                               # text (part) that must be there after the click
    [int]$Limit = 40,
    [string]$More = ''                                # one more argument for the program
)
$ErrorActionPreference = 'Stop'
$WaitFor = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($WaitFor))
$Click = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Click))
$Then = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Then))
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing, System.Windows.Forms
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Hand {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr w, IntPtr after, int x, int y, int cx, int cy, uint f);
}
'@
[void][Hand]::SetProcessDPIAware()

function Texts($root) {
    $all = $root.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    @($all | ForEach-Object { try { if (-not $_.Current.IsOffscreen -and $_.Current.Name) { $_.Current.Name } } catch { } } | Select-Object -Unique)
}
function Picture($root, $path) {
    $r = $root.Current.BoundingRectangle
    $b = New-Object Drawing.Bitmap ([int]$r.Width), ([int]$r.Height)
    $g = [Drawing.Graphics]::FromImage($b)
    $g.CopyFromScreen([int]$r.X, [int]$r.Y, 0, 0, $b.Size)
    $b.Save($path, [Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $b.Dispose()
}
function WaitText($root, $want, $seconds) {
    $t = [Diagnostics.Stopwatch]::StartNew()
    while ($t.Elapsed.TotalSeconds -lt $seconds) {
        if ((Texts $root) -join "`n" | ForEach-Object { $_.Contains($want) }) { return [int]$t.ElapsedMilliseconds }
        Start-Sleep -Milliseconds 150
    }
    return -1
}

$p = Start-Process -FilePath $Exe -ArgumentList (@('--lang', $Lang) + @($More | Where-Object { $_ })) -PassThru
$out = [ordered]@{ lang = $Lang; opened = $false }
try {
    [void]$p.Handle
    for ($i = 0; $i -lt 150 -and -not $p.HasExited -and [int64]$p.MainWindowHandle -eq 0; $i++) { Start-Sleep -Milliseconds 100; $p.Refresh() }
    if ($p.HasExited) {
        $e = Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = '.NET Runtime'; StartTime = (Get-Date).AddMinutes(-1) } -MaxEvents 1 -ErrorAction SilentlyContinue
        throw "the program ended with $($p.ExitCode): $($e.Message)"
    }
    if ([int64]$p.MainWindowHandle -eq 0) { throw 'the window did not open' }
    $out.opened = $true
    $root = [Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
    $out.title = $root.Current.Name
    # above the browser, or the mouse would click there (Windows does not let a script bring a window to the front)
    [void][Hand]::SetWindowPos($p.MainWindowHandle, [IntPtr](-1), 0, 0, 0, 0, 0x13)
    if ($WaitFor) { $out.waitedMs = WaitText $root $WaitFor 20 }
    Start-Sleep -Milliseconds 400
    $out.before = Texts $root
    Picture $root "$Shot.png"
    if ($Click) {
        $c = New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::NameProperty), $Click
        $hit = @($root.FindAll([Windows.Automation.TreeScope]::Descendants, $c) | Where-Object { -not $_.Current.IsOffscreen })
        $out.found = $hit.Count
        if ($hit.Count -eq 0) { throw "nothing named '$Click' in the window" }
        $r = $hit[0].Current.BoundingRectangle
        [void][Hand]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2))
        Start-Sleep -Milliseconds 150
        [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero)
        Start-Sleep -Milliseconds 250
        $out.during = Texts $root
        Picture $root "$Shot-during.png"
        $out.thenMs = WaitText $root $Then $Limit
        Start-Sleep -Milliseconds 400
        $out.after = Texts $root
        Picture $root "$Shot-after.png"
    }
    [void]$p.CloseMainWindow()
    $out.closed = $p.WaitForExit(5000)
} catch {
    $out.error = "$_"
} finally {
    if (-not $p.HasExited) { $p.Kill() }
}
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
[Console]::Out.WriteLine(($out | ConvertTo-Json -Compress -Depth 4))
