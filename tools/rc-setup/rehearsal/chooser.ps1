# Answers Chrome's own device chooser on a test machine with the mouse, as a pilot does: clicks the first entry of the list and
# "Connect" (-Pick), or closes the chooser. Prints one line of JSON. Used by site-step.mjs on GitHub's machines only.
# The chooser is a window of its own, owned by the browser's window. The places inside it are counted from the corners of its
# white card (Chrome 159, English, 100 % scale, read off a picture); the pictures it takes show what was clicked.
param([switch]$Pick, [string]$Shot = '', [int]$Limit = 12)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Hand {
    public struct Rect { public int L, T, R, B; }
    delegate bool Each(IntPtr w, IntPtr p);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr w, uint how);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w, out Rect r);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr w, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr w, StringBuilder s, int n);
    /// the visible Chrome windows that belong to another window: "left,top,right,bottom,title"
    public static string[] Owned() {
        var all = new List<string>();
        EnumWindows((w, p) => {
            var c = new StringBuilder(256); GetClassNameW(w, c, 256);
            Rect r;
            if (!IsWindowVisible(w) || !c.ToString().StartsWith("Chrome_WidgetWin") || GetWindow(w, 4) == IntPtr.Zero || !GetWindowRect(w, out r)) return true;
            var t = new StringBuilder(256); GetWindowTextW(w, t, 256);
            all.Add(r.L + "," + r.T + "," + r.R + "," + r.B + "," + t);
            return true;
        }, IntPtr.Zero);
        return all.ToArray();
    }
}
'@
[void][Hand]::SetProcessDPIAware()

function Screen {
    $r = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $b = New-Object Drawing.Bitmap $r.Width, $r.Height
    $g = [Drawing.Graphics]::FromImage($b); $g.CopyFromScreen(0, 0, 0, 0, $b.Size); $g.Dispose()
    $b
}
function Keep($b, $name) { if ($Shot) { $b.Save("$Shot$name.png", [Drawing.Imaging.ImageFormat]::Png) } }
function Click($x, $y) {
    [void][Hand]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 150
    [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero); Start-Sleep -Milliseconds 350
}
function Chooser {
    foreach ($o in [Hand]::Owned()) {
        $p = $o.Split(',', 5); $w = [int]$p[2] - [int]$p[0]; $h = [int]$p[3] - [int]$p[1]
        if ($w -gt 350 -and $w -lt 800 -and $h -gt 350) { return [pscustomobject]@{ L = [int]$p[0]; T = [int]$p[1]; R = [int]$p[2]; B = [int]$p[3]; Title = $p[4] } }
    }
}
function Card($b, $w) {
    $l = 99999; $t = 99999; $r = -1; $d = -1
    for ($y = [Math]::Max(0, $w.T); $y -lt [Math]::Min($b.Height, $w.B); $y += 2) {
        for ($x = [Math]::Max(0, $w.L); $x -lt [Math]::Min($b.Width, $w.R); $x += 2) {
            $c = $b.GetPixel($x, $y)
            if ($c.R -eq 255 -and $c.G -eq 255 -and $c.B -eq 255) { if ($x -lt $l) { $l = $x }; if ($x -gt $r) { $r = $x }; if ($y -lt $t) { $t = $y }; if ($y -gt $d) { $d = $y } }
        }
    }
    [pscustomobject]@{ L = $l; T = $t; R = $r; B = $d }
}

$out = [ordered]@{ open = $false }
try {
    $t = [Diagnostics.Stopwatch]::StartNew()
    do { $w = Chooser; if ($w) { break }; Start-Sleep -Milliseconds 250 } while ($t.Elapsed.TotalSeconds -lt $Limit)
    if (-not $w) { $out.windows = [Hand]::Owned(); $b = Screen; Keep $b '' }
    else {
        $out.open = $true; $out.title = $w.Title
        Start-Sleep -Milliseconds 700 # the list fills
        $b = Screen; Keep $b ''
        $c = Card $b $w; $out.card = "$($c.L),$($c.T),$($c.R),$($c.B)"
        if ($Pick) {
            $on = $false
            for ($i = 0; $i -lt 4 -and -not $on; $i++) {
                Click ($c.L + 60) ($c.T + 71)
                $b = Screen
                $p = $b.GetPixel($c.R - 184, $c.B - 40) # left edge of "Connect": grey until something is chosen, then blue
                $on = $p.B -gt $p.R + 80
            }
            Keep $b '-picked'
            $out.picked = $on
            if ($on) { Click ($c.R - 150) ($c.B - 40) }
        }
        if (-not $out.picked) { Click ($c.R - 62) ($c.B - 40) }
        Start-Sleep -Milliseconds 500
        $out.closed = -not (Chooser)
    }
} catch { $out.error = "$_" }
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
[Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
