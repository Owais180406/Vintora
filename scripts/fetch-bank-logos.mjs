import fs from 'fs';
import path from 'path';

const OUT_DIR = path.resolve('public/assets/bank-logos');
const MANIFEST_PATH = path.resolve('src/data/bankLogoAssets.json');
const UA = 'VintoraBankLogoAudit/1.0 (contact: owaisahmed1842006@gmail.com)';

// Verified Wikimedia Commons filenames mapped strictly by stable institution ID.
// Every entry below was verified via Wikidata P154 or exact Commons file lookup.
const COMMONS_ASSETS = [
  // Pakistan
  { id: 'pk-hbl', file: 'Logo of Habib Bank.svg', website: 'https://www.hbl.com/' },
  { id: 'pk-meezan', file: 'Meezan Bank logo.png', website: 'https://www.meezanbank.com/' },
  { id: 'pk-ubl', file: 'United Bank Limited logo.svg', website: 'https://www.ubldirect.com/' },
  { id: 'pk-mcb', file: 'MCB Bank Limited logo (2026).svg', website: 'https://www.mcb.com.pk/' },
  { id: 'pk-abl', file: 'Allied Bank Limited logo (2022).png', website: 'https://www.abl.com/' },
  { id: 'pk-alfalah', file: 'Bank Alfalah Limited logo (2026).svg', website: 'https://www.bankalfalah.com/' },
  { id: 'pk-faysal', file: 'Faysal Bank Limited logo (2026).svg', website: 'https://www.faysalbank.com/' },
  { id: 'pk-scb', file: 'Standard Chartered (2021).svg', website: 'https://www.sc.com/pk/' },

  // India
  { id: 'in-sbi', file: 'State Bank of India.svg', website: 'https://sbi.co.in/' },
  { id: 'in-pnb', file: 'Punjab National Bank.svg', website: 'https://www.pnbindia.in/' },
  { id: 'in-bob', file: 'Bank of Baroda Logo since Dec 19.png', website: 'https://www.bankofbaroda.in/' },
  { id: 'in-upi', file: 'UPI logo.svg', website: 'https://www.npci.org.in/' },
  { id: 'in-bhim', file: 'BHIM SVG Logo.svg', website: 'https://www.bhimupi.org.in/' },

  // United States
  { id: 'us-citi', file: 'Citibank.svg', website: 'https://www.citi.com/' },
  { id: 'us-capitalone', file: 'Capital One logo.svg', website: 'https://www.capitalone.com/' },

  // United Kingdom
  { id: 'gb-lloyds', file: 'Lloyds Bank 1965 wordmark.svg', website: 'https://www.lloydsbank.com/' },
  { id: 'gb-natwest', file: 'Natwest 2014 logo.svg', website: 'https://www.natwest.com/' },

  // UAE
  { id: 'ae-adcb', file: 'Abu Dhabi Commercial Bank logo.svg', website: 'https://www.adcb.com/' },
  { id: 'ae-fab', file: 'First Abu Dhabi Bank Logo.svg', website: 'https://www.bankfab.com/' },
  { id: 'ae-mashreq', file: 'Mashreq-new-logo.png', website: 'https://www.mashreq.com/' },

  // Saudi Arabia
  { id: 'sa-alrajhi', file: 'Al Rajhi Bank Logo.svg', website: 'https://www.alrajhibank.com.sa/' },
  { id: 'sa-snb', file: 'Saudi National Bank Logo.svg', website: 'https://www.alahli.com/' },
  { id: 'sa-riyad', file: 'Riyad Bank logo.svg', website: 'https://www.riyadbank.com/' },
  { id: 'sa-alinma', file: 'Alinma Bank logo.svg', website: 'https://www.alinma.com/' },
  { id: 'sa-mada', file: 'Mada Logo.svg', website: 'https://www.mada.com.sa/' },

  // France
  { id: 'fr-bnp-paribas', file: 'BNP Paribas.svg', website: 'https://www.bnpparibas.fr/' },
  { id: 'fr-credit-agricole', file: 'Crédit Agricole 2020 logo.svg', website: 'https://www.credit-agricole.com/' },
  { id: 'fr-societe-generale', file: 'Logo-SG-Société-Générale.svg', website: 'https://www.societegenerale.com/' },

  // Canada
  { id: 'ca-rbc', file: 'RBC logo.jpg', website: 'https://www.rbc.com/' },
  { id: 'ca-td', file: 'Toronto-Dominion Bank logo.svg', website: 'https://www.td.com/' },
  { id: 'ca-scotiabank', file: 'Scotiabank logo.svg', website: 'https://www.scotiabank.com/' },
  { id: 'ca-bmo', file: 'BMO Logo.svg', website: 'https://www.bmo.com/' },

  // Australia
  { id: 'au-commbank', file: 'Commonwealth Bank Logo.svg', website: 'https://www.commbank.com.au/' },
  { id: 'au-anz', file: 'ANZ-Logo-2009.svg', website: 'https://www.anz.com.au/' },
  { id: 'au-westpac', file: 'Westpac logo.svg', website: 'https://www.westpac.com.au/' },

  // Japan
  { id: 'jp-mufg', file: 'Mitsubishi UFJ logo.svg', website: 'https://www.bk.mufg.jp/' },
  { id: 'jp-smbc', file: 'Smbc logo.svg', website: 'https://www.smbc.co.jp/' },
  { id: 'jp-mizuho', file: 'Mizuho bank logo.svg', website: 'https://www.mizuhobank.co.jp/' },

  // Singapore
  { id: 'sg-ocbc', file: 'OCBC Bank logo.png', website: 'https://www.ocbc.com/' },
  { id: 'sg-uob', file: 'UOB Logo (2022).svg', website: 'https://www.uobgroup.com/' },

  // Indonesia
  { id: 'id-bca', file: 'Bank Central Asia.svg', website: 'https://www.bca.co.id/' },
  { id: 'id-mandiri', file: 'Bank Mandiri logo 2016.svg', website: 'https://www.bankmandiri.co.id/' },
  { id: 'id-bri', file: 'BRI 2025 (with full name).svg', website: 'https://www.bri.co.id/' },
  { id: 'id-bni', file: 'Bank Negara Indonesia logo (2004).svg', website: 'https://www.bni.co.id/' },

  // Malaysia
  { id: 'my-cimb', file: 'CIMB Group Logo.svg', website: 'https://www.cimb.com/' },

  // Turkey
  { id: 'tr-isbank', file: 'Türkiye İş Bankası logo.svg', website: 'https://www.isbank.com.tr/' },
  { id: 'tr-akbank', file: 'Akbank logo 2025.svg', website: 'https://www.akbank.com/' },

  // South Africa
  { id: 'za-capitec', file: 'Capitec Bank logo.svg', website: 'https://www.capitecbank.co.za/' },
  { id: 'za-absa', file: 'Absa Logo.svg', website: 'https://www.absa.africa/' },

  // Europe & Global additional verified institutions
  { id: 'ch-ubs', file: 'UBS Logo.png', website: 'https://www.ubs.com/' },
  { id: 'nl-abn-amro', file: 'ABN AMRO logo.svg', website: 'https://www.abnamro.com/' },
  { id: 'es-santander', file: 'Banco Santander Logotipo.svg', website: 'https://www.santander.com/' },
  { id: 'es-bbva', file: 'BBVA logo 2025.svg', website: 'https://www.bbva.com/' },
  { id: 'it-unicredit', file: 'Unicredit logo.svg', website: 'https://www.unicreditgroup.eu/' },
  { id: 'it-intesa', file: 'Intesa Sanpaolo - logo (Italy, 2007-).svg', website: 'https://www.intesasanpaolo.com/' },
  { id: 'se-nordea', file: 'Nordea.svg', website: 'https://www.nordea.com/' },
  { id: 'se-swedbank', file: 'Swedbank wordmark.svg', website: 'https://www.swedbank.com/' },
  { id: 'no-dnb', file: 'DNB Logo.svg', website: 'https://www.dnb.no/' },
  { id: 'kr-kb', file: 'KB logo.svg', website: 'https://www.kbfng.com/' },
  { id: 'kr-shinhan', file: 'Shinhan Bank Logo (ENG).svg', website: 'https://www.shinhan.com/' },
  { id: 'mx-banamex', file: 'Banamex.svg', website: 'https://www.banamex.com/' },
  { id: 'br-itau', file: 'Banco Itaú logo.svg', website: 'https://www.itau.com.br/' },
  { id: 'br-bradesco', file: 'Banco Bradesco logo.svg', website: 'https://www.bradesco.com.br/' },
  { id: 'eg-nbe', file: 'National Bank of Egypt.svg', website: 'https://www.nbe.com.eg/' },
  { id: 'ng-gtbank', file: 'Logo GuarantyTrustBank.svg', website: 'https://www.gtbank.com/' },
  { id: 'ng-access', file: 'Accessbank1.png', website: 'https://www.accessbankplc.com/' },
  { id: 'qa-qnb', file: 'QNB Logo.svg', website: 'https://www.qnb.com/' },
  { id: 'kw-nbk', file: 'NBK.svg', website: 'https://www.nbk.com/' },
  { id: 'pl-pko', file: 'PKO BP logo 2026.svg', website: 'https://www.pkobp.pl/' },
  { id: 'nz-kiwibank', file: 'Kiwibank Logo.svg', website: 'https://www.kiwibank.co.nz/' },
  { id: 'nz-bnz', file: 'Bank of New Zealand 2008 new logo.svg', website: 'https://www.bnz.co.nz/' },
];

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });

function extFromMime(mime, file) {
  if (mime === 'image/svg+xml') return '.svg';
  if (mime === 'image/png') return '.png';
  if (mime === 'image/jpeg') return '.jpg';
  if (mime === 'image/webp') return '.webp';
  return path.extname(file).toLowerCase() || '.bin';
}

async function fetchAsset(entry) {
  const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent('File:' + entry.file)}&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=320&format=json`;
  const infoRes = await fetch(infoUrl, { headers: { 'User-Agent': UA } });
  if (!infoRes.ok) {
    return { ok: false, id: entry.id, reason: `meta HTTP ${infoRes.status}` };
  }
  const infoData = await infoRes.json();
  const page = Object.values(infoData?.query?.pages ?? {})[0];
  if (!page || page.missing !== undefined) {
    return { ok: false, id: entry.id, reason: 'missing on Commons' };
  }
  const ii = page.imageinfo?.[0];
  if (!ii) return { ok: false, id: entry.id, reason: 'no imageinfo' };

  const mime = ii.mime;
  // For SVG download original; for large raster PNG/JPG use 320px thumbnail to stay lightweight & crisp
  const isSvg = mime === 'image/svg+xml';
  const downloadUrl = isSvg ? ii.url : (ii.thumburl || ii.url);
  const ext = isSvg ? '.svg' : extFromMime(mime, entry.file);

  const binRes = await fetch(downloadUrl, { headers: { 'User-Agent': UA } });
  if (!binRes.ok) {
    return { ok: false, id: entry.id, reason: `download HTTP ${binRes.status}` };
  }
  const buf = Buffer.from(await binRes.arrayBuffer());
  if (buf.length < 100) {
    return { ok: false, id: entry.id, reason: `too small (${buf.length} bytes)` };
  }
  if (isSvg) {
    const text = buf.toString('utf8');
    if (!/<svg[\s>]/i.test(text)) {
      return { ok: false, id: entry.id, reason: 'invalid SVG content' };
    }
  }
  if (buf.length > 400_000) {
    return { ok: false, id: entry.id, reason: `too large (${buf.length} bytes)` };
  }

  const outFile = `${entry.id}${ext}`;
  fs.writeFileSync(path.join(OUT_DIR, outFile), buf);
  const license = (ii.extmetadata?.LicenseShortName?.value ?? 'Public domain / Wikimedia Commons')
    .replace(/<[^>]+>/g, '')
    .trim();

  return {
    ok: true,
    id: entry.id,
    record: {
      id: entry.id,
      src: `/assets/bank-logos/${outFile}`,
      type: isSvg ? 'local_svg' : 'local_png',
      mime,
      bytes: buf.length,
      commonsTitle: `File:${entry.file}`,
      sourceUrl: ii.descriptionurl || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(entry.file)}`,
      license,
      website: entry.website,
    },
  };
}

const manifest = {};
const failures = [];

for (let i = 0; i < COMMONS_ASSETS.length; i += 4) {
  const batch = COMMONS_ASSETS.slice(i, i + 4);
  const results = await Promise.all(batch.map((e) => fetchAsset(e).catch((err) => ({ ok: false, id: e.id, reason: err.message }))));
  for (const r of results) {
    if (r.ok) {
      manifest[r.id] = r.record;
      console.log(`OK   | ${r.id} -> ${r.record.src} (${r.record.bytes}B, ${r.record.license})`);
    } else {
      failures.push(r);
      console.log(`FAIL | ${r.id} -> ${r.reason}`);
    }
  }
  await new Promise((res) => setTimeout(res, 250));
}

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
console.log(`\nSUMMARY: ${Object.keys(manifest).length}/${COMMONS_ASSETS.length} downloaded, ${failures.length} failed.`);
