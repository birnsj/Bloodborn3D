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
  [Parameter(Mandatory = $true)][string]$Ink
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
$cells = 4
$cell = $SizePx / $cells
$borderPx = [Math]::Max(2, [Math]::Round($SizePx / 128.0))

$bmp = New-Object System.Drawing.Bitmap $SizePx, $SizePx
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

$lightBrush = New-Object System.Drawing.SolidBrush $lightColor
$darkBrush = New-Object System.Drawing.SolidBrush $darkColor
$borderBrush = New-Object System.Drawing.SolidBrush $borderColor
$inkBrush = New-Object System.Drawing.SolidBrush $inkColor

for ($row = 0; $row -lt $cells; $row++) {
  for ($col = 0; $col -lt $cells; $col++) {
    $brush = if ((($row + $col) % 2) -eq 0) { $lightBrush } else { $darkBrush }
    $g.FillRectangle($brush, [int]($col * $cell), [int]($row * $cell), [int]$cell, [int]$cell)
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

$g.DrawString($Title, $titleFont, $inkBrush, ($SizePx / 2), ($SizePx * 0.38), $format)
$g.DrawString($Line2, $bodyFont, $inkBrush, ($SizePx / 2), ($SizePx * 0.50), $format)
$g.DrawString($Line3, $bodyFont, $inkBrush, ($SizePx / 2), ($SizePx * 0.58), $format)
$g.DrawString($Line4, $bodyFont, $inkBrush, ($SizePx / 2), ($SizePx * 0.66), $format)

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
