# Draws one labeled 1 m measuring tile. Called by scripts/measureTexturePng.mjs.
param(
  [Parameter(Mandatory = $true)][int]$SizePx,
  [Parameter(Mandatory = $true)][string]$OutPath,
  [Parameter(Mandatory = $true)][string]$Title,
  [Parameter(Mandatory = $true)][string]$Line2,
  [Parameter(Mandatory = $true)][string]$Line3,
  [Parameter(Mandatory = $true)][string]$Line4,
  [Parameter(Mandatory = $true)][string]$Light,
  [Parameter(Mandatory = $true)][string]$Dark,
  [Parameter(Mandatory = $true)][string]$Border,
  [Parameter(Mandatory = $true)][string]$Ink,
  [Parameter(Mandatory = $true)][string]$GridSpec,
  [string]$Style = 'mixed'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function Get-Rgb([string]$hex) {
  $value = $hex.TrimStart([char]'#')
  return @(
    [Convert]::ToInt32($value.Substring(0, 2), 16),
    [Convert]::ToInt32($value.Substring(2, 2), 16),
    [Convert]::ToInt32($value.Substring(4, 2), 16)
  )
}

$lightRgb = Get-Rgb $Light
$darkRgb = Get-Rgb $Dark
$borderRgb = Get-Rgb $Border
$inkRgb = Get-Rgb $Ink
$lightColor = [System.Drawing.Color]::FromArgb(255, $lightRgb[0], $lightRgb[1], $lightRgb[2])
$darkColor = [System.Drawing.Color]::FromArgb(255, $darkRgb[0], $darkRgb[1], $darkRgb[2])
$borderColor = [System.Drawing.Color]::FromArgb(255, $borderRgb[0], $borderRgb[1], $borderRgb[2])
$inkColor = [System.Drawing.Color]::FromArgb(255, $inkRgb[0], $inkRgb[1], $inkRgb[2])
$borderPx = [Math]::Max(2, [Math]::Round($SizePx / 128.0))

$bmp = New-Object System.Drawing.Bitmap $SizePx, $SizePx
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half

$lightBrush = New-Object System.Drawing.SolidBrush $lightColor
$darkBrush = New-Object System.Drawing.SolidBrush $darkColor
$borderBrush = New-Object System.Drawing.SolidBrush $borderColor
$inkBrush = New-Object System.Drawing.SolidBrush $inkColor

if ($Style -eq 'meter') {
  $g.FillRectangle($lightBrush, 0, 0, $SizePx, $SizePx)
  $gridRgb = Get-Rgb '6d7380'
  $gridColor = [System.Drawing.Color]::FromArgb(255, $gridRgb[0], $gridRgb[1], $gridRgb[2])
  $gridBrush = New-Object System.Drawing.SolidBrush $gridColor
  for ($eu = 10; $eu -lt 100; $eu += 10) {
    $pos = [int][Math]::Round($eu / 100.0 * $SizePx)
    $g.FillRectangle($gridBrush, $pos, 0, 1, $SizePx)
    $g.FillRectangle($gridBrush, 0, $pos, $SizePx, 1)
  }
  $gridBrush.Dispose()
  $meterBorder = [Math]::Max(1, [Math]::Round($SizePx / 512.0))
  $g.FillRectangle($borderBrush, 0, 0, $SizePx, $meterBorder)
  $g.FillRectangle($borderBrush, 0, $SizePx - $meterBorder, $SizePx, $meterBorder)
  $g.FillRectangle($borderBrush, 0, 0, $meterBorder, $SizePx)
  $g.FillRectangle($borderBrush, $SizePx - $meterBorder, 0, $meterBorder, $SizePx)
  $meterFont = New-Object System.Drawing.Font 'Segoe UI', ([Math]::Max(10, $SizePx / 6.0)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $inset = [Math]::Max($meterBorder + 2, [Math]::Round($SizePx * 0.08))
  $g.DrawString($Title, $meterFont, $inkBrush, $inset, ($SizePx - $inset - $meterFont.Height))
  $dir = Split-Path -Parent $OutPath
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $meterFont.Dispose()
  $lightBrush.Dispose()
  $darkBrush.Dispose()
  $borderBrush.Dispose()
  $inkBrush.Dispose()
  $g.Dispose()
  $bmp.Dispose()
  return
}

function Mix-Rgb([int[]]$from, [int[]]$to, [double]$amount) {
  return ,[int[]]@(
    [int][Math]::Round($from[0] + ($to[0] - $from[0]) * $amount),
    [int][Math]::Round($from[1] + ($to[1] - $from[1]) * $amount),
    [int][Math]::Round($from[2] + ($to[2] - $from[2]) * $amount)
  )
}

$cells = 20
for ($row = 0; $row -lt $cells; $row++) {
  for ($col = 0; $col -lt $cells; $col++) {
    $band50 = ([Math]::Floor($col / 10) + [Math]::Floor($row / 10)) % 2
    $band25 = ([Math]::Floor(($col % 10) / 5) + [Math]::Floor(($row % 10) / 5)) % 2
    $band5 = ($col + $row) % 2
    $base = if ($band50) { $darkRgb } else { $lightRgb }
    $other = if ($band50) { $lightRgb } else { $darkRgb }
    $rgb = $base
    if ($band25) { $rgb = Mix-Rgb $rgb $other 0.36 }
    if ($band5) { $rgb = Mix-Rgb $rgb $other 0.14 }
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, $rgb[0], $rgb[1], $rgb[2]))
    $x = [int][Math]::Round($col / $cells * $SizePx)
    $y = [int][Math]::Round($row / $cells * $SizePx)
    $w = [int][Math]::Round(($col + 1) / $cells * $SizePx) - $x
    $h = [int][Math]::Round(($row + 1) / $cells * $SizePx) - $y
    $g.FillRectangle($brush, $x, $y, $w, $h)
    $brush.Dispose()
  }
}

$g.FillRectangle($borderBrush, 0, 0, $SizePx, $borderPx)
$g.FillRectangle($borderBrush, 0, $SizePx - $borderPx, $SizePx, $borderPx)
$g.FillRectangle($borderBrush, 0, 0, $borderPx, $SizePx)
$g.FillRectangle($borderBrush, $SizePx - $borderPx, 0, $borderPx, $SizePx)

$titleFont = New-Object System.Drawing.Font 'Segoe UI', ([Math]::Max(10, $SizePx * 0.14)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$bodyFont = New-Object System.Drawing.Font 'Segoe UI', ([Math]::Max(7, $SizePx * 0.055)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$format = New-Object System.Drawing.StringFormat
$format.Alignment = [System.Drawing.StringAlignment]::Center
$format.LineAlignment = [System.Drawing.StringAlignment]::Center

function Write-Label([string]$text, $font, [double]$y) {
  foreach ($dx in -1, 0, 1) {
    foreach ($dy in -1, 0, 1) {
      if ($dx -eq 0 -and $dy -eq 0) { continue }
      $g.DrawString($text, $font, $lightBrush, ($SizePx / 2) + $dx, $y + $dy, $format)
    }
  }
  $g.DrawString($text, $font, $inkBrush, ($SizePx / 2), $y, $format)
}

Write-Label $Title $titleFont ($SizePx * 0.38)
Write-Label $Line2 $bodyFont ($SizePx * 0.50)
Write-Label $Line3 $bodyFont ($SizePx * 0.58)
Write-Label $Line4 $bodyFont ($SizePx * 0.66)

$dir = Split-Path -Parent $OutPath
if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)

$titleFont.Dispose()
$bodyFont.Dispose()
$format.Dispose()
$lightBrush.Dispose()
$darkBrush.Dispose()
$borderBrush.Dispose()
$inkBrush.Dispose()
$g.Dispose()
$bmp.Dispose()
