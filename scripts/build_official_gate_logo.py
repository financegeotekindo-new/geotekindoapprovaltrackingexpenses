import subprocess
import os

svg_content = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 560" width="1600" height="896">
  <defs>
    <!-- Sapphire Metallic Gradients for G, T, E -->
    <linearGradient id="blue_light" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E0F2FE"/>
      <stop offset="25%" stop-color="#7DD3FC"/>
      <stop offset="60%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#0284C7"/>
    </linearGradient>

    <linearGradient id="blue_mid" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="40%" stop-color="#0284C7"/>
      <stop offset="80%" stop-color="#0369A1"/>
      <stop offset="100%" stop-color="#075985"/>
    </linearGradient>

    <linearGradient id="blue_dark" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0369A1"/>
      <stop offset="50%" stop-color="#0C4A6E"/>
      <stop offset="100%" stop-color="#082F49"/>
    </linearGradient>

    <linearGradient id="blue_deep_shadow" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#082F49"/>
      <stop offset="100%" stop-color="#031A2E"/>
    </linearGradient>

    <linearGradient id="metal_bevel_outer" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#BAE6FD"/>
      <stop offset="20%" stop-color="#38BDF8"/>
      <stop offset="70%" stop-color="#0369A1"/>
      <stop offset="100%" stop-color="#082F49"/>
    </linearGradient>

    <linearGradient id="metal_bevel_inner" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#BAE6FD"/>
      <stop offset="40%" stop-color="#0284C7"/>
      <stop offset="100%" stop-color="#082F49"/>
    </linearGradient>

    <!-- Emerald Gemstone Gradients for A -->
    <linearGradient id="emerald_glow" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#D1FAE5"/>
      <stop offset="35%" stop-color="#6EE7B7"/>
      <stop offset="70%" stop-color="#10B981"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>

    <linearGradient id="emerald_left" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#34D399"/>
      <stop offset="40%" stop-color="#059669"/>
      <stop offset="85%" stop-color="#047857"/>
      <stop offset="100%" stop-color="#064E3B"/>
    </linearGradient>

    <linearGradient id="emerald_right" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#059669"/>
      <stop offset="50%" stop-color="#047857"/>
      <stop offset="100%" stop-color="#022C22"/>
    </linearGradient>

    <linearGradient id="emerald_bottom" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#047857"/>
      <stop offset="70%" stop-color="#064E3B"/>
      <stop offset="100%" stop-color="#022C22"/>
    </linearGradient>

    <linearGradient id="emerald_ridge" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#A7F3D0"/>
      <stop offset="50%" stop-color="#6EE7B7"/>
      <stop offset="100%" stop-color="#047857"/>
    </linearGradient>

    <filter id="subtle_drop" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#001833" flood-opacity="0.25"/>
    </filter>
  </defs>

  <!-- Main 3D Letters Group -->
  <g id="letters_GATE">
    <!-- ======================================================== -->
    <!-- LETTER G                                                 -->
    <!-- ======================================================== -->
    <g id="letter_G">
      <!-- Outer Base Shadow / Rim -->
      <path d="M 185 105 C 105 105 55 160 55 275 C 55 390 105 445 185 445 C 245 445 285 415 305 375 L 305 255 L 205 255 L 205 315 L 250 315 L 250 365 C 235 385 210 395 185 395 C 135 395 110 355 110 275 C 110 195 135 155 185 155 C 220 155 245 175 260 200 L 305 160 C 275 125 235 105 185 105 Z"
            fill="url(#blue_deep_shadow)" stroke="#0C4A6E" stroke-width="4" stroke-linejoin="round"/>

      <!-- Outer 3D Bevel Facets -->
      <!-- Top Arc Left -->
      <polygon points="185,105 185,125 125,170 85,215 55,275 75,275 100,225 135,185 185,155" fill="url(#blue_light)" stroke="#7DD3FC" stroke-width="0.8"/>
      <!-- Mid-Left Arc Outer -->
      <polygon points="55,275 75,275 75,305 85,345 55,365" fill="url(#blue_mid)"/>
      <!-- Bottom-Left Arc Outer -->
      <polygon points="55,365 85,345 115,405 185,445 185,425 135,395 100,345 75,305" fill="url(#blue_dark)"/>
      <!-- Bottom Arc Center -->
      <polygon points="185,445 245,445 305,375 285,370 235,420 185,425" fill="url(#blue_deep_shadow)"/>

      <!-- Main Face Body -->
      <!-- Upper Arch Face -->
      <path d="M 185 125 C 140 125 100 165 80 235 L 120 250 C 130 190 155 165 185 165 C 215 165 240 180 255 205 L 295 170 C 270 140 230 125 185 125 Z"
            fill="url(#blue_mid)"/>
      <!-- Inner Left Arc Face -->
      <path d="M 80 235 C 75 255 75 295 80 315 L 120 300 C 115 290 115 260 120 250 Z"
            fill="url(#blue_light)"/>
      <!-- Lower Arch Face -->
      <path d="M 80 315 C 95 375 135 415 185 415 C 215 415 240 405 255 385 L 245 345 C 230 365 210 375 185 375 C 150 375 130 350 120 300 Z"
            fill="url(#blue_dark)"/>

      <!-- Inward Crossbar (Spur) -->
      <polygon points="205,255 305,255 305,375 250,375 250,315 205,315" fill="url(#blue_mid)" stroke="#0369A1" stroke-width="2"/>
      <!-- Spur Facet Ridge -->
      <polygon points="205,255 255,285 305,255" fill="url(#blue_light)"/>
      <polygon points="305,255 255,285 305,375" fill="url(#blue_dark)"/>
      <polygon points="205,315 255,285 250,375" fill="url(#blue_deep_shadow)"/>
      <polygon points="205,255 255,285 205,315" fill="url(#blue_mid)"/>

      <!-- Inner Border Highlights -->
      <path d="M 185 155 C 135 155 110 195 110 275 C 110 355 135 395 185 395"
            fill="none" stroke="#BAE6FD" stroke-width="2.5" opacity="0.85"/>
      <path d="M 185 105 C 105 105 55 160 55 275 C 55 390 105 445 185 445"
            fill="none" stroke="#7DD3FC" stroke-width="1.8" opacity="0.6"/>
    </g>

    <!-- ======================================================== -->
    <!-- LETTER A (3D Emerald Green Pyramid / Jewel)              -->
    <!-- ======================================================== -->
    <g id="letter_A">
      <!-- Outer Apex points at (445, 68), base at (310, 445) and (580, 445) -->
      <!-- Base Shadow & Emerald Border -->
      <polygon points="445,68 580,445 310,445"
               fill="#022C22" stroke="#064E3B" stroke-width="5" stroke-linejoin="round"/>

      <!-- Left Outer Pyramid Slope -->
      <polygon points="445,74 316,440 445,360"
               fill="url(#emerald_left)"/>

      <!-- Right Outer Pyramid Slope -->
      <polygon points="445,74 574,440 445,360"
               fill="url(#emerald_right)"/>

      <!-- Bottom Outer Pyramid Slope -->
      <polygon points="316,440 574,440 445,360"
               fill="url(#emerald_bottom)"/>

      <!-- Center Inner Diamond / Inverted Prism Facet -->
      <!-- Center node is at (445, 275), inner triangle vertices at (365, 340), (525, 340), (445, 140) -->
      <polygon points="445,145 372,335 445,265"
               fill="url(#emerald_glow)"/>
      <polygon points="445,145 518,335 445,265"
               fill="url(#emerald_left)"/>
      <polygon points="372,335 518,335 445,265"
               fill="url(#emerald_glow)"/>

      <!-- Inner Triangle Cutout Effect / Jewel Facets -->
      <polygon points="372,335 445,432 518,335"
               fill="#022C22" stroke="#059669" stroke-width="1.5"/>
      <polygon points="445,360 445,432 372,335"
               fill="url(#emerald_right)"/>
      <polygon points="445,360 445,432 518,335"
               fill="url(#emerald_left)"/>

      <!-- Radiant Crystal Facet Edges & Specular Glints -->
      <line x1="445" y1="74" x2="445" y2="360" stroke="#D1FAE5" stroke-width="3" stroke-linecap="round"/>
      <line x1="316" y1="440" x2="445" y2="360" stroke="#A7F3D0" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="574" y1="440" x2="445" y2="360" stroke="#6EE7B7" stroke-width="2.2" stroke-linecap="round"/>

      <line x1="445" y1="74" x2="316" y2="440" stroke="#6EE7B7" stroke-width="2.5" opacity="0.9"/>
      <line x1="445" y1="74" x2="574" y2="440" stroke="#34D399" stroke-width="2.5" opacity="0.8"/>
      <line x1="316" y1="440" x2="574" y2="440" stroke="#059669" stroke-width="2.5"/>

      <!-- Top Apex Jewel Sparkle -->
      <polygon points="445,74 449,88 445,95 441,88" fill="#FFFFFF"/>
    </g>

    <!-- ======================================================== -->
    <!-- LETTER T                                                 -->
    <!-- ======================================================== -->
    <g id="letter_T">
      <!-- Top Horizontal Crossbar with Flared/Chiseled Ends -->
      <!-- Bounding box: x=530 to x=745, y=110 to y=185 -->
      <!-- Base Outer Rim -->
      <path d="M 530 115 L 745 115 L 745 185 L 670 185 L 670 445 L 605 445 L 605 185 L 530 185 Z"
            fill="url(#blue_deep_shadow)" stroke="#0C4A6E" stroke-width="4" stroke-linejoin="round"/>

      <!-- Top Bar Left Chamfer -->
      <polygon points="530,115 555,145 530,185 545,150" fill="url(#blue_light)"/>
      <!-- Top Bar Right Chamfer -->
      <polygon points="745,115 720,145 745,185 730,150" fill="url(#blue_dark)"/>

      <!-- Top Bar Upper Facet -->
      <polygon points="530,115 745,115 720,145 555,145" fill="url(#blue_light)"/>
      <!-- Top Bar Lower Facet -->
      <polygon points="555,145 720,145 745,185 670,185 605,185 530,185" fill="url(#blue_mid)"/>

      <!-- Vertical Stem -->
      <!-- Left Half of Stem (Lit) -->
      <polygon points="605,185 638,185 638,445 605,445" fill="url(#blue_light)"/>
      <!-- Right Half of Stem (Shaded) -->
      <polygon points="638,185 670,185 670,445 638,445" fill="url(#blue_dark)"/>

      <!-- Center Vertical Spine Line -->
      <line x1="638" y1="145" x2="638" y2="445" stroke="#E0F2FE" stroke-width="2.5"/>
      <!-- Top Bar Horizontal Ridge Line -->
      <line x1="555" y1="145" x2="720" y2="145" stroke="#BAE6FD" stroke-width="2.5"/>
      <line x1="530" y1="115" x2="745" y2="115" stroke="#7DD3FC" stroke-width="1.8"/>
    </g>

    <!-- ======================================================== -->
    <!-- LETTER E                                                 -->
    <!-- ======================================================== -->
    <g id="letter_E">
      <!-- Bounding box: x=760 to x=950, y=110 to y=445 -->
      <!-- Base Outer Rim -->
      <path d="M 760 115 L 950 115 L 950 185 L 830 185 L 830 240 L 935 240 L 935 305 L 830 305 L 830 375 L 950 375 L 950 445 L 760 445 Z"
            fill="url(#blue_deep_shadow)" stroke="#0C4A6E" stroke-width="4" stroke-linejoin="round"/>

      <!-- Vertical Spine Left (Lit) -->
      <polygon points="760,115 795,115 795,445 760,445" fill="url(#blue_light)"/>
      <!-- Vertical Spine Right (Shaded) -->
      <polygon points="795,115 830,115 830,185 795,185" fill="url(#blue_mid)"/>
      <polygon points="795,185 830,185 830,240 795,240" fill="url(#blue_dark)"/>
      <polygon points="795,240 830,240 830,305 795,305" fill="url(#blue_mid)"/>
      <polygon points="795,305 830,305 830,375 795,375" fill="url(#blue_dark)"/>
      <polygon points="795,375 830,375 830,445 795,445" fill="url(#blue_deep_shadow)"/>

      <!-- Top Arm -->
      <polygon points="795,115 950,115 925,150 795,150" fill="url(#blue_light)"/>
      <polygon points="795,150 925,150 950,185 830,185 795,185" fill="url(#blue_mid)"/>

      <!-- Middle Arm -->
      <polygon points="795,240 935,240 915,272 795,272" fill="url(#blue_light)"/>
      <polygon points="795,272 915,272 935,305 830,305 795,305" fill="url(#blue_dark)"/>

      <!-- Bottom Arm -->
      <polygon points="795,375 830,375 925,410 795,410" fill="url(#blue_mid)"/>
      <polygon points="795,410 925,410 950,445 760,445 795,445" fill="url(#blue_deep_shadow)"/>

      <!-- Ridge Highlights -->
      <line x1="795" y1="115" x2="795" y2="445" stroke="#E0F2FE" stroke-width="2.5"/>
      <line x1="760" y1="115" x2="950" y2="115" stroke="#BAE6FD" stroke-width="2"/>
      <line x1="795" y1="150" x2="925" y2="150" stroke="#7DD3FC" stroke-width="2"/>
      <line x1="795" y1="272" x2="915" y2="272" stroke="#7DD3FC" stroke-width="1.8"/>
    </g>
  </g>

  <!-- ======================================================== -->
  <!-- SUBTITLE BANNER & KEYS                                    -->
  <!-- ======================================================== -->
  <g id="bottom_banner">
    <!-- Left Key -->
    <g transform="translate(48, 500)">
      <!-- Key Ring Loop -->
      <circle cx="16" cy="0" r="10" fill="none" stroke="#0F172A" stroke-width="4.5"/>
      <circle cx="16" cy="0" r="4.5" fill="#0F172A"/>
      <!-- Key Shaft -->
      <line x1="26" y1="0" x2="56" y2="0" stroke="#0F172A" stroke-width="4.5" stroke-linecap="round"/>
      <!-- Key Teeth / Bit -->
      <line x1="42" y1="0" x2="42" y2="9" stroke="#0F172A" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="52" y1="0" x2="52" y2="7" stroke="#0F172A" stroke-width="4" stroke-linecap="round"/>
    </g>

    <!-- Subtitle Text -->
    <text x="500" y="508"
          font-family="'Montserrat', 'Arial', 'Helvetica', sans-serif"
          font-weight="700"
          font-size="28.5"
          fill="#0F172A"
          letter-spacing="0.8"
          text-anchor="middle">
      Geotekindo Approvals &amp; Tracking for Expenses
    </text>

    <!-- Right Key (Mirrored) -->
    <g transform="translate(896, 500)">
      <!-- Key Shaft -->
      <line x1="0" y1="0" x2="30" y2="0" stroke="#0F172A" stroke-width="4.5" stroke-linecap="round"/>
      <!-- Key Teeth / Bit -->
      <line x1="5" y1="0" x2="5" y2="7" stroke="#0F172A" stroke-width="4" stroke-linecap="round"/>
      <line x1="15" y1="0" x2="15" y2="9" stroke="#0F172A" stroke-width="4.5" stroke-linecap="round"/>
      <!-- Key Ring Loop -->
      <circle cx="40" cy="0" r="10" fill="none" stroke="#0F172A" stroke-width="4.5"/>
      <circle cx="40" cy="0" r="4.5" fill="#0F172A"/>
    </g>
  </g>
</svg>'''

os.makedirs('public', exist_ok=True)
os.makedirs('dist', exist_ok=True)

with open('public/gate.svg', 'w') as f:
    f.write(svg_content)

with open('dist/gate.svg', 'w') as f:
    f.write(svg_content)

print("Saved public/gate.svg and dist/gate.svg")

# Render high-resolution PNG using rsvg-convert
subprocess.run(['rsvg-convert', '-f', 'png', '-w', '1600', '-h', '896', 'public/gate.svg', '-o', 'public/gate_raw.png'], check=True)

# Trim transparent edges with ImageMagick convert
subprocess.run(['convert', 'public/gate_raw.png', '-trim', '+repage', '-bordercolor', 'none', '-border', '16x16', 'public/gate.png'], check=True)
subprocess.run(['cp', 'public/gate.png', 'public/logogate.png'], check=True)
subprocess.run(['cp', 'public/gate.png', 'public/gate_logo_.PNG'], check=True)

# Copy to dist as well
subprocess.run(['cp', 'public/gate.png', 'dist/gate.png'], check=True)
subprocess.run(['cp', 'public/gate.png', 'dist/logogate.png'], check=True)
subprocess.run(['cp', 'public/gate.png', 'dist/gate_logo_.PNG'], check=True)

# Also create a square icon version of the 3D Emerald 'A' prism
subprocess.run(['convert', 'public/gate.png', '-crop', '550x650+470+10', '-trim', '+repage', '-bordercolor', 'none', '-border', '16x16', 'public/logogate_icon.png'], check=True)
subprocess.run(['cp', 'public/logogate_icon.png', 'dist/logogate_icon.png'], check=True)

# Clean temporary raw file
if os.path.exists('public/gate_raw.png'):
    os.remove('public/gate_raw.png')

print("Successfully generated official gate.png, logogate.png, and logogate_icon.png!")
