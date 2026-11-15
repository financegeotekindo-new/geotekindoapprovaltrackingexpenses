# GATE Design System

**Project:** GATE (Geotekindo Approval Tracking Expenses)
**Version:** v3.17.8 (commit acfe845)
**Last updated:** 2026-11-15
**Source:** `src/` directory of the GATE React SPA repository

> This document is extracted directly from the production source code. Every hex value, font, and component name is traceable to a specific file. Items marked **Proposal** are recommendations not yet implemented in the codebase and are strictly separated from factual findings.

---

## 1. Color Palette

GATE uses a two-tone primary palette (Deep Navy + Teal) with Tailwind's default `slate` gray scale for neutrals and standard Tailwind semantic colors for status states. All colors are applied via Tailwind utility classes or arbitrary value syntax (`bg-[#00204A]`). There is **no custom Tailwind config** — the project uses Tailwind v4 with the `@tailwindcss/vite` plugin and a minimal `@theme` block in `index.css`.

### 1.1 Primary Colors

| Token | Hex | Usage Frequency | Source Files | Use Case |
|-------|-----|-----------------|--------------|----------|
| `primary-900` (Deep Navy) | `#00204A` | 301× | `src/App.tsx`, `src/components/*.tsx` | Sidebar background, primary buttons, headings, modal headers, form labels, logo monogram background, active nav indicator |
| `primary-700` (Navy Hover) | `#002B7F` | 46× | `src/App.tsx`, `src/components/*.tsx` | Hover state for navy buttons, gradient stops, secondary navy accents |
| `primary-800` (Navy Dark) | `#00285A` | 2× | `src/components/DeptCashOnHandDashboard.tsx` | Hover state in department dashboard buttons |
| `accent-600` (Teal) | `#0F9E8E` | 146× | `src/App.tsx`, `src/components/*.tsx` | Secondary/action buttons, active nav icons, progress bars, links, success accents, icon highlights, focus rings |
| `accent-700` (Teal Hover) | `#0C8678` | 38× | `src/App.tsx`, `src/components/*.tsx` | Hover state for teal buttons |

**Definition locations:**
- Primary navy `#00204A` — defined inline as arbitrary values throughout components; also used as `theme-color` meta in `index.html`
- Teal `#0F9E8E` — defined inline as arbitrary values; also used in `projectService.ts` as default project color
- Hover states (`#002B7F`, `#0C8678`) — defined inline per button

### 1.2 Semantic Colors

| Status | Color | Hex / Tailwind | Source | Use Case |
|--------|-------|----------------|--------|----------|
| **Success** | Green | `#00A859` (custom) / `emerald-500` / `emerald-600` / `emerald-700` | `FeishuEmailAdminPanel.tsx`, `App.tsx`, `ApprovalLogModal.tsx` | Approved status badges, online indicator, success toasts, check icons, Feishu/Lark success states |
| **Warning** | Amber | `amber-50` / `amber-200` / `amber-600` / `amber-800` / `amber-950` | `App.tsx`, `ChangePasswordModal.tsx` | Warning callouts, alert banners, medium password strength, empty-state icons |
| **Danger** | Rose / Red | `rose-500` / `rose-600` / `rose-700` / `rose-900` / `red-50` / `red-600` | `App.tsx`, `SettingsPanel.tsx`, `ChangePasswordModal.tsx` | Error toasts, offline indicator, delete/destructive buttons, error messages, weak password |
| **Info** | Blue | `blue-50` / `blue-200` / `blue-600` / `blue-700` / `blue-800` | `ApprovalLogModal.tsx`, `projectService.ts` | Info badges, "Submitted" approval step badge, project type indicators |

**Notes:**
- Success uses both `emerald-*` Tailwind scale (for badges/backgrounds) and a custom `#00A859` (for Feishu admin panel accent color and checkmarks)
- Danger uses `rose-*` for most UI elements and `red-*` specifically for form error messages in `CreateProjectModal.tsx`
- Warning uses the `amber-*` Tailwind scale exclusively

### 1.3 Neutral Colors

| Token | Hex | Source | Use Case |
|-------|-----|--------|----------|
| `slate-50` | `#F8FAFC` | `index.css` body bg, `App.tsx` | Page background, subtle card backgrounds |
| `slate-100` | `#F1F5F9` | `index.css` scrollbar track | Scrollbar track, hover backgrounds, dividers |
| `slate-200` | `#E2E8F0` | (Tailwind default) | Borders, dividers, input borders (default) |
| `slate-300` | `#CBD5E1` | `index.css` scrollbar thumb | Input borders (default), scrollbar thumb, subtle borders |
| `slate-400` | `#94A3B8` | `index.css` scrollbar hover | Muted text, secondary icons, scrollbar hover |
| `slate-500` | `#64748B` | (Tailwind default) | Helper text, metadata, inactive nav labels |
| `slate-600` | `#475569` | (Tailwind default) | Body secondary text, button ghost text |
| `slate-700` | `#334155` | (Tailwind default) | Card text, form labels, body copy |
| `slate-800` | `#1E293B` | (Tailwind default) | Strong body text, modal text |
| `slate-900` | `#0F172A` | `index.css` body color | Default text color, headings, dark backgrounds |
| `slate-950` | `#020617` | (Tailwind default) | Modal overlays (backdrop) |

### 1.4 Project Accent Colors

Defined in `src/services/projectService.ts` (line 102) for project-specific badges and visual differentiation:

| Color | Hex | Used For |
|-------|-----|----------|
| Navy | `#00204A` | Default project color |
| Teal | `#0F9E8E` | Alternate project color |
| Blue | `#2563EB` | Project accent 3 |
| Amber | `#D97706` | Project accent 4 |
| Violet | `#7C3AED` | Project accent 5 |
| Emerald | `#059669` | Project accent 6 |

**Proposal:** Consider consolidating the custom `#00A859` green with the Tailwind `emerald-600` (`#059669`) scale to reduce the number of one-off hex values.

---

## 2. Typography

### 2.1 Font Family

**Primary font: Plus Jakarta Sans**

- **Source:** Google Fonts — `https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,300..800;1,300..800&display=swap`
- **Import location:** `src/index.css` (line 1) and `index.html` (preconnect + stylesheet link)
- **Fallback stack:** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`
- **Defined in:** `src/index.css` via `@theme { --font-sans: ... }` and `html`/`body` base rules

**Mono font:** Same Plus Jakarta Sans family (not a real monospace font)

- The `font-mono` class is overridden in `src/index.css` (line 36-40) to use Plus Jakarta Sans instead of a real mono font
- Purpose: tabular numerals for financial figures (see §2.4 Number Styling)
- **Proposal:** Consider using a proper tabular-nums sans-serif or keeping Plus Jakarta Sans but documenting that `font-mono` is repurposed for tabular numbers, not code display

### 2.2 Font Weights

| Weight | Tailwind Class | Usage Count | Typical Use Case |
|--------|---------------|-------------|------------------|
| **Bold** | `font-bold` | 308× | Buttons, headings, labels, amounts, status badges, table headers |
| **Semibold** | `font-semibold` | 184× | Subheadings, form labels, card titles, secondary text emphasis |
| **Medium** | `font-medium` | 78× | Body text, nav items, helper text |
| **Normal** | `font-normal` | 3× | Rare — mostly default body text inherits medium |
| **Extra Bold** | `font-extrabold` | 1× | Rare emphasis |

**Source:** Extracted from all `.tsx` files in `src/`

### 2.3 Type Scale

GATE uses a compact type scale dominated by small sizes, appropriate for a dense financial/data application.

| Size | Tailwind Class | Usage Count | Typical Use Case |
|------|---------------|-------------|------------------|
| 12px | `text-xs` | 284× | Buttons, form inputs, table cells, card body, labels, nav items, badges, helper text — **the dominant size** |
| 14px | `text-sm` | 42× | Card titles, modal headers, section headings, subheadings |
| 16px | `text-base` | 18× | Page headings, form field values, splash screen text |
| 18px | `text-lg` | 12× | Dashboard KPI numbers, major section headings |
| 20px | `text-xl` | 6× | Large KPI values, hero numbers |

**Custom text sizes** (used sparingly):
- `text-[10px]` / `text-[11px]` / `text-[9px]` — tiny badges, metadata, footer text
- `text-[6px]` / `text-[7px]` — micro text on voucher card
- `text-2xl` — rare large display text (splash screen, hero numbers)

### 2.4 Number Styling (Financial Figures)

GATE has specific typography rules for financial numbers:

- **Tabular numerals:** All tables, `.tabular-nums`, `td`, and `th` elements use `font-variant-numeric: tabular-nums` with `font-feature-settings: "zero" 0, "tnum" 1` — ensuring digits have equal width for clean column alignment
- **No slashed zero:** `"zero" 0` explicitly disables slashed zero (nol murni tanpa garis coret)
- **`font-mono` repurposed:** The `font-mono` class is overridden to use Plus Jakarta Sans with tabular numerals — it is used for all monetary values, voucher numbers, and IDs
- **Color for amounts:** Positive amounts use `text-[#00204A]` (navy), inflow/receipt amounts use `text-emerald-600`, negative balances use `text-rose-600`

**Definition location:** `src/index.css` lines 36-47

---

## 3. Layout & Spacing

### 3.1 Page Structure

The main application layout (defined in `src/App.tsx` around line 3164) follows a classic sidebar + header + main pattern:

```
┌─────────────────────────────────────────────────────────┐
│  Sidebar (64px / 256px wide)        │  Header (56px)    │
│  - Logo + online status              │  - Project switcher│
│  - Language switcher                 │  - New voucher btn │
│  - Nav groups (grouped)              │  - User menu       │
│  - User profile card                 │                    │
│  - Footer links (settings, logout)   │                    │
├──────────────────────────────────────┼────────────────────┤
│              Main Content Area (scrollable)              │
│  - Dashboard / Transaction list / Settings views         │
└──────────────────────────────────────────────────────────┘
```

**Layout characteristics:**
- Full viewport height: `h-screen`, `overflow-hidden` on root
- Sidebar: `w-64` (256px) when open, collapsible on desktop, slide-in drawer on mobile
- Header: `bg-white border-b border-slate-200 px-3 sm:px-6 py-2.5`
- Main content: scrollable, `bg-[#F8FAFC]` (slate-50)
- Sidebar has two states: open (w-64) and collapsed (w-0) on desktop; on mobile it's a fixed drawer

### 3.2 Card Patterns

Cards are the primary container pattern. Two dominant border-radius sizes:

| Radius | Tailwind Class | Count | Typical Use |
|--------|---------------|-------|-------------|
| 12px | `rounded-xl` | 191× | **Most common** — cards, modals, buttons, inputs, badges |
| 8px | `rounded-lg` | 170× | Buttons, inputs, table cells, small cards |
| 16px | `rounded-2xl` | 46× | Modals, large cards, splash screen elements |
| 9999px | `rounded-full` | 69× | Badges, status indicators, avatars, progress bars |
| 6px | `rounded-md` | 21× | Small badges, secondary elements |
| 24px | `rounded-3xl` | 2× | Splash screen logo card |

**Card anatomy:**
- Background: `bg-white`
- Border: `border border-slate-200`
- Radius: `rounded-xl` (most common)
- Shadow: `shadow-xs` or `shadow-2xs` (subtle elevation)
- Padding: `p-5 sm:p-6` (desktop) or `p-3 sm:p-4` (compact)

### 3.3 Modal Patterns

Modals follow a consistent structure:

1. **Backdrop:** `fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs` (or `/50`, `/80` depending on context)
2. **Container:** `bg-white rounded-2xl shadow-2xl border border-slate-200`
3. **Header:** Some modals have a navy header bar (`bg-[#00204A] text-white px-5 py-4`), others have a simple title row
4. **Body:** Scrollable content area with padding
5. **Footer:** Action buttons (primary + secondary), often in a `bg-slate-50 border-t border-slate-200` bar

**Modal variants by header style:**
- **Navy header bar:** `ApprovalLogModal`, `ChangePasswordModal` (gradient)
- **Plain title + close button:** `EditTransactionModal`, `ReceiptScannerModal`, `CreateProjectModal`, `DeleteConfirmationModal`, `InstructionModal`, `UserProfileModal`, `ProjectAssignmentModal`, `ResetCacheConfirmModal`

### 3.4 Table Patterns

Tables are used extensively for transaction lists, user management, and cash-on-hand data:

- Borders: `border border-slate-300` or `border-slate-200`
- Header background: `bg-slate-50` or `bg-white`
- Row hover: implied by zebra or consistent row padding
- Cell padding: `py-2.5 px-3`
- Text alignment: amounts right-aligned with `font-mono tabular-nums`
- Scroll: horizontal scroll for dense tables (`overflow-x-auto`)
- Custom scrollbar: 6px width, `#CBD5E1` thumb, `#F1F5F9` track (defined in `index.css`)

### 3.5 Spacing Scale

GATE uses Tailwind's default spacing scale with a preference for the smaller end (dense UI for financial data).

**Most common spacings (by pattern):**
- `gap-1.5` (6px) — icon + text pairs, button icon gaps
- `gap-2` (8px) — form field gaps, card internal spacing
- `gap-3` (12px) — section gaps, card content spacing
- `gap-4` (16px) — major section gaps
- `py-2` / `py-2.5` — input vertical padding
- `px-3` / `px-4` — input horizontal padding
- `p-5 sm:p-6` — card padding (responsive)
- `space-y-4` — stacked card content
- `space-y-1` / `space-y-2` — compact vertical lists

### 3.6 Shadows

| Shadow | Tailwind Class | Count | Use Case |
|--------|---------------|-------|----------|
| Extra extra small | `shadow-2xs` | 37× | Subtle card elevation, nav items, badges |
| Extra small | `shadow-xs` | 79× | **Most common** — buttons, cards, modals (subtle) |
| Small | `shadow-sm` | 9× | Light card elevation |
| Medium | `shadow-md` | 9× | Moderate elevation (splash screen, important cards) |
| Extra large | `shadow-2xl` | 20× | Modals, mobile sidebar drawer |
| Large | `shadow-lg` | 3× | Toasts, important elements |
| Inner | `shadow-inner` | — | Embedded content areas |

### 3.7 Responsive Breakpoints

GATE is primarily designed for **mobile-first** with three main breakpoints:

| Breakpoint | Prefix | Count | Typical Use |
|-----------|--------|-------|-------------|
| 640px | `sm:` | 274× | **Most common** — padding adjustments, layout shifts, font size changes, button sizing |
| 768px | `md:` | 12× | Sidebar behavior (desktop sidebar vs mobile drawer), desktop-only elements |
| 1024px | `lg:` | 7× | Larger layout adjustments (rare) |

**Key responsive behaviors:**
- Sidebar: fixed drawer on mobile (`md:hidden` backdrop), static on desktop (`md:static`)
- Cards: compact padding on mobile, expanded on `sm:`
- Buttons: full-width on mobile, auto-width on `sm:`
- Typography: smaller on mobile, larger on `sm:` and above

**Proposal:** Consider standardizing the responsive strategy — currently `sm:` is used for nearly everything, which means the "mobile" view is very compact and the jump at 640px is significant. A more gradual scale using `md:` and `lg:` could improve mid-screen experiences.

---

## 4. Component Inventory

All 26 components in `src/components/`, listed alphabetically. Each entry includes the component's purpose, key props/variants, notable states, and styling approach.

### 4.1 ApprovalLogModal

**File:** `src/components/ApprovalLogModal.tsx` (247 lines)
**Export:** `ApprovalLogModal`

**Purpose:** Displays the digital approval audit log for a petty cash voucher — shows submission, verification, and approval steps with timestamps, approver names, and receipt attachments.

**Key states:**
- Approval steps with badges (Submitted → blue, Verified → emerald)
- Attachment preview with image fallback
- Full-screen image viewer (lightbox)
- "Tandatangani Sekarang" (sign now) CTA button

**Styling approach:**
- Navy header bar (`bg-[#00204A]`) with white text and teal accents
- Step cards with colored left borders and badge pills
- Teal-themed attachment section
- Modal backdrop: `bg-slate-900/60 backdrop-blur-xs`

---

### 4.2 BrandLogos

**File:** `src/components/BrandLogos.tsx` (136 lines)
**Exports:** `GateLogoIcon`, `GateLogoFull`, `GeotekindoPolosLogo`, `GeoharbourPolosLogo`, `GeotekindoColorLogo`, `GeoharbourColorLogo`

**Purpose:** Reusable logo components for all brand marks used in the application. Uses base64 data URIs from `src/constants/logoData.ts`.

**Variants:**
- `GateLogoIcon` — square icon, default `w-9 h-9`, rounded-lg
- `GateLogoFull` — full logo with size prop (`sm` / `md` / `lg`)
- `GeotekindoPolosLogo` / `GeoharbourPolosLogo` — monochrome white logos (for dark backgrounds), with drop shadow
- `GeotekindoColorLogo` / `GeoharbourColorLogo` — full-color corporate logos

**Styling approach:** All logos are `<img>` tags with `object-contain`, using base64 data URIs — no SVG or text reconstruction.

---

### 4.3 ChangePasswordModal

**File:** `src/components/ChangePasswordModal.tsx` (346 lines)
**Export:** `ChangePasswordModal`

**Purpose:** Modal for changing user password, with password strength indicator and match confirmation.

**Key states:**
- Password strength meter (5 levels: empty → very weak → weak → medium → strong) with color-coded bar (slate → rose → amber → teal → emerald)
- Error state (mismatch, wrong current password)
- Success state (password changed)
- Loading/submitting state
- Dark gradient header (`from-[#00204A] to-[#003B7A]`)

**Styling approach:**
- Gradient navy header with teal accent icons
- Rounded-xl inputs with teal focus ring
- Color-coded alert boxes (rose for error, emerald for success, teal for info)

---

### 4.4 CreateProjectModal

**File:** `src/components/CreateProjectModal.tsx` (205 lines)
**Export:** `CreateProjectModal`

**Purpose:** Modal for creating a new project with project code, name, and initial budget.

**Key states:**
- Form validation error state (red border + error message)
- Loading/submitting state
- Success → auto closes

**Styling approach:**
- Blue-themed icon header
- Standard modal pattern with `rounded-2xl`, `shadow-2xl`, `border-slate-200`
- Inputs: `bg-slate-50 border border-slate-200 rounded-xl`, focus state `border-[#002B7F]`
- Error text: `text-red-600 bg-red-50 border border-red-200`

---

### 4.5 DeleteConfirmationModal

**File:** `src/components/DeleteConfirmationModal.tsx` (102 lines)
**Export:** `DeleteConfirmationModal`

**Purpose:** Confirmation dialog for destructive delete actions (users, transactions, etc.).

**Key states:**
- Confirmation required (two-step click pattern)
- Loading state during deletion

**Styling approach:**
- Standard modal with warning/rose color scheme for destructive action
- Two-step confirmation button (click once to arm, click again to confirm)

---

### 4.6 DeptCashOnHandDashboard

**File:** `src/components/DeptCashOnHandDashboard.tsx` (1407 lines)
**Export:** `DeptCashOnHandDashboard`

**Purpose:** Dashboard view for monitoring cash-on-hand balances across departments. Shows department cards with balances, transaction lists, and reconciliation status.

**Key states:**
- Loading state (with refresh spinner)
- Empty state (no departments found)
- Multiple tabs/filters (All, Owned Departments, etc.)
- Department cards with status indicators
- Progress bars for budget utilization (teal)

**Styling approach:**
- Navy + teal primary colors for headers and key metrics
- Department icon mapping (MEKANIK → Wrench, HSE → Shield, LOGISTIK → Package, etc.)
- Card-based layout with `rounded-xl` cards
- Progress bars: `bg-[#0F9E8E]` fill on slate background

---

### 4.7 EditTransactionModal

**File:** `src/components/EditTransactionModal.tsx` (837 lines)
**Export:** `EditTransactionModal`

**Purpose:** Full-featured modal for editing transaction details — date, project, vendor, description, amount, category, PIC, attachments, tax details (PPN/VAT, WHT, bank charge).

**Key states:**
- Saving/loading state
- Error state
- Attachment preview
- Tax toggles (PPN, WHT, bank charge) with conditional fields
- Receipt scanner integration (opens `ReceiptScannerModal`)
- Voucher number preview

**Styling approach:**
- Standard white modal with `rounded-2xl`
- Stepped form layout with numbered steps (navy circles with teal text)
- Inputs: `bg-slate-50 border border-slate-300 rounded-lg`, focus: `border-teal-600 bg-white`
- Tax sections with teal borders when active
- Monetary values in `font-mono` with navy color

---

### 4.8 FeishuEmailAdminPanel

**File:** `src/components/FeishuEmailAdminPanel.tsx` (1089 lines)
**Export:** `FeishuEmailAdminPanel`

**Purpose:** Admin panel for configuring Feishu/Lark bot notifications and internal email notifications. Includes config, user mappings, and notification logs.

**Key states:**
- Loading/syncing states
- Success/error states for connection tests
- Tab navigation (Config / Mappings / Logs)
- Empty state for logs
- Toggle switches for notification channels

**Styling approach:**
- Uses custom green `#00A859` for Feishu/Lark success states and toggle accents (distinct from the app's standard emerald)
- Navy headings and labels
- Sub-tabs with white active pill + shadow
- Log entries with status badges (success → `#00A859`)
- Blue badges for mapping status

---

### 4.9 GateSplashScreen

**File:** `src/components/GateSplashScreen.tsx` (165 lines)
**Export:** `GateSplashScreen`

**Purpose:** Full-screen splash/loading screen shown on app startup while verifying authentication and loading data.

**Key states:**
- Progress bar (0-100%) with gradient fill
- Fade-out transition when complete
- Shining animation across logo (custom `gateShine` keyframe)
- Ambient glow orbs in background

**Styling approach:**
- Dark navy gradient background: `from-[#001129] via-[#00204A] to-[#000d20]`
- Teal/cyan accent colors for progress and status text
- Glassmorphism logo card: `bg-white/[0.04] border border-white/10 backdrop-blur-md`
- Custom keyframe animation for shine effect (embedded `<style>` tag)

---

### 4.10 HeaderFormatSetupDashboard

**File:** `src/components/HeaderFormatSetupDashboard.tsx` (775 lines)
**Export:** `HeaderFormatSetupDashboard`

**Purpose:** Admin dashboard for configuring PDF voucher header format — company name, address, NPWP, logo positioning, and other print layout settings.

**Key states:**
- Saving/loading state
- Live preview of header format
- Tab navigation (Logo / Company Info / Layout)
- Success confirmation after save

**Styling approach:**
- Gradient navy hero banner: `from-[#00204A] via-[#002B7F] to-[#00204A]`
- Teal primary buttons
- Tab pills with navy active state
- Preview card showing the actual header layout
- Loading state with animated teal spinner

---

### 4.11 InstructionModal

**File:** `src/components/InstructionModal.tsx` (390 lines)
**Export:** `InstructionModal`

**Purpose:** Help/guide modal with tabbed instructions for printing vouchers, generating reports, and using summary inquiry features.

**Key states:**
- Three tabs (Print / Report / Summary)
- Numbered step lists with navy circles
- Primary CTA button per section

**Styling approach:**
- Standard white modal with `rounded-2xl`
- Navy step indicator circles (`bg-[#00204A]`) with teal text (`text-teal-300`)
- Navy primary buttons

---

### 4.12 LoginPage

**File:** `src/components/LoginPage.tsx` (725 lines)
**Export:** `LoginPage`

**Purpose:** Full-screen login page with email/password authentication, remember me, Google Drive connection for admins, password change enforcement, and cache reset.

**Key states:**
- Loading state (authenticating)
- Error state (invalid credentials)
- Google Drive connection states (idle / connecting / verifying / connected / error)
- Must-change-password modal (full-screen, non-dismissable)
- Request access form
- Cache reset confirmation

**Styling approach:**
- Split layout: left side with branding (dark navy gradient + company logos), right side with login form
- Brand side: gradient from `#001738` to `#01224F` with Geotekindo and Geoharbour polos logos
- Form side: white card with navy headings, teal primary button
- Google sign-in button with Google brand colors (`#EA4335`, `#4285F4`, `#FBBC05`, `#34A853`)
- Inputs with teal focus states

---

### 4.13 OfflineIndicator

**File:** `src/components/OfflineIndicator.tsx` (51 lines)
**Exports:** `useOnlineStatus`, `OfflineIndicator`

**Purpose:** Hook and component for detecting online/offline status and displaying a banner when the app is offline.

**Key states:**
- Online (hidden)
- Offline (visible banner with warning)

**Styling approach:**
- Rose/red color scheme for offline state
- Fixed position banner

---

### 4.14 PettyCashVoucherCard

**File:** `src/components/PettyCashVoucherCard.tsx` (292 lines)
**Export:** `PettyCashVoucherCard`

**Purpose:** Renders a printable A5 petty cash voucher (form FI-FIN-0213-04-RO) with company logo, voucher details, tax breakdown, approval signatures, and QR code for approval log.

**Key states:**
- Approved status (shows QR code)
- OUT (expense) vs IN (receipt) voucher variants
- Tax details shown conditionally (PPN, WHT, bank charge)
- Toolbar (print, QR log) can be hidden

**Styling approach:**
- A5 landscape card on slate background with shadow
- Geotekindo color logo in header
- Black text for print legibility
- Monospace font for amounts and voucher numbers
- Signature lines at bottom
- Teal accents for toolbar buttons and status badges

---

### 4.15 ProjectAssignmentModal

**File:** `src/components/ProjectAssignmentModal.tsx` (198 lines)
**Export:** `ProjectAssignmentModal`

**Purpose:** Modal for assigning project access to users — part of the v3.16.4 project scoping feature.

**Key states:**
- Empty state (no projects assigned)
- Project list with checkboxes

**Styling approach:**
- Standard modal pattern
- Checkbox-based project selection list

---

### 4.16 ProjectCashOnHandCard

**File:** `src/components/ProjectCashOnHandCard.tsx` (97 lines)
**Export:** `ProjectCashOnHandCard`

**Purpose:** Compact card showing a project's cash-on-hand balance and basic info.

**Styling approach:**
- Small card with project name, balance, and status
- Consistent with other card patterns (`rounded-xl`, border, shadow)

---

### 4.17 ProjectSwitcher

**File:** `src/components/ProjectSwitcher.tsx` (61 lines)
**Export:** `ProjectSwitcher`

**Purpose:** Dropdown/selector for switching between active projects in the header.

**Styling approach:**
- Compact header component
- Dropdown pattern with project list

---

### 4.18 ProjectsList

**File:** `src/components/ProjectsList.tsx` (114 lines)
**Export:** `ProjectsList`

**Purpose:** List view of all projects with their status and details.

**Key states:**
- Empty state (no projects)

**Styling approach:**
- Standard list/card pattern
- Project badges with color coding

---

### 4.19 ReceiptScannerModal

**File:** `src/components/ReceiptScannerModal.tsx` (989 lines)
**Export:** `ReceiptScannerModal`

**Purpose:** Full-featured receipt scanner with perspective correction (4-point crop), auto-detection, deskew, color enhancement, and PDF generation. The most visually complex component.

**Key states:**
- Two-step workflow: Crop → Export
- Loading/processing states
- Magnetic corner snapping feedback
- PDF preview
- Success/error status messages (toast inside modal)
- Empty state (no image loaded)

**Styling approach:**
- Dark canvas area for image editing
- Teal accent colors for active tools and success states
- Custom canvas-based UI (perspective grid, corner handles, loupe)
- Animated scanning beam effect
- Status toast inside modal

---

### 4.20 ResetCacheConfirmModal

**File:** `src/components/ResetCacheConfirmModal.tsx` (88 lines)
**Export:** `ResetCacheConfirmModal`

**Purpose:** Confirmation modal for resetting local cache and reloading the app.

**Key states:**
- Confirmation step
- Error state if reset fails

**Styling approach:**
- Standard confirmation modal pattern
- Warning/alert styling for the destructive action

---

### 4.21 SettingsPanel

**File:** `src/components/SettingsPanel.tsx` (201 lines)
**Export:** default (`SettingsPanel`)

**Purpose:** Settings panel showing active login sessions across devices and "logout all devices" functionality.

**Key states:**
- Loading state (fetching sessions)
- Empty state (no active sessions)
- Current device highlighted (teal border + badge)
- Revoke confirmation (two-step click for "Logout All Devices")

**Styling approach:**
- White card with `rounded-xl`, `border-slate-200`, `shadow-xs`
- Teal icon header (`bg-teal-50 border border-teal-200`)
- Session cards: current device has teal accent, others are slate
- Rose/destructive color for logout button
- Session badges with `ShieldCheck` icon for current device

---

### 4.22 SummaryInquiryView

**File:** `src/components/SummaryInquiryView.tsx` (1344 lines)
**Exports:** `filterSummaryPermittedTransactions`, `SummaryInquiryView`

**Purpose:** Advanced summary inquiry view — filtering and aggregating transactions by date range, department, project, category, and more.

**Key states:**
- Loading state
- Empty state (no matching transactions)
- Multiple filter controls
- Summary table with aggregated data
- Export functionality

**Styling approach:**
- Dense data table layout
- Filter bar with multiple dropdowns and date pickers
- Summary cards/KPI tiles at top
- Consistent with app's navy + teal + slate palette

---

### 4.23 UserManagementDashboard

**File:** `src/components/UserManagementDashboard.tsx` (1397 lines)
**Export:** `UserManagementDashboard`

**Purpose:** Admin dashboard for managing users — create, edit, delete, assign roles, set passwords, manage profile pictures, assign projects.

**Key states:**
- Loading/syncing states
- Empty state (no users)
- Error state (sync failure)
- Add/edit user modal (inline within component)
- Password visibility toggle
- Tabs (Users / Roles)
- Avatar upload with image compression

**Styling approach:**
- White card-based layout
- Navy headings, teal primary buttons
- User table with avatar, name, email, role, department, actions
- Role badges with color coding
- Form inputs with teal focus states
- Custom fields section

---

### 4.24 UserProfileModal

**File:** `src/components/UserProfileModal.tsx` (480 lines)
**Export:** `UserProfileModal`

**Purpose:** Modal for viewing and editing the current user's profile — name, email, avatar, phone, position, language preference.

**Key states:**
- View mode
- Edit mode
- Saving/loading state
- Avatar upload with preview

**Styling approach:**
- Standard modal pattern
- Profile card with avatar
- Editable fields with teal focus states
- Language selector

---

### 4.25 VersionCheckBanner

**File:** `src/components/VersionCheckBanner.tsx` (228 lines)
**Exports:** `FORCE_VERSION_CHECK_EVENT`, `VersionCheckBanner`

**Purpose:** Fixed top banner that notifies users when a newer version of the app has been deployed, with a refresh button. Part of the v3.14.3 data freshness system.

**Key states:**
- Hidden (no new version)
- Visible with version info and refresh button
- Dismissible

**Styling approach:**
- Fixed position: `top-3 left-1/2 -translate-x-1/2`
- Navy background (`bg-[#00204A]`) with teal border accent
- Teal refresh button (`bg-teal-500 text-[#00204A]`)
- Sparkles icon in teal-400
- Rounded-xl, shadow-xl

---

### 4.26 VersionFreshnessPanel

**File:** `src/components/VersionFreshnessPanel.tsx` (307 lines)
**Exports:** `formatStampId`, `formatIsoStamp`, `VersionFreshnessPanel`

**Purpose:** Settings panel section showing detailed version and data freshness information — app version, last sync time, data source status, and "check now" button.

**Key states:**
- Fresh / stale data indicators
- Sync status (online / offline)
- Loading state during manual check
- Multiple data source statuses

**Styling approach:**
- Card-based layout
- Status indicators with color coding
- Timestamp display in monospace font
- Teal accent for "fresh" status, amber/rose for "stale"

---

## 5. Brand Assets

### 5.1 Logo Files

All logos are stored as PNG files in `public/` and embedded as base64 data URIs in `src/constants/logoData.ts`.

| Logo | File | Size | Description |
|------|------|------|-------------|
| GATE App Logo | `public/logogate.png` | 174 KB | Full-color GATE application logo (primary app mark) |
| Geotekindo Warna | `public/geotekindowarna.png` | 41 KB | Full-color PT Geotekindo logo |
| Geotekindo Polos | `public/geotekindopolos.png` | 12 KB | Monochrome (white) Geotekindo logo — for dark backgrounds |
| Geoharbour Warna | `public/geoharbourwarna.png` | 37 KB | Full-color Geoharbour Group logo |
| Geoharbour Polos | `public/geoharbourpolos.png` | 35 KB | Monochrome (white) Geoharbour logo — for dark backgrounds |

### 5.2 Logo Components

All logo components are defined in `src/components/BrandLogos.tsx` and use base64 data URIs from `src/constants/logoData.ts`. There are **no SVG versions** — all logos are raster PNGs embedded as data URIs.

**Component list:**
1. **`GateLogoIcon`** — Square GATE icon, default `w-9 h-9`, `rounded-lg`, `object-contain`
2. **`GateLogoFull`** — Full GATE logo with size variants (`sm` = `h-8`, `md` = `h-10`, `lg` = `h-14`)
3. **`GeotekindoPolosLogo`** — White Geotekindo logo, default `h-8 sm:h-9`, with `drop-shadow-sm`
4. **`GeoharbourPolosLogo`** — White Geoharbour logo, same styling as Geotekindo Polos
5. **`GeotekindoColorLogo`** — Full-color Geotekindo logo
6. **`GeoharbourColorLogo`** — Full-color Geoharbour logo

### 5.3 Logo Usage Rules

**Where each logo appears:**

| Logo | Usage Locations |
|------|-----------------|
| **GATE Logo** | Sidebar header, splash screen, login page, favicon (`index.html`), version check banner |
| **Geotekindo Warna** | Petty cash voucher card (printed form header), login page branding side |
| **Geotekindo Polos** | Login page dark gradient side (white on navy) |
| **Geoharbour Polos** | Login page dark gradient side, below Geotekindo (white on navy) |
| **Geoharbour Warna** | BrandLogos component (available but less commonly used) |

**Usage guidelines (from code patterns):**
- **Always use `object-contain`** — never stretch or distort logos
- **Monochrome (polos) versions** are for dark/navy backgrounds only
- **Full-color (warna) versions** are for white/light backgrounds
- **GATE logo** should have `rounded-lg` when used as an icon
- **Logo + company name** should be paired with appropriate spacing (`gap-2` to `gap-2.5`)
- **Alt text** is internationalized via i18n (`t.brandAltGate`, `t.brandAltGeotekindoPolos`, etc.)

---

## 6. Consistency Rules (Do / Don't)

### ✅ Do

1. **Use the two-tone primary palette** — Deep Navy `#00204A` for primary actions and headings, Teal `#0F9E8E` for secondary actions and accents. These are the only two "brand" colors.

2. **Use Tailwind's `slate` scale for neutrals** — All borders, backgrounds, and secondary text use the slate gray scale. Do not introduce gray, zinc, neutral, or stone scales.

3. **Use Plus Jakarta Sans for everything** — Including "monospace" text (which uses Plus Jakarta Sans with tabular-nums, not a real mono font). Do not introduce new font families.

4. **Use `font-bold` + `text-xs` for buttons** — This is the dominant button text style across the app.

5. **Use `rounded-xl` for cards and `rounded-lg` for buttons/inputs** — These are the most common radius values and create visual consistency.

6. **Use `shadow-xs` for subtle elevation** — Buttons, cards, and nav items all use `shadow-xs` as the default elevation.

7. **Use `tabular-nums` for all financial numbers** — Amounts, voucher numbers, and IDs should use `font-mono` (which provides tabular numerals) to ensure proper alignment.

8. **Follow the mobile-first responsive pattern** — Design for compact mobile first, then use `sm:` for tablet/desktop adjustments. `sm:` is the primary breakpoint.

9. **Reuse existing components** — `EditTransactionModal`, `PettyCashVoucherCard`, `ApprovalLogModal`, `ChangePasswordModal`, etc. are the building blocks. New features should compose from these rather than building from scratch.

10. **Use teal for focus states** — Form inputs consistently use `focus:border-[#0F9E8E]` (or `focus:border-teal-600`) for focus rings.

### ❌ Don't

1. **Don't introduce new hex color values** — If a color isn't in the existing palette, find the closest match from the established set. The app already uses ~25 unique hex values plus the full slate scale — adding more creates inconsistency.

2. **Don't introduce new font families** — Plus Jakarta Sans is the only font. No Inter, no Poppins, no Roboto, no system-ui as primary.

3. **Don't add heavy UI libraries** — The app uses Tailwind CSS + lucide-react icons + motion (for animations). No MUI, no Ant Design, no Chakra, no Headless UI. All components are custom-built with Tailwind utilities.

4. **Don't use `text-base` or larger for body text** — The app is designed for dense financial data. `text-xs` is the primary body text size, `text-sm` for subheadings. Larger sizes are reserved for headings and KPI numbers only.

5. **Don't use `shadow-lg` or heavier for everyday elements** — The visual style is subtle and flat. Heavy shadows are reserved for modals (`shadow-2xl`) and toasts (`shadow-lg`).

6. **Don't break the sidebar + header + main layout pattern** — All main views fit within this structure. New views should be added as content within the main area, not as separate page layouts.

7. **Don't use different border-radius for the same element type** — Buttons = `rounded-lg`, cards = `rounded-xl`, modals = `rounded-2xl`, badges = `rounded-full` or `rounded-lg`.

8. **Don't use rose/red for anything other than errors and destructive actions** — The semantic color roles are strict: success=green/emerald, warning=amber, danger=rose/red, info=blue.

9. **Don't add new logo files without corresponding BrandLogos components** — All brand assets should be accessible via the `BrandLogos.tsx` component library with proper alt text and sizing props.

10. **Don't bypass the i18n system for UI text** — All user-visible text goes through `useLanguage()` / `t()` from `src/utils/i18n.tsx`. Hardcoded English/Indonesian text in components is a consistency debt.

---

## Appendix A: Technical Stack Reference

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | React | v19.0.1 |
| Language | TypeScript | v7.0.2 |
| Build tool | Vite | v8.3.0 |
| CSS | Tailwind CSS | v4.3.3 (with `@tailwindcss/vite` plugin) |
| Icons | lucide-react | v0.546.0 |
| Animations | motion | v12.23.24 |
| PDF | jsPDF | v4.2.1 |
| QR Codes | qrcode | v1.5.4 |
| Backend | Google Apps Script | (webhook.gs) |
| Storage | Google Sheets | (via Apps Script webhook) |
| Auth | Custom (SHA-256 hashed, server-side) | — |
| Realtime | Firestore (session sync) | v12.19.0 |

---

## Appendix B: Source File Index

All claims in this document can be verified against the following source files:

| Area | Primary Source Files |
|------|---------------------|
| Base styles / fonts | `src/index.css`, `index.html` |
| Build config | `vite.config.ts`, `package.json` |
| App layout | `src/App.tsx` (lines ~3160-3400) |
| Primary colors (navy + teal) | `src/App.tsx`, all components (inline arbitrary values) |
| Project accent colors | `src/services/projectService.ts` (line 102) |
| Logo data | `src/constants/logoData.ts` |
| Logo components | `src/components/BrandLogos.tsx` |
| Number styling | `src/index.css` (lines 36-47) |
| Scrollbar styling | `src/index.css` (lines 50-58) |
| i18n / UI text | `src/utils/i18n.tsx` |
| All components | `src/components/*.tsx` (26 files) |

---

*Document generated from source code at commit `acfe845b063ae032dd8f3c447886c82f709c1749` (v3.17.8).*
