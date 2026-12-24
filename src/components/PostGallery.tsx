import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

export interface GalleryImage { full: string; thumb?: string; width: number; height: number; alt: string; caption?: string; }

export default function PostGallery({ images, uid }: { images: GalleryImage[]; uid: string }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const closeRef = useRef<HTMLButtonElement>(null);
  const current = images[index];

  const close = useCallback(() => { setOpen(false); setZoom(1); }, []);
  const next = useCallback(() => { setIndex((i) => (i + 1) % images.length); setZoom(1); }, [images.length]);
  const prev = useCallback(() => { setIndex((i) => (i - 1 + images.length) % images.length); setZoom(1); }, [images.length]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('no-scroll');
    const t = window.setTimeout(() => closeRef.current?.focus(), 30);
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight' && images.length > 1) next();
      if (event.key === 'ArrowLeft' && images.length > 1) prev();
      if (event.key === '+' || event.key === '=') setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)));
      if (event.key === '-') setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)));
    };
    document.addEventListener('keydown', onKey);
    return () => { document.body.classList.remove('no-scroll'); window.clearTimeout(t); document.removeEventListener('keydown', onKey); };
  }, [open, close, next, prev, images.length]);

  const onStageKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === '+' || event.key === '=') setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)));
    if (event.key === '-') setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)));
  };

  if (!current) return null;
  const mainFull = current.full;
  const mainThumb = current.thumb ?? current.full;
  const srcSet = current.thumb ? `${current.thumb} 640w, ${current.full} ${current.width}w` : undefined;

  return (
    <div className="post-gallery">
      <div className="gallery-main">
        <img
          src={mainFull}
          srcSet={srcSet}
          sizes="(max-width: 940px) 100vw, 760px"
          width={current.width}
          height={current.height}
          alt={current.alt}
          fetchPriority="high"
          decoding="async"
        />
        <button type="button" className="gallery-zoom-btn" onClick={() => { setOpen(true); setZoom(1); }} aria-label="Открыть галерею и увеличить изображение">
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" stroke="currentColor" strokeWidth="1.6"/><path d="m13 13 4.2 4.2M8.5 6v5M6 8.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
          Увеличить
        </button>
      </div>
      {images.length > 1 && (
        <div className="gallery-thumbs" role="tablist" aria-label="Изображения публикации">
          {images.map((img, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === index} className={`gallery-thumb${i === index ? ' is-active' : ''}`} onClick={() => setIndex(i)} aria-label={`Изображение ${i + 1} из ${images.length}`}>
              <img src={img.thumb ?? img.full} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}

      {open && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={`Галерея публикации ${uid}`}>
          <div className="lightbox-top">
            <span>Оригинальное изображение {images.length > 1 ? `${index + 1} / ${images.length}` : ''} · {uid} · масштаб {Math.round(zoom * 100)}%</span>
            <div className="lightbox-tools">
              <button type="button" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} aria-label="Уменьшить">−</button>
              <button type="button" onClick={() => setZoom(1)} aria-label="Сбросить масштаб">100%</button>
              <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} aria-label="Увеличить">+</button>
              <button ref={closeRef} type="button" className="lightbox-close" onClick={close} aria-label="Закрыть галерею">Закрыть ✕</button>
            </div>
          </div>
          <div className="lightbox-stage" tabIndex={0} onKeyDown={onStageKey} aria-label="Область просмотра изображения. Используйте плюс и минус для масштаба, стрелки для переключения.">
            <img
              key={`${index}-${current.full}`}
              src={current.full}
              alt={current.alt}
              width={current.width}
              height={current.height}
              style={{ transform: `scale(${zoom})`, maxWidth: zoom <= 1 ? 'min(100%, 1400px)' : 'none', maxHeight: zoom <= 1 ? 'calc(100vh - 190px)' : 'none', width: zoom <= 1 ? 'auto' : `${current.width}px` }}
            />
          </div>
          {images.length > 1 && (
            <div className="lightbox-nav">
              <button type="button" className="btn btn-small" onClick={prev} aria-label="Предыдущее изображение">← Предыдущее</button>
              <button type="button" className="btn btn-small" onClick={next} aria-label="Следующее изображение">Следующее →</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
