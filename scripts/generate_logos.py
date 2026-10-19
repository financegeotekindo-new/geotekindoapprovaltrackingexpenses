import subprocess
import os

os.makedirs('public', exist_ok=True)

# 1. geotekindowarna.svg -> geotekindowarna.png
svg_geotekindowarna = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 130" width="1000" height="260">
  <defs>
    <style>
      .brand-title { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 900; font-size: 52px; fill: #002B7F; letter-spacing: 1.5px; }
      .brand-sub { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 800; font-size: 15.5px; fill: #1E293B; letter-spacing: 4.8px; }
    </style>
  </defs>

  <!-- Green Peak Triangle above TEK -->
  <polygon points="190,46 220,6 250,46" fill="#00A859" />
  <!-- Inner Navy Notch -->
  <polygon points="204,46 220,24 236,46" fill="#002B7F" />

  <!-- GEOTEKINDO Text -->
  <text x="18" y="80" class="brand-title">GEOTEKINDO</text>

  <!-- Green Horizontal Bar -->
  <line x1="18" y1="92" x2="442" y2="92" stroke="#00A859" stroke-width="4.2" stroke-linecap="square" />

  <!-- Subtitle GROUND IMPROVEMENT SPECIALIST -->
  <text x="19" y="116" class="brand-sub">GROUND IMPROVEMENT SPECIALIST</text>
</svg>'''

with open('public/geotekindowarna.svg', 'w') as f:
    f.write(svg_geotekindowarna)

# Convert to PNG using ImageMagick
subprocess.run(['convert', '-background', 'none', '-density', '300', 'public/geotekindowarna.svg', 'public/geotekindowarna.png'], check=True)
print("Generated public/geotekindowarna.png successfully")

# 2. geotekindopolos.png (Monochrome White)
svg_geotekindopolos = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 130" width="1000" height="260">
  <defs>
    <style>
      .brand-title-white { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 900; font-size: 52px; fill: #FFFFFF; letter-spacing: 1.5px; }
      .brand-sub-white { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 800; font-size: 15.5px; fill: #E2E8F0; letter-spacing: 4.8px; }
    </style>
  </defs>
  <polygon points="190,46 220,6 250,46" fill="#10B981" />
  <polygon points="204,46 220,24 236,46" fill="#FFFFFF" />
  <text x="18" y="80" class="brand-title-white">GEOTEKINDO</text>
  <line x1="18" y1="92" x2="442" y2="92" stroke="#FFFFFF" stroke-width="4.2" stroke-opacity="0.9" />
  <text x="19" y="116" class="brand-sub-white">GROUND IMPROVEMENT SPECIALIST</text>
</svg>'''

with open('public/geotekindopolos.svg', 'w') as f:
    f.write(svg_geotekindopolos)
subprocess.run(['convert', '-background', 'none', '-density', '300', 'public/geotekindopolos.svg', 'public/geotekindopolos.png'], check=True)

# 3. geoharbourpolos.png (Monochrome White)
svg_geoharbourpolos = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 110" width="920" height="220">
  <defs>
    <style>
      .gh-title-white { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 900; font-size: 40px; fill: #FFFFFF; letter-spacing: 2.5px; }
      .gh-sub-white { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 700; font-size: 16px; fill: #CBD5E1; letter-spacing: 7px; }
    </style>
  </defs>
  <g transform="translate(48, 55)">
    <path d="M -35 0 A 35 35 0 0 1 26 -22 A 28 28 0 0 0 -9 -4 A 18 18 0 0 1 -35 0 Z" fill="#FFFFFF" fill-opacity="0.95" />
    <path d="M 35 0 A 35 35 0 0 1 -26 22 A 28 28 0 0 0 9 4 A 18 18 0 0 1 35 0 Z" fill="#10B981" />
    <path d="M 0 -15 A 15 15 0 0 1 15 0 A 15 15 0 0 1 0 15 A 9 9 0 0 0 0 -15 Z" fill="#38BDF8" />
    <circle cx="0" cy="0" r="5" fill="#FFFFFF" />
  </g>
  <text x="108" y="58" class="gh-title-white">GEOHARBOUR</text>
  <text x="110" y="86" class="gh-sub-white">GROUP · 港湾集团</text>
</svg>'''

with open('public/geoharbourpolos.svg', 'w') as f:
    f.write(svg_geoharbourpolos)
subprocess.run(['convert', '-background', 'none', '-density', '300', 'public/geoharbourpolos.svg', 'public/geoharbourpolos.png'], check=True)

# 4. geoharbourwarna.png (Full Color)
svg_geoharbourwarna = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 110" width="920" height="220">
  <defs>
    <style>
      .gh-title { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 900; font-size: 40px; fill: #002B7F; letter-spacing: 2.5px; }
      .gh-sub { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 700; font-size: 16px; fill: #00A859; letter-spacing: 7px; }
    </style>
  </defs>
  <g transform="translate(48, 55)">
    <path d="M -35 0 A 35 35 0 0 1 26 -22 A 28 28 0 0 0 -9 -4 A 18 18 0 0 1 -35 0 Z" fill="#002B7F" />
    <path d="M 35 0 A 35 35 0 0 1 -26 22 A 28 28 0 0 0 9 4 A 18 18 0 0 1 35 0 Z" fill="#00A859" />
    <path d="M 0 -15 A 15 15 0 0 1 15 0 A 15 15 0 0 1 0 15 A 9 9 0 0 0 0 -15 Z" fill="#0284C7" />
    <circle cx="0" cy="0" r="5" fill="#002B7F" />
  </g>
  <text x="108" y="58" class="gh-title">GEOHARBOUR</text>
  <text x="110" y="86" class="gh-sub">GROUP · 港湾集团</text>
</svg>'''

with open('public/geoharbourwarna.svg', 'w') as f:
    f.write(svg_geoharbourwarna)
subprocess.run(['convert', '-background', 'none', '-density', '300', 'public/geoharbourwarna.svg', 'public/geoharbourwarna.png'], check=True)

# 5. gate_logo_.PNG
svg_gatelogo = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 140" width="1000" height="280">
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
      .gate-main { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 900; font-size: 56px; fill: #00204A; letter-spacing: 2px; }
      .gate-sub { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-weight: 700; font-size: 13px; fill: #0F9E8E; letter-spacing: 0.5px; }
    </style>
  </defs>
  <g transform="translate(15, 15)">
    <rect x="0" y="0" width="105" height="105" rx="26" fill="#001838" />
    <path d="M 52 18 L 84 34 L 68 42 L 36 26 Z" fill="url(#g_em)" />
    <path d="M 84 34 L 84 60 L 68 68 L 68 42 Z" fill="url(#g_cy)" />
    <path d="M 20 34 L 36 26 L 36 78 L 20 70 Z" fill="url(#g_nv)" stroke="#38BDF8" stroke-width="0.5" />
    <path d="M 20 70 L 52 86 L 84 70 L 68 62 L 52 70 L 36 62 Z" fill="url(#g_em)" />
    <path d="M 52 50 L 68 42 L 68 58 L 52 66 Z" fill="url(#g_cy)" />
    <circle cx="52" cy="58" r="3.5" fill="#F59E0B" />
  </g>
  <text x="140" y="74" class="gate-main">GATE</text>
  <rect x="290" y="38" width="55" height="24" rx="6" fill="#ECFDF5" stroke="#A7F3D0" />
  <text x="299" y="54" font-family="monospace" font-weight="bold" font-size="11" fill="#065F46">EXPENSE</text>
  <text x="142" y="100" class="gate-sub">Geotekindo Approval &amp; Tracking for Expenses</text>
</svg>'''

with open('public/gate_logo_.svg', 'w') as f:
    f.write(svg_gatelogo)
subprocess.run(['convert', '-background', 'none', '-density', '300', 'public/gate_logo_.svg', 'public/gate_logo_.PNG'], check=True)

