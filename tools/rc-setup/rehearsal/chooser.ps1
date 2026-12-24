# Answers Chrome's own device chooser on a test machine with the mouse, as a pilot does: picks the entry whose name contains
# -Pick (base64) and presses "Connect", or closes the chooser when -Pick is empty. Prints one line of JSON. Used by run.mjs.
param([string]$Pick = '', [string]$Shot = '', [int]$Limit = 12)
$ErrorActionPreference = 'Stop'
$Pick = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Pick))
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing, System.Windows.Forms
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Hand {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);
}
'@
[void][Hand]::SetProcessDPIAware()
$A = [Windows.Automation.AutomationElement]; $S = [Windows.Automation.TreeScope]; $T = [Windows.Automation.ControlType]

function Screen($path) {
    $r = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $b = New-Object Drawing.Bitmap $r.Width, $r.Height
    $g = [Drawing.Graphics]::FromImage($b); $g.CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save($path, [Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $b.Dispose()
}
function Click($e) {
    $r = $e.Current.BoundingRectangle
    [void][Hand]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)); Start-Sleep -Milliseconds 150
    [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero); Start-Sleep -Milliseconds 300
}
function Buttons($name) {
    $c = New-Object Windows.Automation.AndCondition (New-Object Windows.Automation.PropertyCondition $A::ControlTypeProperty, $T::Button), (New-Object Windows.Automation.PropertyCondition $A::NameProperty, $name)
    foreach ($w in $A::RootElement.FindAll($S::Children, [Windows.Automation.Condition]::TrueCondition)) {
        if ($w.Current.ClassName -notlike 'Chrome_WidgetWin*') { continue }
        foreach ($b in $w.FindAll($S::Descendants, $c)) { if (-not $b.Current.IsOffscreen) { $b } }
    }
}

$out = [ordered]@{ open = $false }
try {
    $t = [Diagnostics.Stopwatch]::StartNew()
    while ($t.Elapsed.TotalSeconds -lt $Limit) {
        $cancel = @(Buttons 'Cancel')
        if ($cancel.Count) { break }
        Start-Sleep -Milliseconds 250
    }
    $out.open = $cancel.Count -gt 0
    if ($Shot) { Screen "$Shot.png" }
    if ($out.open -and $Pick) {
        $row = $null
        while (-not $row -and $t.Elapsed.TotalSeconds -lt $Limit) {
            foreach ($w in $A::RootElement.FindAll($S::Children, [Windows.Automation.Condition]::TrueCondition)) {
                if ($w.Current.ClassName -notlike 'Chrome_WidgetWin*') { continue }
                foreach ($kind in $T::DataItem, $T::ListItem, $T::TreeItem, $T::Custom) {
                    foreach ($e in $w.FindAll($S::Descendants, (New-Object Windows.Automation.PropertyCondition $A::ControlTypeProperty, $kind))) {
                        if ($e.Current.Name -and $e.Current.Name.Contains($Pick) -and -not $e.Current.IsOffscreen) { $row = $e }
                    }
                }
            }
            if (-not $row) { Start-Sleep -Milliseconds 300 }
        }
        $out.row = if ($row) { $row.Current.Name } else { $null }
        if ($row) { Click $row }
        $go = @(Buttons 'Connect') | Select-Object -First 1
        $out.connect = [bool]$go
        if ($Shot) { Screen "$Shot-picked.png" }
        if ($go) { Click $go }
    } elseif ($out.open) { Click $cancel[0] }
    Start-Sleep -Milliseconds 500
    $out.closed = @(Buttons 'Cancel').Count -eq 0
} catch { $out.error = "$_" }
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
[Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
