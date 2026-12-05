# Clawd's eyes: prints a JSON line whenever the foreground window changes (and once a second)
# (process, title, class, visible bounds, minimized / maximized) and how long the user
# has been away from mouse + keyboard. Nothing else is read, and nothing leaves the PC.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class ClawdWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUT { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUT l);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
}
'@

$names = @{}
$lastSig = ''
$lastOut = [DateTime]::MinValue
$lastChange = [DateTime]::MinValue
while ($true) {
  $h = [ClawdWin]::GetForegroundWindow()
  $procId = [uint32]0
  [void][ClawdWin]::GetWindowThreadProcessId($h, [ref]$procId)
  $title = New-Object Text.StringBuilder 512
  [void][ClawdWin]::GetWindowText($h, $title, 512)
  $cls = New-Object Text.StringBuilder 256
  [void][ClawdWin]::GetClassName($h, $cls, 256)

  # visible frame (without the invisible resize borders), falls back to the raw rect
  $r = New-Object ClawdWin+RECT
  if ([ClawdWin]::DwmGetWindowAttribute($h, 9, [ref]$r, 16) -ne 0) { [void][ClawdWin]::GetWindowRect($h, [ref]$r) }

  $li = New-Object ClawdWin+LASTINPUT
  $li.cbSize = 8
  [void][ClawdWin]::GetLastInputInfo([ref]$li)
  $now = [int64][Environment]::TickCount -band 0xFFFFFFFF
  $idleMs = $now - [int64]$li.dwTime
  if ($idleMs -lt 0) { $idleMs += 4294967296 }

  if (-not $names.ContainsKey($procId)) {
    try { $names[$procId] = (Get-Process -Id $procId).ProcessName } catch { $names[$procId] = '' }
  }

  $min = [ClawdWin]::IsIconic($h)
  $max = [ClawdWin]::IsZoomed($h)
  $now = [DateTime]::UtcNow
  $sig = "$h|$procId|$($title.ToString())|$($r.L),$($r.T),$($r.R),$($r.B)|$min|$max"
  # only speak when something changed (or once a second, for the idle time)
  if ($sig -ne $lastSig -or ($now - $lastOut).TotalMilliseconds -ge 1000) {
    if ($sig -ne $lastSig) { $lastChange = $now }
    $o = [ordered]@{
      h     = [int64]$h
      pid   = $procId
      proc  = $names[$procId]
      title = $title.ToString()
      cls   = $cls.ToString()
      x     = $r.L
      y     = $r.T
      w     = $r.R - $r.L
      hgt   = $r.B - $r.T
      min   = $min
      max   = $max
      idle  = [math]::Round($idleMs / 1000, 1)
    }
    [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
    $lastSig = $sig
    $lastOut = $now
  }
  # fast while a window is moving (smooth riding), slow when nothing happens
  if (($now - $lastChange).TotalMilliseconds -lt 1500) { Start-Sleep -Milliseconds 30 } else { Start-Sleep -Milliseconds 200 }
}
