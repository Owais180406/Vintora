import { Fragment, type ReactNode } from 'react';

interface VintoraLogoProps {
  tone?: 'gold' | 'light' | 'dark';
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  alignLeft?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<VintoraLogoProps['size']>, string> = {
  '2xs': 'text-[16px] leading-[1.32]',
  xs: 'text-[18px] sm:text-[20px] leading-[1.3]',
  sm: 'text-[24px] sm:text-[28px] leading-[1.26]',
  md: 'text-[30px] sm:text-[34px] leading-[1.24]',
  lg: 'text-[44px] sm:text-[56px] leading-[1.2]',
  xl: 'text-[54px] sm:text-[72px] md:text-[84px] leading-[1.18]',
};

const TONE_CLASSES: Record<NonNullable<VintoraLogoProps['tone']>, string> = {
  gold: 'vintora-gold-text',
  light: 'text-[#F7F3EC]',
  dark: 'text-[#16120F]',
};

export function VintoraLogo({
  tone = 'gold',
  size = 'md',
  alignLeft = false,
  className = '',
}: VintoraLogoProps) {
  return (
    <span
      aria-label="VINTORA"
      className={`font-script inline-block select-none font-normal not-italic [font-synthesis:none] normal-case tracking-[0.015em] whitespace-nowrap shrink-0 max-w-full pr-[0.22em] pt-[0.12em] pb-[0.16em] overflow-visible ${
        alignLeft ? 'pl-[0.12em]' : 'pl-[0.2em]'
      } ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`}
    >
      <span aria-hidden="true">Vintora</span>
    </span>
  );
}

/**
 * Global inline connected-cursive VINTORA brand wordmark.
 * Inherits surrounding color and scales proportionally with body text so
 * sentences, buttons, kickers, and notices keep their original typography.
 */
export function VintoraWordmark({ className = '' }: { className?: string }) {
  return (
    <span
      aria-label="VINTORA"
      className={`vintora-inline-wordmark select-none ${className}`}
    >
      <span aria-hidden="true">Vintora</span>
    </span>
  );
}

// Matches standalone brand tokens without touching emails, URLs, paths, or hyphenated slugs.
const BRAND_TOKEN_RE = /(?<![@/.a-zA-Z0-9_-])(?:VINTORA|Vintora|vintora)(?![@/.a-zA-Z0-9_-])/g;

/**
 * Splits a dynamic customer-facing string and renders only the brand name
 * occurrences using the shared connected-cursive VintoraWordmark component.
 */
export function renderVintoraText(text: string): ReactNode {
  if (!text || !/vintora/i.test(text)) return text;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;
  BRAND_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = BRAND_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    parts.push(<VintoraWordmark key={`vw-${matchIndex++}`} />);
    lastIndex = match.index + match[0].length;
  }
  if (parts.length === 0) return text;
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return <Fragment>{parts}</Fragment>;
}
