import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import type { ThreeDScene } from '../lib/types';

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return !!gl;
  } catch {
    return false;
  }
}

export default function SceneExplorer({ scene }: { scene: ThreeDScene }) {
  const [Comp, setComp] = useState<ComponentType<{ scene: ThreeDScene }> | null>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!supportsWebGL()) { setWebgl(false); return; }
    setWebgl(true);
    import('../three/SurrealTerritory')
      .then((m) => { if (!cancelled) setComp(() => m.default); })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, []);

  if (webgl === false || loadError) {
    return (
      <div className="scene-frame">
        <img src={scene.preview} alt={scene.previewAlt} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.4 }} />
        <div className="scene-fallback" role="alert">
          <span className="badge danger">WebGL недоступен</span>
          <h3>Трёхмерное пространство не может открыться</h3>
          <p>{loadError ? 'Не удалось загрузить модуль трёхмерной сцены. Проверьте соединение и обновите страницу.' : 'Ваш браузер или устройство не поддерживает WebGL, либо аппаратное ускорение отключено. Пространство остаётся доступным в виде превью и статьи, а также исходных публикаций.'}</p>
          <p>Попробуйте включить аппаратное ускорение, обновить браузер или открыть страницу на другом устройстве. Ниже — резервное статическое изображение реконструкции.</p>
          <div className="cover-actions">
            <a className="btn btn-small btn-primary" href="/encyclopedia/neidentifitsirovannaya-territoriya/">Статья о территории →</a>
            <a className="btn btn-small" href="/archive/?entity=neidentifitsirovannaya-territoriya">Связанные публикации</a>
            <a className="btn btn-small" href="/spaces/">Каталог пространств</a>
          </div>
        </div>
      </div>
    );
  }

  if (!Comp) {
    return (
      <div className="scene-frame">
        <img src={scene.preview} alt={scene.previewAlt} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35 }} />
        <div className="scene-loading" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <h3>Загрузка пространства</h3>
          <p>Трёхмерный движок загружается только на этой странице. Подготовка сцены…</p>
          <div className="scene-progress" aria-hidden="true"><span /></div>
        </div>
      </div>
    );
  }

  return <Comp scene={scene} />;
}
