import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface EditorialImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  priority?: boolean;
}

export function EditorialImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
  priority = false,
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className="w-full h-full bg-[#EFEAE0] flex flex-col items-center justify-center p-6 text-center text-[#6E675E]"
        role="img"
        aria-label={fallbackLabel || alt}
      >
        <ImageOff className="w-5 h-5 text-[#8A6A42] mb-2 stroke-[1.5]" />
        <span className="text-xs font-medium tracking-wide max-w-[20ch]">
          {fallbackLabel || 'Image unavailable'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
