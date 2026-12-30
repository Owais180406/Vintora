import { useState } from 'react';
import {
  getBankInstitutionByCode,
  getBankInstitutionById,
  type BankInstitutionRecord,
} from '../lib/bankLogoRegistry.ts';
import { SIMPLE_ICON_MAP } from './BankLogoIconData.ts';

export type BankLogoSize = 'xs' | 'sm' | 'md' | 'lg';

interface BankLogoProps {
  institutionId?: string;
  countryCode?: string;
  code?: string;
  institution?: BankInstitutionRecord;
  labelFallback?: string;
  size?: BankLogoSize;
  className?: string;
}

const SIZE_CLASSES: Record<BankLogoSize, { plate: string; svg: string; text: string }> = {
  xs: { plate: 'h-6 w-10 px-1.5 py-0.5 rounded-[3px]', svg: 'h-4 max-w-full', text: 'text-[9px]' },
  sm: { plate: 'h-8 w-14 px-2 py-1 rounded-[4px]', svg: 'h-5 max-w-full', text: 'text-[10px]' },
  md: { plate: 'h-10 w-18 px-2.5 py-1.5 rounded-[5px]', svg: 'h-6 max-w-full', text: 'text-[11px]' },
  lg: { plate: 'h-12 w-24 px-3 py-2 rounded-[6px]', svg: 'h-8 max-w-full', text: 'text-xs' },
};

function deriveMonogram(label?: string): string {
  const cleaned = (label || '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim();
  if (!cleaned) return '—';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  return words[0]!.slice(0, 4).toUpperCase();
}

/**
 * Renders the authentic official logo of a bank or financial institution
 * using the centralized VINTORA registry:
 * - Preserves original brand proportions (`object-contain` / uniform SVG viewBox).
 * - Applies official clear-space padding on a contrast-safe light plate for both light & dark themes.
 * - Never substitutes a generic building icon or another bank's logo when official artwork is unavailable.
 */
export function BankLogo({
  institutionId,
  countryCode,
  code,
  institution,
  labelFallback,
  size = 'sm',
  className = '',
}: BankLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const record =
    institution ??
    getBankInstitutionById(institutionId) ??
    getBankInstitutionByCode(countryCode, code);

  const dims = SIZE_CLASSES[size];

  // 1. Official bundled vector mark (simple-icons, CC0)
  if (record && record.asset.type === 'simple_icon') {
    const icon = SIMPLE_ICON_MAP[record.asset.slug];
    if (icon) {
      return (
        <span
          className={`inline-flex items-center justify-center shrink-0 bg-white border border-[#DCD2C2] dark:border-[#C9A46B]/30 overflow-hidden ${dims.plate} ${className}`}
          title={`${record.name} — Verified brand mark`}
          data-institution-id={record.id}
          data-logo-status="verified_official"
        >
          <svg
            role="img"
            viewBox="0 0 24 24"
            aria-label={`${record.name} logo`}
            className={`${dims.svg} w-auto`}
            preserveAspectRatio="xMidYMid meet"
            fill={`#${record.asset.brandHex.replace('#', '')}`}
          >
            <path d={icon.path} />
          </svg>
        </span>
      );
    }
  }

  // 2. Verified local official SVG / PNG asset (Wikimedia Commons, locally served)
  if (
    record &&
    (record.asset.type === 'local_svg' || record.asset.type === 'local_png') &&
    !imgFailed
  ) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 bg-white border border-[#DCD2C2] dark:border-[#C9A46B]/30 overflow-hidden ${dims.plate} ${className}`}
        title={`${record.name} — Verified official logo`}
        data-institution-id={record.id}
        data-logo-status="verified_official"
      >
        <img
          src={record.asset.src}
          alt={`${record.name} official logo`}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="max-h-full max-w-full w-auto h-auto object-contain select-none"
        />
      </span>
    );
  }

  // 3. Honest monogram identifier when official artwork requires authorization (or fails to load).
  //    Never renders a generic bank icon or another bank's logo.
  const monogram =
    record && record.asset.type === 'unavailable'
      ? record.asset.monogram
      : deriveMonogram(record?.code ?? code ?? labelFallback);

  const tooltip = record
    ? `${record.name} — Official brand artwork pending authorization`
    : `${labelFallback ?? code ?? 'Institution'} — Unmapped official logo`;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 bg-[#F4EFE6] dark:bg-[#231D18] border border-dashed border-[#B7A489] dark:border-[#6A5A46] text-[#4E433A] dark:text-[#DFC08A] font-mono font-semibold tracking-wider select-none ${dims.plate} ${dims.text} ${className}`}
      title={tooltip}
      aria-label={tooltip}
      data-institution-id={record?.id ?? 'unmapped'}
      data-logo-status="pending_authorized_asset"
    >
      {monogram}
    </span>
  );
}
