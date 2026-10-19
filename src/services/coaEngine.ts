// COA Auto-Mapping Engine and Suggestion Rules directly ported from 03_Laporan.gs & 02_Transaksi.gs

export const CATEGORIES = [
  '1. Materials & Freight',
  '2. Heavy Machinery & Spare Parts',
  '3. Fuel & Lubricants',
  '4. Meals & Staff Welfare',
  '5. Site Vehicle Operations',
  '6. PPE & Small Hand Tools',
  '7. Site Office & Utilities',
  '8. Subcontractors & Testing',
  '9. Permits, Taxes & Bank Fees'
];

export const DESC_SUGGEST_TEMPLATES: Record<string, string[]> = {
  '1': [
    'Procurement of 50 sacks Portland cement for site foundation',
    'Steel rebar & threaded rod supply for bore piling',
    'Sand and gravel delivery freight for site pad',
    'Auxiliary construction materials and hardware accessories'
  ],
  '2': [
    'Excavator hydraulic seal kit & alternator replacement',
    'Heavy machinery monthly rental fee — CAT Excavator',
    'Crawler drilling rig spare parts and replacement hoses',
    'Engine maintenance & filter overhaul for site machinery'
  ],
  '3': [
    'Diesel fuel 200 Liters for site generator (Genset)',
    'Hydraulic oil ISO VG 68 1 drum for drilling rig',
    'Engine lubricant oil & heavy duty grease replenishment',
    'Solar fuel top-up for on-site heavy equipment'
  ],
  '4': [
    'Catering & staff lunch boxes for site engineering team',
    'Refill 20 gallons drinking water for site camp',
    'Meeting consumption & welfare supplies for project crew',
    'First aid kit, emergency medicines & staff health supplies'
  ],
  '5': [
    'Operational vehicle refuel (Pertamax/Dexlite) — Site Car',
    'Highway toll card top-up (e-Toll) for site logistical mobilization',
    'Vehicle periodic service, oil change, and tire inspection',
    'Online transport and site mobility reimbursements (Grab/Taxi)'
  ],
  '6': [
    'Safety shoes, hard hats & high-visibility vests for workers',
    'Heavy-duty cotton work gloves & N95 protective dust masks',
    'Measuring tape (50m), claw hammer, utility cutter & tool kit',
    'Full body safety harness & fall protection equipment'
  ],
  '7': [
    'Site office prepaid electricity token (PLN Token)',
    'Monthly high-speed 4G/Wi-Fi internet data package for site office',
    'Office stationary, A4 copy paper & printer ink cartridges',
    'Cleaning supplies, trash bags & site sanitation maintenance'
  ],
  '8': [
    'Subcontractor progress billing payment — Civil Works Phase 1',
    'Geotechnical soil investigation & boring test laboratory fees',
    'Equipment calibration & third-party inspection testing',
    'Specialist welding contractor services for steel frame'
  ],
  '9': [
    'Bank transfer administration fee and virtual account charge',
    'Site local environmental & community coordination permit',
    'Document stamp duty (Materai 10,000) for official contract',
    'Petty cash rounding & banking financial services fee'
  ]
};

export const SEED_COA_RULES = [
  { coa: '540101 +  IN-2-04 Daily necessities 日用品', kw: ['water supply', 'refill galoons', 'clean water', 'daily necessities'], cat: '4. Meals & Staff Welfare' },
  { coa: '540101 +  IN-2-09 labour protection appliance 劳保用品', kw: ['safety line'], cat: '6. PPE & Small Hand Tools' },
  { coa: '540101 +  IN-2-10 Small Tools小型工具', kw: ['measuring tape', 'cutter', 'screwdriver', 'hammer', 'pliers'], cat: '6. PPE & Small Hand Tools' },
  { coa: '540101 +  IN-2-11-0001 Hydraulic Oil 液压油', kw: ['hydraulic oil'], cat: '3. Fuel & Lubricants' },
  { coa: '540101 +  IN-2-11-0006 Grease', kw: ['grease', 'rust cleaner'], cat: '3. Fuel & Lubricants' },
  { coa: '540101 +  IN-2-18 cement水泥', kw: ['cement', 'semen', 'sack cement'], cat: '1. Materials & Freight' },
  { coa: '540101 +  IN-2-17 sand沙子', kw: ['sand', 'pasir', 'rit sand'], cat: '1. Materials & Freight' },
  { coa: '54010201 Cost-Fuel and Power-Diesel', kw: ['diesel for generator', 'genset', 'solar genset'], cat: '3. Fuel & Lubricants' },
  { coa: '5401070402 Cost-G&A-Vehicle Expenses-Gasoline', kw: ['fuel', 'bensin', 'pertalite', 'dexlite', 'refuel'], cat: '5. Site Vehicle Operations' },
  { coa: '5401070403 Cost-G&A-Vehicle Expenses-Toll Road', kw: ['toll', 'tol', 'jasamarga'], cat: '5. Site Vehicle Operations' },
  { coa: '5401070404 Cost-G&A-Vehicle Expenses-Parking', kw: ['parkir', 'parking', 'parkee'], cat: '5. Site Vehicle Operations' },
  { coa: '5401070106 Cost-G&A-Personal Protective Products', kw: ['safety shoes', 'safety helmet', 'vest', 'rompi', 'ppe', 'gloves', 'masker'], cat: '6. PPE & Small Hand Tools' },
  { coa: '5401070101 Cost-G&A-Office Supplies&Maintenance', kw: ['atk', 'cutter', 'toner', 'cartridge', 'kertas', 'tissue', 'cleaner'], cat: '7. Site Office & Utilities' },
  { coa: '54010705 Cost-G&A-Internet/Telephone', kw: ['wifi', 'internet', 'pulsa', 'orbit', 'pln', 'listrik'], cat: '7. Site Office & Utilities' },
  { coa: '5401070303 Cost-G&A-Travelling Expenses-Meal', kw: ['meal', 'makan', 'food', 'beras', 'rice', 'lunch', 'dinner'], cat: '4. Meals & Staff Welfare' },
  { coa: '660303 Financial Expenses-Bank Service Charge/Rounding', kw: ['bank', 'admin', 'charge', 'rounding', 'transfer fee'], cat: '9. Permits, Taxes & Bank Fees' }
];

export function mapCategoryToCoa(category: string, description: string): string {
  const descLower = description.toLowerCase();
  for (const rule of SEED_COA_RULES) {
    if (rule.cat === category) {
      if (rule.kw.some(k => descLower.includes(k))) {
        return rule.coa;
      }
    }
  }
  // Default based on category number
  const num = category.trim().charAt(0);
  switch (num) {
    case '1': return '540101 + IN-2-15 Auxiliary Material辅材';
    case '2': return '54010301 Cost-Machinery-Rental Expenses';
    case '3': return '54010201 Cost-Fuel and Power-Diesel';
    case '4': return '5401070303 Cost-G&A-Travelling Expenses-Meal';
    case '5': return '5401070402 Cost-G&A-Vehicle Expenses-Gasoline';
    case '6': return '5401070106 Cost-G&A-Personal Protective Products';
    case '7': return '5401070101 Cost-G&A-Office Supplies&Maintenance';
    case '8': return '54010502 Cost-Subcontractors-Contract';
    case '9': return '660303 Financial Expenses-Bank Service Charge/Rounding';
    default: return 'PENDING_AI_MAPPING';
  }
}

/**
 * Normalizes any category string, description, or COA cost code into the official 9 standard GEOTEKINDO categories.
 * Handles legacy mismatched category names, category numbers (1-9), COA codes, English, Indonesian, and Chinese terms.
 */
export function normalizeToStandardCategory(rawCat?: string, rawDesc = '', rawCostCode = ''): string {
  const cUpper = (rawCat || '').trim().toUpperCase();
  const dUpper = (rawDesc || '').trim().toUpperCase();
  const codeUpper = (rawCostCode || '').trim().toUpperCase();

  // 1. Direct match with official 9 standard CATEGORIES
  // Note: If rawCat is "6. PPE & Small Hand Tools", verify whether the description/code contradicts it (e.g. meals, fuel, office, etc.)
  // because earlier bug in sheet import defaulted missing categories to 6. PPE.
  const isPpeCat = cUpper === '6. PPE & SMALL HAND TOOLS' || cUpper.startsWith('6.') || cUpper.startsWith('6 ') || cUpper === '6';
  const hasPpeKeywords =
    dUpper.includes('PPE') ||
    dUpper.includes('APD') ||
    dUpper.includes('HELM') ||
    dUpper.includes('SAFETY') ||
    dUpper.includes('ROMPI') ||
    dUpper.includes('VEST') ||
    dUpper.includes('SEPATU') ||
    dUpper.includes('BOOTS') ||
    dUpper.includes('GLOVES') ||
    dUpper.includes('SARUNG TANGAN') ||
    dUpper.includes('MASKER') ||
    dUpper.includes('HARNESS') ||
    dUpper.includes('HAND TOOL') ||
    dUpper.includes('HAND TOOLS') ||
    dUpper.includes('PERKAKAS') ||
    dUpper.includes('PALU') ||
    dUpper.includes('CUTTER') ||
    dUpper.includes('METERAN') ||
    dUpper.includes('OBENG') ||
    dUpper.includes('TANG') ||
    dUpper.includes('BOR') ||
    dUpper.includes('GERINDA') ||
    dUpper.includes('GERGAJI') ||
    dUpper.includes('SMALL TOOLS') ||
    dUpper.includes('LABOUR PROTECTION') ||
    dUpper.includes('劳保') ||
    dUpper.includes('工具') ||
    codeUpper.includes('5401070106') ||
    codeUpper.includes('IN-2-09') ||
    codeUpper.includes('IN-2-10');

  // If rawCat claims to be Category 6, but description or costCode indicates another category, do NOT blindly return 6!
  if (!isPpeCat) {
    const exact = CATEGORIES.find(c => c.toUpperCase() === cUpper);
    if (exact) return exact;
  } else if (hasPpeKeywords) {
    return '6. PPE & Small Hand Tools';
  }

  // 2. Direct match with standard category prefixes (e.g. "1.", "2.", "3.", etc.) or category name substrings
  if (cUpper.includes('MEAL') || cUpper.includes('WELFARE') || cUpper.includes('KONSUMSI') || cUpper.includes('MAKANAN')) {
    return '4. Meals & Staff Welfare';
  }
  if (cUpper.includes('FUEL') || cUpper.includes('LUBRICANT') || cUpper.includes('SOLAR') || cUpper.includes('BBM GENSET') || cUpper.includes('GAS & OIL')) {
    return '3. Fuel & Lubricants';
  }
  if (cUpper.includes('MACHINERY') || cUpper.includes('EXCAVATOR') || cUpper.includes('ALAT BERAT') || cUpper.includes('SPARE PART') || cUpper.includes('SPAREPART')) {
    return '2. Heavy Machinery & Spare Parts';
  }
  if (cUpper.includes('MATERIAL') || cUpper.includes('FREIGHT') || cUpper.includes('SEMEN') || cUpper.includes('PASIR') || cUpper.includes('ONGKIR')) {
    return '1. Materials & Freight';
  }
  if (cUpper.includes('VEHICLE') || cUpper.includes('KENDARAAN') || cUpper.includes('MOBIL') || cUpper.includes('BENSIN') || cUpper.includes('TOL') || cUpper.includes('PARKIR')) {
    return '5. Site Vehicle Operations';
  }
  if (cUpper.includes('PPE') || cUpper.includes('APD') || cUpper.includes('SAFETY') || cUpper.includes('HAND TOOLS') || cUpper.includes('SMALL TOOLS')) {
    if (hasPpeKeywords || (!dUpper && !codeUpper)) {
      return '6. PPE & Small Hand Tools';
    }
  }
  if (cUpper.includes('OFFICE') || cUpper.includes('KANTOR') || cUpper.includes('ATK') || cUpper.includes('UTILITIES') || cUpper.includes('INTERNET') || cUpper.includes('LISTRIK')) {
    return '7. Site Office & Utilities';
  }
  if (cUpper.includes('SUBCON') || cUpper.includes('SUBCONTRACTOR') || cUpper.includes('SUBKONTRAKTOR') || cUpper.includes('TESTING') || cUpper.includes('SONDIR') || cUpper.includes('BORONGAN')) {
    return '8. Subcontractors & Testing';
  }
  if (cUpper.includes('PERMIT') || cUpper.includes('TAX') || cUpper.includes('PAJAK') || cUpper.includes('BANK') || cUpper.includes('MATERAI') || cUpper.includes('RETRIBUSI')) {
    return '9. Permits, Taxes & Bank Fees';
  }

  for (let n = 1; n <= 9; n++) {
    // If it's Category 6 without PPE keywords, skip direct prefix match to allow keyword re-classification below
    if (n === 6 && isPpeCat && !hasPpeKeywords && (dUpper.length > 0 || codeUpper.length > 0)) {
      continue;
    }

    const standardCat = CATEGORIES[n - 1];
    if (
      cUpper === standardCat.toUpperCase() ||
      cUpper.startsWith(`${n}.`) ||
      cUpper.startsWith(`${n} `) ||
      cUpper.startsWith(`${n}-`) ||
      cUpper.startsWith(`CAT ${n}`) ||
      cUpper.startsWith(`CATEGORY ${n}`) ||
      cUpper.startsWith(`POS ${n}`) ||
      cUpper.startsWith(`KATEGORI ${n}`) ||
      cUpper.startsWith(`(${n})`) ||
      cUpper.startsWith(`[${n}]`) ||
      cUpper === `${n}`
    ) {
      // Check if this was a legacy mismatched category number from earlier versions:
      // In legacy: "1. Fuel, Gas & Oil" -> maps to 3
      if (n === 1 && (cUpper.includes('FUEL') || cUpper.includes('GAS') || cUpper.includes('OIL') || cUpper.includes('BBM') || cUpper.includes('SOLAR'))) {
        return '3. Fuel & Lubricants';
      }
      // In legacy: "4. Consumables & Supplies" -> maps to 1
      if (n === 4 && (cUpper.includes('CONSUMABLE') || cUpper.includes('SUPPLIES') || cUpper.includes('HABIS PAKAI'))) {
        return '1. Materials & Freight';
      }
      // Category 4: "4. Meal & Staff Welfare" or "4. Meals & Staff Welfare"
      if (n === 4) {
        return '4. Meals & Staff Welfare';
      }
      // In legacy: "5. Equipment Repair" -> maps to 2
      if (n === 5 && (cUpper.includes('REPAIR') || cUpper.includes('MAINTENANCE') || cUpper.includes('SERVIS') || cUpper.includes('SPARE'))) {
        return '2. Heavy Machinery & Spare Parts';
      }
      // In legacy: "7. Delivery & Freight" -> maps to 1
      if (n === 7 && (cUpper.includes('DELIVERY') || cUpper.includes('FREIGHT') || cUpper.includes('ONGKIR') || cUpper.includes('EKSPEDISI'))) {
        return '1. Materials & Freight';
      }
      // In legacy: "8. Communication & Trash" -> maps to 7
      if (n === 8 && (cUpper.includes('COMMUNICATION') || cUpper.includes('TRASH') || cUpper.includes('SAMPAH') || cUpper.includes('PULSA'))) {
        return '7. Site Office & Utilities';
      }
      return standardCat;
    }
  }

  // 3. Match from COA Code in rawCostCode or inside rawCat/rawDesc
  const fullCodeTarget = `${codeUpper} ${cUpper}`;
  if (fullCodeTarget.includes('540101') && (fullCodeTarget.includes('IN-2-18') || fullCodeTarget.includes('IN-2-17') || fullCodeTarget.includes('IN-2-15'))) {
    return '1. Materials & Freight';
  }
  if (fullCodeTarget.includes('54010301') || fullCodeTarget.includes('IN-2-01') || fullCodeTarget.includes('MACHINERY-RENTAL')) {
    return '2. Heavy Machinery & Spare Parts';
  }
  if (fullCodeTarget.includes('54010201') || fullCodeTarget.includes('IN-2-11') || fullCodeTarget.includes('FUEL AND POWER')) {
    return '3. Fuel & Lubricants';
  }
  if (fullCodeTarget.includes('5401070303') || fullCodeTarget.includes('IN-2-04') || fullCodeTarget.includes('TRAVELLING EXPENSES-MEAL')) {
    return '4. Meals & Staff Welfare';
  }
  if (fullCodeTarget.includes('5401070402') || fullCodeTarget.includes('5401070403') || fullCodeTarget.includes('5401070404') || fullCodeTarget.includes('VEHICLE EXPENSES')) {
    return '5. Site Vehicle Operations';
  }
  if (fullCodeTarget.includes('5401070106') || fullCodeTarget.includes('IN-2-09') || fullCodeTarget.includes('IN-2-10') || fullCodeTarget.includes('LABOUR PROTECTION') || fullCodeTarget.includes('SMALL TOOLS')) {
    return '6. PPE & Small Hand Tools';
  }
  if (fullCodeTarget.includes('5401070101') || fullCodeTarget.includes('54010705') || fullCodeTarget.includes('OFFICE SUPPLIES') || fullCodeTarget.includes('INTERNET/TELEPHONE')) {
    return '7. Site Office & Utilities';
  }
  if (fullCodeTarget.includes('54010502') || fullCodeTarget.includes('SUBCONTRACTORS-CONTRACT')) {
    return '8. Subcontractors & Testing';
  }
  if (fullCodeTarget.includes('660303') || fullCodeTarget.includes('BANK SERVICE CHARGE')) {
    return '9. Permits, Taxes & Bank Fees';
  }

  // 4. Combined keyword matching across category text, description, and cost code
  const combined = `${cUpper} ${dUpper} ${codeUpper}`;

  // 1. Materials & Freight
  if (
    combined.includes('MATERIAL') ||
    combined.includes('CEMENT') ||
    combined.includes('SEMEN') ||
    combined.includes('PASIR') ||
    combined.includes('SAND') ||
    combined.includes('BESI') ||
    combined.includes('STEEL') ||
    combined.includes('REBAR') ||
    combined.includes('FREIGHT') ||
    combined.includes('ONGKIR') ||
    combined.includes('EKSPEDISI') ||
    combined.includes('DELIVERY') ||
    combined.includes('CARGO') ||
    combined.includes('CONSUMABLE') ||
    combined.includes('JOB SUPPLIES') ||
    combined.includes('BARANG HABIS PAKAI') ||
    combined.includes('KAWAT') ||
    combined.includes('BATU') ||
    combined.includes('BATA') ||
    combined.includes('PIPA') ||
    combined.includes('KAYU') ||
    combined.includes('BAUT') ||
    combined.includes('MUR') ||
    combined.includes('AUXILIARY') ||
    combined.includes('水泥') ||
    combined.includes('沙子') ||
    combined.includes('辅材') ||
    combined.includes('材料') ||
    combined.includes('运费') ||
    combined.includes('钢材')
  ) {
    return '1. Materials & Freight';
  }

  // 2. Heavy Machinery & Spare Parts
  if (
    combined.includes('MACHINERY') ||
    combined.includes('EXCAVATOR') ||
    combined.includes('SPAREPART') ||
    combined.includes('SPARE PART') ||
    combined.includes('SPARE') ||
    combined.includes('SEWA ALAT') ||
    combined.includes('SEWA MESIN') ||
    combined.includes('ALAT BERAT') ||
    combined.includes('CRANE') ||
    combined.includes('DRILLING RIG') ||
    combined.includes('HOSE') ||
    combined.includes('BEARING') ||
    combined.includes('FILTER SOLAR') ||
    combined.includes('FILTER OLI') ||
    combined.includes('ALTERNATOR') ||
    combined.includes('BUCKET') ||
    combined.includes('TRACK LINK') ||
    combined.includes('TOOTH') ||
    combined.includes('HYDRAULIC') ||
    combined.includes('EQUIPMENT REPAIR') ||
    combined.includes('PERBAIKAN ALAT') ||
    combined.includes('SERVIS ALAT') ||
    combined.includes('SERVIS MESIN') ||
    combined.includes('OVERHAUL') ||
    combined.includes('机械') ||
    combined.includes('配件') ||
    combined.includes('维修') ||
    combined.includes('挖机') ||
    combined.includes('挖掘机') ||
    combined.includes('钻机')
  ) {
    return '2. Heavy Machinery & Spare Parts';
  }

  // 3. Fuel & Lubricants
  if (
    combined.includes('FUEL') ||
    combined.includes('LUBRICANT') ||
    combined.includes('LUBRICANTS') ||
    combined.includes('SOLAR') ||
    combined.includes('DIESEL') ||
    combined.includes('GENSET') ||
    combined.includes('BBM GENSET') ||
    combined.includes('BBM ALAT') ||
    combined.includes('OLI') ||
    combined.includes('GREASE') ||
    combined.includes('PELUMAS') ||
    combined.includes('HYDRAULIC OIL') ||
    combined.includes('MEDITRAN') ||
    combined.includes('MINYAK') ||
    combined.includes('GAS & OIL') ||
    combined.includes('BBM & OLI') ||
    combined.includes('柴油') ||
    combined.includes('发电机') ||
    combined.includes('燃油') ||
    combined.includes('机油') ||
    combined.includes('液压油') ||
    combined.includes('黄油') ||
    combined.includes('润滑')
  ) {
    return '3. Fuel & Lubricants';
  }

  // 4. Meals & Staff Welfare
  if (
    combined.includes('MEAL') ||
    combined.includes('MEALS') ||
    combined.includes('MAKAN') ||
    combined.includes('KONSUMSI') ||
    combined.includes('CATERING') ||
    combined.includes('KATERING') ||
    combined.includes('WELFARE') ||
    combined.includes('AIR MINUM') ||
    combined.includes('GALON') ||
    combined.includes('AQUA') ||
    combined.includes('LE MINERALE') ||
    combined.includes('SNACK') ||
    combined.includes('FOOD') ||
    combined.includes('BERAS') ||
    combined.includes('RICE') ||
    combined.includes('LEMBUR') ||
    combined.includes('OBAT') ||
    combined.includes('P3K') ||
    combined.includes('MEDICINE') ||
    combined.includes('VITAMIN') ||
    combined.includes('DAILY NECESSITIES') ||
    combined.includes('餐饮') ||
    combined.includes('伙食') ||
    combined.includes('米') ||
    combined.includes('水') ||
    combined.includes('日常用品') ||
    combined.includes('药') ||
    combined.includes('食堂')
  ) {
    return '4. Meals & Staff Welfare';
  }

  // 5. Site Vehicle Operations
  if (
    combined.includes('VEHICLE') ||
    combined.includes('MOBIL') ||
    combined.includes('MOTOR') ||
    combined.includes('BBM') ||
    combined.includes('BENSIN') ||
    combined.includes('PERTALITE') ||
    combined.includes('PERTAMAX') ||
    combined.includes('DEXLITE') ||
    combined.includes('SPBU') ||
    combined.includes('TOL') ||
    combined.includes('TOLL') ||
    combined.includes('E-TOLL') ||
    combined.includes('ETOLL') ||
    combined.includes('PARKIR') ||
    combined.includes('PARKING') ||
    combined.includes('GRAB') ||
    combined.includes('GOJEK') ||
    combined.includes('TAKSI') ||
    combined.includes('TAXI') ||
    combined.includes('TRANSPORT') ||
    combined.includes('SEWA MOBIL') ||
    combined.includes('RENTAL MOBIL') ||
    combined.includes('CUCI MOBIL') ||
    combined.includes('CAR WASH') ||
    combined.includes('车辆') ||
    combined.includes('加油') ||
    combined.includes('过路费') ||
    combined.includes('高速费') ||
    combined.includes('停车费') ||
    combined.includes('租车')
  ) {
    return '5. Site Vehicle Operations';
  }

  // 6. PPE & Small Hand Tools
  if (
    combined.includes('PPE') ||
    combined.includes('APD') ||
    combined.includes('HELM') ||
    combined.includes('SAFETY') ||
    combined.includes('HELMET') ||
    combined.includes('ROMPI') ||
    combined.includes('VEST') ||
    combined.includes('SEPATU') ||
    combined.includes('BOOTS') ||
    combined.includes('SAFETY SHOES') ||
    combined.includes('GLOVES') ||
    combined.includes('SARUNG TANGAN') ||
    combined.includes('MASKER') ||
    combined.includes('KACAMATA SAFETY') ||
    combined.includes('EAR PLUG') ||
    combined.includes('BODY HARNESS') ||
    combined.includes('HAND TOOL') ||
    combined.includes('HAND TOOLS') ||
    combined.includes('PERKAKAS') ||
    combined.includes('HAMMER') ||
    combined.includes('PALU') ||
    combined.includes('CUTTER') ||
    combined.includes('METERAN') ||
    combined.includes('MEASURING TAPE') ||
    combined.includes('OBENG') ||
    combined.includes('TANG') ||
    combined.includes('KUNCI') ||
    combined.includes('GERINDA') ||
    combined.includes('BOR') ||
    combined.includes('GERGAJI') ||
    combined.includes('LABOUR PROTECTION') ||
    combined.includes('SMALL TOOLS') ||
    combined.includes('劳保') ||
    combined.includes('劳保用品') ||
    combined.includes('安全帽') ||
    combined.includes('安全鞋') ||
    combined.includes('手套') ||
    combined.includes('工具') ||
    combined.includes('小型工具')
  ) {
    return '6. PPE & Small Hand Tools';
  }

  // 7. Site Office & Utilities
  if (
    combined.includes('OFFICE') ||
    combined.includes('SITE OFFICE') ||
    combined.includes('ATK') ||
    combined.includes('STATIONARY') ||
    combined.includes('KERTAS') ||
    combined.includes('HVS') ||
    combined.includes('TINTA') ||
    combined.includes('TONER') ||
    combined.includes('CARTRIDGE') ||
    combined.includes('PULPEN') ||
    combined.includes('SPIDOL') ||
    combined.includes('MAP') ||
    combined.includes('UTILITY') ||
    combined.includes('UTILITIES') ||
    combined.includes('LISTRIK') ||
    combined.includes('PLN') ||
    combined.includes('TOKEN') ||
    combined.includes('PULSA') ||
    combined.includes('INTERNET') ||
    combined.includes('WIFI') ||
    combined.includes('INDIHOME') ||
    combined.includes('ORBIT') ||
    combined.includes('KUOTA') ||
    combined.includes('PDAM') ||
    combined.includes('AIR BERSIH') ||
    combined.includes('SAMPAH') ||
    combined.includes('TRASH') ||
    combined.includes('CLEANING') ||
    combined.includes('SABUN') ||
    combined.includes('SAPU') ||
    combined.includes('PEL') ||
    combined.includes('办公') ||
    combined.includes('办公用品') ||
    combined.includes('电费') ||
    combined.includes('水费') ||
    combined.includes('网费') ||
    combined.includes('话费') ||
    combined.includes('保洁') ||
    combined.includes('纸') ||
    combined.includes('墨')
  ) {
    return '7. Site Office & Utilities';
  }

  // 8. Subcontractors & Testing
  if (
    combined.includes('SUBCON') ||
    combined.includes('SUBCONTRACTOR') ||
    combined.includes('SUBKONTRAKTOR') ||
    combined.includes('BORONGAN') ||
    combined.includes('MANDOR') ||
    combined.includes('TUKANG') ||
    combined.includes('JASA SUBKON') ||
    combined.includes('TERMIN') ||
    combined.includes('TESTING') ||
    combined.includes('UJI') ||
    combined.includes('LAB') ||
    combined.includes('SONDIR') ||
    combined.includes('BORING') ||
    combined.includes('UJI TEKAN') ||
    combined.includes('UJI TARIK') ||
    combined.includes('CALIBRATION') ||
    combined.includes('KALIBRASI') ||
    combined.includes('SURVEY') ||
    combined.includes('SOIL TEST') ||
    combined.includes('PENGETESAN') ||
    combined.includes('分包') ||
    combined.includes('检测') ||
    combined.includes('试验') ||
    combined.includes('勘测') ||
    combined.includes('钻探')
  ) {
    return '8. Subcontractors & Testing';
  }

  // 9. Permits, Taxes & Bank Fees
  if (
    combined.includes('PERMIT') ||
    combined.includes('PERIZINAN') ||
    combined.includes('IZIN') ||
    combined.includes('KOORDINASI') ||
    combined.includes('RETRIBUSI') ||
    combined.includes('TAX') ||
    combined.includes('TAXES') ||
    combined.includes('PAJAK') ||
    combined.includes('PPH') ||
    combined.includes('PPN') ||
    combined.includes('MATERAI') ||
    combined.includes('BEA') ||
    combined.includes('BANK') ||
    combined.includes('ADMIN BANK') ||
    combined.includes('TRANSFER') ||
    combined.includes('BIAYA ADMIN') ||
    combined.includes('PROVISI') ||
    combined.includes('CHARGE') ||
    combined.includes('FEE') ||
    combined.includes('ROUNDING') ||
    combined.includes('BUNGA') ||
    combined.includes('银行') ||
    combined.includes('手续费') ||
    combined.includes('税') ||
    combined.includes('签证') ||
    combined.includes('转账费')
  ) {
    return '9. Permits, Taxes & Bank Fees';
  }

  // Default fallback
  return '9. Permits, Taxes & Bank Fees';
}
