interface VintoraLogoProps {
  tone?: 'gold' | 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  alignLeft?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<VintoraLogoProps['size']>, string> = {
  sm: 'text-[28px] leading-[1.24]',
  md: 'text-[32px] sm:text-[34px] leading-[1.24]',
  lg: 'text-[44px] sm:text-[56px] leading-[1.2]',
  xl: 'text-[60px] sm:text-[80px] leading-[1.18]',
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
      className={`font-script inline-block select-none font-normal not-italic [font-synthesis:none] tracking-[0.015em] whitespace-nowrap shrink-0 pl-[0.46em] pr-[0.34em] pt-[0.16em] pb-[0.2em] overflow-visible ${
        alignLeft ? 'ml-0 -translate-x-[0.08em]' : ''
      } ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`}
    >
      Vintora
    </span>
  );
}
