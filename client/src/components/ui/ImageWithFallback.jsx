import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { classNames } from '../../utils/format.js';

export default function ImageWithFallback({
  src,
  alt = '',
  className = '',
  imageClassName = '',
  fallbackSrc,
}) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
  }, [src, fallbackSrc]);

  useEffect(() => {
    setFallbackFailed(false);
  }, [failed]);

  const source = failed ? fallbackSrc : src || fallbackSrc;
  const canFallBack = Boolean(fallbackSrc) && fallbackSrc !== src;

  if (!source || fallbackFailed) {
    return (
      <div
        className={classNames(
          'flex items-center justify-center bg-gradient-to-br from-pine via-pine to-[#050807] text-white/40',
          className
        )}
      >
        <ImageOff className="h-8 w-8" />
      </div>
    );
  }

  return (
    <div className={classNames('overflow-hidden bg-canvas', className)}>
      <img
        src={source}
        alt={alt}
        loading="lazy"
        onError={() => {
          if (!failed && canFallBack) setFailed(true);
          else setFallbackFailed(true);
        }}
        className={classNames('h-full w-full object-cover', imageClassName)}
      />
    </div>
  );
}
