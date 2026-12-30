import fs from 'fs';
import path from 'path';
import * as si from 'simple-icons';
import {
  BANK_INSTITUTIONS,
  getBankInstitutionById,
  getBankInstitutionByCode,
  getLogoCoverageReport,
} from '../src/lib/bankLogoRegistry.ts';
import { COUNTRY_CONFIGS, getCountryConfig } from '../src/lib/commerceConfig.ts';
import { getPaymentProvidersForCountry } from '../src/lib/paymentRegistry.ts';

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail: string) {
  if (ok) {
    passed += 1;
    console.log(`PASS | ${name} — ${detail}`);
  } else {
    failed += 1;
    console.error(`FAIL | ${name} — ${detail}`);
  }
}

// 1. Unique institution IDs
const idSet = new Set<string>();
const dupIds: string[] = [];
for (const inst of BANK_INSTITUTIONS) {
  if (idSet.has(inst.id)) dupIds.push(inst.id);
  idSet.add(inst.id);
}
check('unique_institution_ids', dupIds.length === 0, `total=${BANK_INSTITUTIONS.length}, duplicates=${dupIds.length}`);

// 2. Verify every simple_icon slug exists in simple-icons
const siBySlug = new Map(
  Object.values(si)
    .filter((x): x is si.SimpleIcon => Boolean(x && typeof x === 'object' && 'slug' in x))
    .map((x) => [x.slug, x]),
);
const missingSlugs: string[] = [];
for (const inst of BANK_INSTITUTIONS) {
  if (inst.asset.type === 'simple_icon' && !siBySlug.has(inst.asset.slug)) {
    missingSlugs.push(`${inst.id}:${inst.asset.slug}`);
  }
}
check('simple_icons_slugs_valid', missingSlugs.length === 0, missingSlugs.length === 0 ? 'all verified' : missingSlugs.join(','));

// 3. Verify every local asset file exists, is non-empty, valid SVG/raster, and never duplicated across different banks
const publicRoot = path.resolve('public');
const missingFiles: string[] = [];
const invalidFiles: string[] = [];
const seenSrcByBank = new Map<string, string>();
const dupAssetMappings: string[] = [];
const manifest = JSON.parse(fs.readFileSync(path.resolve('src/data/bankLogoAssets.json'), 'utf8')) as Record<string, { src: string }>;

for (const inst of BANK_INSTITUTIONS) {
  if (inst.asset.type === 'local_svg' || inst.asset.type === 'local_png') {
    const absPath = path.join(publicRoot, inst.asset.src.replace(/^\/+/, ''));
    if (!fs.existsSync(absPath)) {
      missingFiles.push(`${inst.id}:${inst.asset.src}`);
      continue;
    }
    const buf = fs.readFileSync(absPath);
    if (buf.length < 100) {
      invalidFiles.push(`${inst.id}:too-small(${buf.length}B)`);
    } else if (inst.asset.type === 'local_svg') {
      const txt = buf.toString('utf8');
      if (!/<svg[\s>]/i.test(txt)) invalidFiles.push(`${inst.id}:invalid-svg`);
    }
    const prev = seenSrcByBank.get(inst.asset.src);
    if (prev && prev !== inst.id) {
      dupAssetMappings.push(`${inst.asset.src} shared by ${prev} & ${inst.id}`);
    }
    seenSrcByBank.set(inst.asset.src, inst.id);
    if (!manifest[inst.id] || manifest[inst.id]!.src !== inst.asset.src) {
      invalidFiles.push(`${inst.id}:missing-in-manifest`);
    }
  }
}
check('local_assets_exist', missingFiles.length === 0, missingFiles.length === 0 ? `${seenSrcByBank.size} files present` : missingFiles.join(','));
check('local_assets_valid_and_manifested', invalidFiles.length === 0, invalidFiles.length === 0 ? 'all valid' : invalidFiles.join(','));
check('no_duplicate_bank_asset_files', dupAssetMappings.length === 0, dupAssetMappings.length === 0 ? '1:1 unique mapping' : dupAssetMappings.join('; '));

// 4. Verify every BankEntry in COUNTRY_CONFIGS resolves to the SAME country (no cross-country / wrong-bank mappings)
const wrongBankMappings: string[] = [];
for (const cfg of Object.values(COUNTRY_CONFIGS)) {
  for (const bank of cfg.banks) {
    const inst = bank.institutionId
      ? getBankInstitutionById(bank.institutionId)
      : getBankInstitutionByCode(cfg.code, bank.code);
    if (!inst) {
      wrongBankMappings.push(`${cfg.code}:${bank.code} unresolved`);
      continue;
    }
    if (inst.countryCode !== cfg.code && inst.countryCode !== 'GLOBAL') {
      wrongBankMappings.push(`${cfg.code}:${bank.code} -> ${inst.id} (${inst.countryCode})`);
    }
    if (inst.code.toUpperCase() !== bank.code.toUpperCase()) {
      wrongBankMappings.push(`${cfg.code}:${bank.code} code mismatch -> ${inst.code}`);
    }
  }
}
check('country_configs_exact_mapping', wrongBankMappings.length === 0, wrongBankMappings.length === 0 ? 'all countries exact' : wrongBankMappings.join('; '));

// 5. Verify multi-country provider directories return individual mapped institutions (not bundled aliases)
const testCountries = ['PK', 'IN', 'US', 'GB', 'AE', 'SA', 'DE', 'FR', 'CA', 'AU', 'JP', 'SG', 'MY', 'ID', 'BR', 'TR', 'ZA', 'CH', 'NL', 'ES', 'IT', 'SE', 'NO', 'KR', 'MX', 'EG', 'NG', 'QA', 'KW', 'PL', 'NZ'];
const badCountries: string[] = [];
for (const cc of testCountries) {
  const providers = getPaymentProvidersForCountry(cc);
  const cfg = getCountryConfig(cc);
  if (providers.length === 0 || cfg.banks.length === 0) {
    badCountries.push(`${cc}:empty`);
  }
  const banksOnly = providers.filter((p) => p.entityType === 'traditional_bank' || p.entityType === 'digital_bank');
  if (banksOnly.some((b) => b.name.includes(' / ') && /barclays|hsbc|chase|rbc|td|commbank|anz|mufg|smbc|dbs|ocbc|bca|mandiri|deutsche/i.test(b.name))) {
    badCountries.push(`${cc}:bundled-bank-detected`);
  }
}
check('multi_country_unbundled', badCountries.length === 0, `checked=${testCountries.length} countries`);

// 6. Print honest global coverage report
const report = getLogoCoverageReport();
console.log(`\nGLOBAL LOGO COVERAGE REPORT (HONEST):`);
console.log(`- Countries with individual registries: ${report.countriesCovered} (+ GLOBAL networks/processors)`);
console.log(`- Total institutions registered: ${report.totalInstitutions}`);
console.log(`- Verified official logos: ${report.verifiedCount} (${report.verifiedPercent}%)`);
console.log(`- Pending brand-portal authorization: ${report.pendingCount}`);
console.log('\nPer-country breakdown:');
for (const c of report.byCountry) {
  console.log(`  ${c.countryCode.padEnd(7)} | verified=${String(c.verified).padStart(2)} / ${String(c.total).padStart(2)} (${String(c.coveragePercent).padStart(3)}%) | pending=${c.pending}`);
}
console.log(`\nAUDIT SUMMARY: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
