import { useEffect, useRef, useState } from 'react';

export interface VideoLite {
  provider: string;
  embed: string;
  poster?: string;
  telegram_widget_post?: string;
}

interface Props {
  videos: VideoLite[];
  uid: string;
  title: string;
  originalUrl: string;
  siteUrl?: string;
}

function PlayIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M6.5 4.2v11.6L16 10 6.5 4.2Z" fill="currentColor"/></svg>;
}

export default function VideoEmbed({ videos, uid, title, originalUrl, siteUrl }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const video = active !== null ? videos[active] : null;
  const provider = video?.provider ?? '';
  const providerLabel = provider === 'telegram' ? 'Telegram' : provider === 'youtube' ? 'YouTube' : provider === 'vk' ? 'VK Видео' : provider;

  useEffect(() => {
    if (active === null || !video || video.provider !== 'telegram') return;
    const container = containerRef.current;
    if (!container) return;
    setFailed(false);
    setLoaded(false);
    container.innerHTML = '';
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.setAttribute('data-telegram-post', video.telegram_widget_post ?? '');
    script.setAttribute('data-width', '100%');
    script.onerror = () => setFailed(true);
    container.appendChild(script);
    const timer = window.setTimeout(() => {
      if (!container.querySelector('iframe')) setFailed(true);
    }, 9000);
    const observer = new MutationObserver(() => {
      if (container.querySelector('iframe')) {
        setLoaded(true);
        window.clearTimeout(timer);
      }
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      container.innerHTML = '';
    };
  }, [active, video]);

  if (!videos.length) return null;
  const current = videos[active ?? 0];
  const posterPath = current.poster ? '/' + current.poster.replace(/^\/+/, '') : '';

  return (
    <div className="video-facade">
      <div className="video-facade-head">
        <span>Видеоматериал · {active === null ? (videos[0].provider === 'telegram' ? 'Telegram' : videos[0].provider) : providerLabel}</span>
        <span>Плеер загружается по клику</span>
      </div>

      {active === null ? (
        <button type="button" className="video-poster-btn" onClick={() => setActive(0)} aria-label={`Загрузить внешний видеоплеер и смотреть видео к публикации «${title}»`}>
          {posterPath && <img src={posterPath} alt={`Постер видео к публикации «${title}»`} width="1280" height="720" loading="lazy" decoding="async" />}
          <span className="video-play"><span><PlayIcon />Смотреть видео</span></span>
        </button>
      ) : (
        <>
          <div className="video-embed" aria-live="polite">
            {provider === 'telegram' ? (
              <>
                <div ref={containerRef} className="telegram-embed-slot" />
                {!loaded && !failed && <div className="video-loading">Загрузка плеера Telegram… Если виджет не появится, воспользуйтесь ссылкой на оригинал ниже.</div>}
              </>
            ) : (
              <iframe
                src={current.embed}
                title={`Видео к публикации «${title}»`}
                width="100%"
                height="420"
                loading="lazy"
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                style={{ aspectRatio: '16 / 9', minHeight: 260 }}
              />
            )}
            {failed && (
              <div className="video-fallback" role="alert">
                <strong>Внешний плеер недоступен</strong>
                Похоже, Telegram-виджет не загрузился (блокировка сети, расширения браузера или недоступность сервиса). Оригинальное видео и постер сохранены в публикации — откройте первоисточник по ссылке ниже. Это резервное отображение, а не замена оригинального материала.
              </div>
            )}
          </div>
        </>
      )}

      <div className="video-foot">
        <span>Оригинал и видео не скачиваются и не изменяются порталом.</span>
        <span className="flex wrap gap-2">
          <a href={originalUrl} target="_blank" rel="noopener noreferrer">Оригинал в {current.provider === 'telegram' ? 'Telegram' : 'источнике'} ↗</a>
          {siteUrl && <a href={siteUrl} target="_blank" rel="noopener noreferrer">Архив «Критиков Steam» ↗</a>}
        </span>
      </div>
    </div>
  );
}
