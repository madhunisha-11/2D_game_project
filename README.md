# Building Evacuation (G0990)

A browser-based 2D emergency evacuation strategy game built with **HTML5 Canvas**, **CSS3**, **Vanilla JavaScript**, and **Web Audio API** (zero external dependencies or build steps required).

## Launch Instructions

### Option 1: Direct Browser Launch (`file://`)
1. Navigate to the project folder (`2D_game_project`).
2. Double-click `index.html` (or open it directly in Chrome, Edge, Firefox, or Safari).

### Option 2: Local HTTP Server
Serve the project folder over any static HTTP server and open `http://localhost:8080/` (or `http://localhost:8765/`):

```powershell
# PowerShell (Windows, zero extra runtime required)
$root = (Get-Location).Path
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://localhost:8080/')
$listener.Start()
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $rel = $ctx.Request.Url.AbsolutePath.TrimStart('/')
  if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
  $full = Join-Path $root ($rel -replace '/', '\')
  if (Test-Path $full -PathType Leaf) {
    $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
    $ctx.Response.ContentType = switch ($ext) {
      '.html' { 'text/html; charset=utf-8' }
      '.css'  { 'text/css; charset=utf-8' }
      '.js'   { 'application/javascript; charset=utf-8' }
      '.svg'  { 'image/svg+xml' }
      default { 'application/octet-stream' }
    }
    $bytes = [System.IO.File]::ReadAllBytes($full)
    $ctx.Response.StatusCode = 200
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } else {
    $ctx.Response.StatusCode = 404
  }
  $ctx.Response.OutputStream.Close()
}
```

## Controls
- **Mouse / Touch**: Click or tap an occupant (`P1`–`P6`) or use the Occupants bar to select; click or tap the floor or a green **EXIT** zone to route around walls and hazards.
- **Right-Click / Shift+Click**: Command all remaining occupants toward a destination or exit at once.
- **Keyboard Shortcuts**: `1`–`6` select occupant, `A` toggle Select All, `E` route to nearest exit, `M` toggle sound/music mute, `R` reset current level, `ESC` return to Main Menu.

## Project Structure
- `index.html` — Single-screen semantic layout (`#landing-screen`, `#level-select-screen`, `#game-screen`, HUD, and modals)
- `css/style.css` — Responsive dark emergency UI styles and screen/overlay animations
- `assets/emblem.svg` — Application emblem icon
- `js/level.js` — Sector definitions (`LEVEL 1` tutorial & `LEVEL 2` ops wing), progression persistence, and cached blueprint rendering
- `js/hazards.js` — Dynamic smoke/fire hazard spreading and animation renderer
- `js/player.js` — A* pathfinding, dynamic rerouting, collision handling, touch support, and occupant sprites
- `js/audio.js` — Procedural Web Audio SFX and tactical background music
- `js/game.js` — Core `GameEngine` loop, countdown timer, scoring, tutorial cues, and win/lose state machine
- `js/main.js` — DOM bindings, HUD telemetry sync, keyboard/touch listeners, and initialization
