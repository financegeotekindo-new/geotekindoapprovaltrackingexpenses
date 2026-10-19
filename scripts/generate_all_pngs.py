import subprocess
import os
import base64

os.makedirs('public', exist_ok=True)

# 1. GEOTEKINDO WARNA (Official Full Color Logo)
# Exactly matching geotekindowarna.png:
# - Corporate navy #002B7F text GEOTEKINDO
# - Peak arrow/triangle above TEK: outer #00A859 (emerald green), inner #002B7F (navy)
# - Emerald green line #00A859
# - Subtitle GROUND IMPROVEMENT SPECIALIST in #1E293B
svg_geotekindowarna = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 150" width="1200" height="300">
  <defs>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&amp;display=swap');
      .title { font-family: 'Montserrat', 'Arial Black', sans-serif; font-weight: 900; font-size: 60px; fill: #002B7F; letter-spacing: 2px; }
      .sub { font-family: 'Montserrat', 'Arial', sans-serif; font-weight: 800; font-size: 17px; fill: #1E293B; letter-spacing: 5px; }
    </style>
  </defs>

  <!-- Green Peak Triangle above TEK -->
  <polygon points="236,54 270,12 304,54" fill="#00A859" />
  <!-- Inner Navy Notch -->
  <polygon points="252,54 270,30 288,54" fill="#002B7F" />

  <!-- GEOTEKINDO Main Typography -->
  <text x="24" y="94" class="title">GEOTEKINDO</text>

  <!-- Green Foundation Horizontal Rule -->
  <line x1="24" y1="108" x2="520" y2="108" stroke="#00A859" stroke-width="5" stroke-linecap="square" />

  <!-- Subtitle GROUND IMPROVEMENT SPECIALIST -->
  <text x="26" y="136" class="sub">GROUND IMPROVEMENT SPECIALIST</text>
</svg>'''

with open('public/geotekindowarna.svg', 'w') as f:
    f.write(svg_geotekindowarna)

subprocess.run(['rsvg-convert', '-f', 'png', '-w', '1200', '-h', '300', 'public/geotekindowarna.svg', '-o', 'public/geotekindowarna.png'], check=True)
print("Created public/geotekindowarna.png")

# Also generate a Base64 data URL file so pdfService.ts can load it directly without network lag
with open('public/geotekindowarna.png', 'rb') as f:
    b64 = base64.b64encode(f.read()).decode('utf-8')
    data_uri = f"data:image/png;base64,{b64}"
    with open('src/services/geotekindoWarnaLogoData.ts', 'w') as out:
        out.write(f'export const GEOTEKINDO_WARNA_LOGO_BASE64 = "{data_uri}";\n')
print("Created src/services/geotekindoWarnaLogoData.ts")

# 2. GEOTEKINDO POLOS (Monochrome White for Dark Luxury Login)
svg_geotekindopolos = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 150" width="1200" height="300">
  <defs>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&amp;display=swap');
      .title-w { font-family: 'Montserrat', 'Arial Black', sans-serif; font-weight: 900; font-size: 60px; fill: #FFFFFF; letter-spacing: 2px; }
      .sub-w { font-family: 'Montserrat', 'Arial', sans-serif; font-weight: 800; font-size: 17px; fill: #F1F5F9; letter-spacing: 5px; }
    </style>
  </defs>
  <polygon points="236,54 270,12 304,54" fill="#10B981" />
  <polygon points="252,54 270,30 288,54" fill="#FFFFFF" />
  <text x="24" y="94" class="title-w">GEOTEKINDO</text>
  <line x1="24" y1="108" x2="520" y2="108" stroke="#FFFFFF" stroke-width="5" stroke-linecap="square" />
  <text x="26" y="136" class="sub-w">GROUND IMPROVEMENT SPECIALIST</text>
</svg>'''

with open('public/geotekindopolos.svg', 'w') as f:
    f.write(svg_geotekindopolos)
subprocess.run(['rsvg-convert', '-f', 'png', '-w', '1200', '-h', '300', 'public/geotekindopolos.svg', '-o', 'public/geotekindopolos.png'], check=True)

# 3. GEOHARBOUR POLOS (Monochrome White for Dark Luxury Login)
svg_geoharbourpolos = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 550 140" width="1100" height="280">
  <defs>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&amp;display=swap');
      .gh-title-w { font-family: 'Montserrat', 'Arial Black', sans-serif; font-weight: 900; font-size: 46px; fill: #FFFFFF; letter-spacing: 3px; }
      .gh-sub-w { font-family: 'Montserrat', 'Arial', sans-serif; font-weight: 700; font-size: 18px; fill: #CBD5E1; letter-spacing: 8px; }
    </style>
  </defs>
  <g transform="translate(60, 70)">
    <path d="M -45 0 A 45 45 0 0 1 33 -28 A 36 36 0 0 0 -11 -5 A 22 22 0 0 1 -45 0 Z" fill="#FFFFFF" fill-opacity="0.95" />
    <path d="M 45 0 A 45 45 0 0 1 -33 28 A 36 36 0 0 0 11 5 A 22 22 0 0 1 45 0 Z" fill="#10B981" />
    <path d="M 0 -19 A 19 19 0 0 1 19 0 A 19 19 0 0 1 0 19 A 11 11 0 0 0 0 -19 Z" fill="#38BDF8" />
    <circle cx="0" cy="0" r="6" fill="#FFFFFF" />
  </g>
  <text x="135" y="74" class="gh-title-w">GEOHARBOUR</text>
  <text x="137" y="110" class="gh-sub-w">GROUP · 港湾集团</text>
</svg>'''

with open('public/geoharbourpolos.svg', 'w') as f:
    f.write(svg_geoharbourpolos)
subprocess.run(['rsvg-convert', '-f', 'png', '-w', '1100', '-h', '280', 'public/geoharbourpolos.svg', '-o', 'public/geoharbourpolos.png'], check=True)

# 4. GEOHARBOUR WARNA (Full Color)
svg_geoharbourwarna = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 550 140" width="1100" height="280">
  <defs>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&amp;display=swap');
      .gh-title { font-family: 'Montserrat', 'Arial Black', sans-serif; font-weight: 900; font-size: 46px; fill: #002B7F; letter-spacing: 3px; }
      .gh-sub { font-family: 'Montserrat', 'Arial', sans-serif; font-weight: 700; font-size: 18px; fill: #00A859; letter-spacing: 8px; }
    </style>
  </defs>
  <g transform="translate(60, 70)">
    <path d="M -45 0 A 45 45 0 0 1 33 -28 A 36 36 0 0 0 -11 -5 A 22 22 0 0 1 -45 0 Z" fill="#002B7F" />
    <path d="M 45 0 A 45 45 0 0 1 -33 28 A 36 36 0 0 0 11 5 A 22 22 0 0 1 45 0 Z" fill="#00A859" />
    <path d="M 0 -19 A 19 19 0 0 1 19 0 A 19 19 0 0 1 0 19 A 11 11 0 0 0 0 -19 Z" fill="#0284C7" />
    <circle cx="0" cy="0" r="6" fill="#002B7F" />
  </g>
  <text x="135" y="74" class="gh-title">GEOHARBOUR</text>
  <text x="137" y="110" class="gh-sub">GROUP · 港湾集团</text>
</svg>'''

with open('public/geoharbourwarna.svg', 'w') as f:
    f.write(svg_geoharbourwarna)
subprocess.run(['rsvg-convert', '-f', 'png', '-w', '1100', '-h', '280', 'public/geoharbourwarna.svg', '-o', 'public/geoharbourwarna.png'], check=True)

# 5. GATE LOGO (gate_logo_.PNG)
svg_gatelogo = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 150" width="1040" height="300">
  <defs>
    <linearGradient id="g_em" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#34D399"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="g_cy" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#0284C7"/>
    </linearGradient>
    <linearGradient id="g_nv" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#002B7F"/>
      <stop offset="100%" stop-color="#001738"/>
    </linearGradient>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&amp;display=swap');
      .gate-main { font-family: 'Montserrat', 'Arial Black', sans-serif; font-weight: 900; font-size: 64px; fill: #00204A; letter-spacing: 2px; }
      .gate-sub { font-family: 'Montserrat', 'Arial', sans-serif; font-weight: 700; font-size: 14.5px; fill: #0F9E8E; letter-spacing: 0.8px; }
    </style>
  </defs>
  <g transform="translate(20, 16)">
    <rect x="0" y="0" width="116" height="116" rx="28" fill="#001838" />
    <path d="M 58 20 L 92 37 L 75 46 L 41 29 Z" fill="url(#g_em)" />
    <path d="M 92 37 L 92 66 L 75 75 L 75 46 Z" fill="url(#g_cy)" />
    <path d="M 24 37 L 41 29 L 41 86 L 24 77 Z" fill="url(#g_nv)" stroke="#38BDF8" stroke-width="0.6" />
    <path d="M 24 77 L 58 95 L 92 77 L 75 68 L 58 77 L 41 68 Z" fill="url(#g_em)" />
    <path d="M 58 55 L 75 46 L 75 64 L 58 73 Z" fill="url(#g_cy)" />
    <circle cx="58" cy="64" r="4" fill="#F59E0B" />
  </g>
  <text x="156" y="80" class="gate-main">GATE</text>
  <rect x="325" y="42" width="62" height="26" rx="6" fill="#ECFDF5" stroke="#A7F3D0" />
  <text x="334" y="60" font-family="monospace" font-weight="bold" font-size="12" fill="#065F46">EXPENSE</text>
  <text x="158" y="110" class="gate-sub">Geotekindo Approval &amp; Tracking for Expenses</text>
</svg>'''

with open('public/gate_logo_.svg', 'w') as f:
    f.write(svg_gatelogo)
subprocess.run(['rsvg-convert', '-f', 'png', '-w', '1040', '-h', '300', 'public/gate_logo_.svg', '-o', 'public/gate_logo_.PNG'], check=True)
print("All 5 logo PNG files generated in public/")
