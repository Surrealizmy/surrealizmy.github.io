import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { TerritoryEngine } from './TerritoryEngine';
import type { InspectTarget, Quality } from './TerritoryEngine';
import type { ThreeDScene } from '../lib/types';

function detectTouch(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
}

const QUALITY_OPTIONS: { id: Quality; title: string }[] = [
  { id: 'low', title: 'Низкое' },
  { id: 'medium', title: 'Среднее' },
  { id: 'high', title: 'Высокое' },
];

export default function SurrealTerritory({ scene }: { scene: ThreeDScene }) {
  const [touch, setTouch] = useState(false);
  const [quality, setQuality] = useState<Quality>('medium');
  const [engineReady, setEngineReady] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [locked, setLocked] = useState(false);
  const [dragFallback, setDragFallback] = useState(false);
  const [target, setTarget] = useState<InspectTarget | null>(null);
  const [inspect, setInspect] = useState<InspectTarget | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [sensitivity, setSensitivity] = useState(1);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<TerritoryEngine | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);
  const touchRef = useRef(false);
  const startedRef = useRef(false);
  const pausedRef = useRef(false);
  const fallbackRef = useRef(false);
  const lockedRef = useRef(false);
  const inspectRef = useRef<InspectTarget | null>(null);
  const targetRef = useRef<InspectTarget | null>(null);
  const qualityRef = useRef<Quality>('medium');
  const joyRef = useRef<{ pointerId: number; cx: number; cy: number; radius: number } | null>(null);

  const setInspectSafe = useCallback((next: InspectTarget | null) => {
    inspectRef.current = next;
    setInspect(next);
  }, []);

  const pauseGame = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (touchRef.current || fallbackRef.current || !lockedRef.current) {
      pausedRef.current = true; setPaused(true);
      engine.setActive(false); engine.setJoystick(0, 0); setJoyKnob({ x: 0, y: 0 });
      setInspectSafe(null);
    } else {
      engine.exitPointerLock();
    }
  }, [setInspectSafe]);

  useEffect(() => {
    mountedRef.current = true;
    const isTouch = detectTouch();
    setTouch(isTouch); touchRef.current = isTouch;
    const initialQuality: Quality = isTouch ? 'low' : 'medium';
    qualityRef.current = initialQuality; setQuality(initialQuality);
    let timer = 0;
    timer = window.setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas || !mountedRef.current) return;
      try {
        const engine = new TerritoryEngine(canvas, {
          onReady: () => { if (mountedRef.current) setEngineReady(true); },
          onTargetChange: (t) => {
            targetRef.current = t; setTarget(t);
            if (!t) setInspectSafe(null);
          },
          onToggleInspect: (t) => {
            const cur = inspectRef.current;
            setInspectSafe(cur && cur.id === t.id ? null : t);
          },
          onEscape: () => { pauseGame(); },
          onLockChange: (isLocked) => {
            if (!mountedRef.current) return;
            lockedRef.current = isLocked; setLocked(isLocked);
            const engine = engineRef.current;
            if (isLocked) {
              fallbackRef.current = false; setDragFallback(false);
              pausedRef.current = false; setPaused(false);
              if (startedRef.current) engine?.setActive(true);
            } else if (startedRef.current && !touchRef.current && !fallbackRef.current) {
              pausedRef.current = true; setPaused(true);
              engine?.setActive(false); engine?.setJoystick(0, 0); setJoyKnob({ x: 0, y: 0 });
              setInspectSafe(null);
            }
          },
          onLockError: () => {
            if (!mountedRef.current) return;
            fallbackRef.current = true; setDragFallback(true); lockedRef.current = false; setLocked(false);
            if (startedRef.current) {
              pausedRef.current = false; setPaused(false);
              engineRef.current?.setActive(true);
            }
          },
          onReset: () => { setInspectSafe(null); },
          onFatal: (message) => { if (mountedRef.current) setFatal(message); },
        }, initialQuality);
        engineRef.current = engine;
      } catch {
        if (mountedRef.current) setFatal('Не удалось запустить трёхмерную сцену. Возможно, WebGL отключён или не поддерживается этим браузером.');
      }
    }, 80);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(timer);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [pauseGame, setInspectSafe]);

  const startExperience = () => {
    const engine = engineRef.current;
    if (!engine) return;
    startedRef.current = true; setStarted(true);
    pausedRef.current = false; setPaused(false);
    fallbackRef.current = false; setDragFallback(false);
    engine.setSensitivity(sensitivity);
    engine.setActive(true);
    if (!touchRef.current) {
      // Пытаемся захватить указатель; если браузер откажет, сработает onLockError и обзор мышью с зажатой кнопкой.
      engine.requestPointerLock();
    }
  };

  const resumeGame = () => {
    const engine = engineRef.current;
    if (!engine) return;
    pausedRef.current = false; setPaused(false);
    engine.setActive(true);
    if (!touchRef.current && !fallbackRef.current) engine.requestPointerLock();
  };

  const resetPosition = () => {
    engineRef.current?.reset();
    setInspectSafe(null);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next); engineRef.current?.setSound(next);
  };

  const changeQuality = (q: Quality) => {
    setQuality(q); qualityRef.current = q; engineRef.current?.setQuality(q);
  };

  const changeSensitivity = (v: number) => {
    setSensitivity(v); engineRef.current?.setSensitivity(v);
  };

  const toggleInspect = (t: InspectTarget | null) => {
    if (!t) return;
    setInspectSafe(inspectRef.current?.id === t.id ? null : t);
  };

  // --- Виртуальный джойстик ---
  const updateJoy = (clientX: number, clientY: number) => {
    const j = joyRef.current; const engine = engineRef.current;
    if (!j || !engine) return;
    let dx = clientX - j.cx; let dy = clientY - j.cy;
    const len = Math.hypot(dx, dy);
    if (len > j.radius) { dx = (dx / len) * j.radius; dy = (dy / len) * j.radius; }
    setJoyKnob({ x: dx, y: dy });
    engine.setJoystick(dx / j.radius, dy / j.radius);
  };
  const onJoyDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget; const rect = el.getBoundingClientRect();
    joyRef.current = { pointerId: e.pointerId, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, radius: rect.width * 0.34 };
    try { el.setPointerCapture(e.pointerId); } catch { /* noop */ }
    updateJoy(e.clientX, e.clientY);
  };
  const onJoyMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (joyRef.current?.pointerId !== e.pointerId) return;
    e.preventDefault(); updateJoy(e.clientX, e.clientY);
  };
  const onJoyUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (joyRef.current?.pointerId !== e.pointerId) return;
    joyRef.current = null; setJoyKnob({ x: 0, y: 0 }); engineRef.current?.setJoystick(0, 0);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ }
  };

  const playing = started && !paused && !fatal;
  const showLoading = !engineReady && !fatal;
  const statusText = paused ? 'Пауза' : playing ? (touch ? 'Исследование · сенсорное управление' : locked ? 'Исследование · захват указателя' : 'Исследование · обзор с зажатой мышью') : 'Сведения ограничены';

  return (
    <div className="scene-frame" ref={frameRef}>
      <canvas
        ref={canvasRef}
        aria-label="Трёхмерная реконструкция «Неидентифицированная территория». Нажмите «Войти в пространство», чтобы начать исследование."
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: playing && !touch ? (locked ? 'none' : 'grab') : 'default' }}
      />

      {showLoading && (
        <div className="scene-loading" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <h3>Построение территории</h3>
          <p>Загружаем трёхмерный движок, рельеф, мельницы и раскопы. Сцена процедурная: текстуры и геометрия создаются прямо в браузере.</p>
          <div className="scene-progress" aria-hidden="true"><span /></div>
        </div>
      )}

      {fatal && (
        <div className="scene-fallback" role="alert">
          <span className="badge danger">Трёхмерный режим недоступен</span>
          <h3>Не удалось открыть пространство</h3>
          <p>{fatal}</p>
          <p>Проверьте, включён ли WebGL и аппаратное ускорение в браузере, или откройте сайт в другом современном браузере. Визуальная реконструкция остаётся доступной в виде превью на <a href="/spaces/">странице раздела «Пространства»</a>, а материалы о территории — в <a href="/encyclopedia/neidentifitsirovannaya-territoriya/">энциклопедии</a>.</p>
          <div className="cover-actions">
            <a className="btn btn-small" href="/spaces/">К каталогу пространств</a>
            <a className="btn btn-small btn-primary" href="/encyclopedia/neidentifitsirovannaya-territoriya/">Статья о территории →</a>
          </div>
        </div>
      )}

      {engineReady && !fatal && !started && (
        <div className="scene-cover">
          <span className="badge gold">Сведения ограничены · Не идентифицировано</span>
          <h2>Войти в пространство</h2>
          <p>{touch ? 'Сенсорное управление: левый джойстик — движение, свайп по пространству — обзор. Кнопка «Осмотреть» появляется, когда взгляд останавливается на объекте.' : 'Управление: WASD или стрелки — движение, мышь — обзор, Shift — быстрее, E — осмотреть объект, R — вернуться в начало. Клавиша Esc освобождает указатель и открывает паузу.'} Это визуальная реконструкция; назначение территории и происходившие здесь события не обнародованы.</p>
          <div className="cover-actions">
            <button type="button" className="btn btn-primary" onClick={startExperience}>Войти в пространство <span aria-hidden="true">→</span></button>
            <a className="btn" href="/spaces/">Выйти в каталог</a>
          </div>
          <div className="flex wrap center gap-2 small muted" style={{ justifyContent: 'center' }}>
            <label className="setting-row" style={{ gap: 8 }}>
              Качество
              <select className="select select-compact" value={quality} onChange={(e) => changeQuality(e.target.value as Quality)} aria-label="Качество графики">
                {QUALITY_OPTIONS.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
              </select>
            </label>
            <button type="button" className={`hud-btn${soundOn ? ' is-on' : ''}`} onClick={toggleSound} aria-pressed={soundOn}>{soundOn ? 'Звук ветра: вкл' : 'Звук ветра: выкл'}</button>
          </div>
        </div>
      )}

      {playing && (
        <>
          {!touch && <div className={`crosshair${target && !inspect ? ' is-target' : ''}`} aria-hidden="true" />}
          <div className="scene-hud">
            <div className="scene-hud-top">
              <span className="hud-status">{statusText}</span>
              <div className="scene-hud-group">
                <button type="button" className={`hud-btn${soundOn ? ' is-on' : ''}`} onClick={toggleSound} aria-pressed={soundOn}>{soundOn ? 'Звук: вкл' : 'Звук: выкл'}</button>
                <button type="button" className="hud-btn" onClick={resetPosition} title="Вернуться в исходную точку (R)">В начало</button>
                <button type="button" className="hud-btn" onClick={pauseGame} title="Пауза (Esc)">Пауза</button>
                <a className="hud-btn" href="/spaces/">Выход</a>
              </div>
            </div>
            <div className="scene-hud-bottom">
              {!touch ? (
                <div className="scene-hint">
                  {dragFallback ? 'Захват указателя недоступен: удерживайте мышь, чтобы осматриваться. ' : ''}
                  {target ? `E — осмотреть: ${target.title}. ` : ''}
                  WASD — движение · Shift — быстрее · R — в начало · Esc — пауза
                </div>
              ) : (
                <>
                  <div
                    className="joystick"
                    role="application"
                    aria-label="Виртуальный джойстик движения"
                    onPointerDown={onJoyDown}
                    onPointerMove={onJoyMove}
                    onPointerUp={onJoyUp}
                    onPointerCancel={onJoyUp}
                  >
                    <div className="joystick-knob" style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }} />
                  </div>
                  <div className="scene-hud-group" style={{ alignItems: 'flex-end' }}>
                    {target && (
                      <button type="button" className="hud-btn is-on" onClick={() => toggleInspect(target)} style={{ minHeight: 42, paddingInline: 15 }}>
                        {inspect?.id === target.id ? 'Закрыть осмотр' : `Осмотреть: ${target.title}`}
                      </button>
                    )}
                  </div>
                </>
              )}
              {touch && <div className="touch-hint">Свайп по пространству — обзор</div>}
            </div>
          </div>

          {inspect && (
            <div className="scene-inspect" role="dialog" aria-label={`Осмотр объекта: ${inspect.title}`}>
              <span className="badge gold">Наблюдение в визуальной реконструкции</span>
              <h4>{inspect.title}</h4>
              <p>{inspect.description}</p>
              <p className="small muted">Назначение и история объекта не установлены. Это наблюдение внутри реконструкции, а не факт о каноне мироздания.</p>
              <div className="flex wrap gap-1">
                <button type="button" className="btn btn-small" onClick={() => setInspectSafe(null)}>Закрыть{touch ? '' : ' (E)'}</button>
                {!touch && <span className="mono muted" style={{ alignSelf: 'center' }}>Взгляд и движение остаются активны</span>}
              </div>
            </div>
          )}
        </>
      )}

      {started && paused && !fatal && (
        <div className="scene-pause" role="dialog" aria-modal="true" aria-label="Пауза">
          <div className="scene-pause-card">
            <span className="badge accent">Пауза · управление отпущено</span>
            <h3>Пространство ждёт</h3>
            <p>Указатель мыши освобождён, движение остановлено. Можно изменить настройки или вернуться в исходную точку.</p>
            <div className="flex wrap gap-1">
              <button type="button" className="btn btn-primary" onClick={resumeGame}>Продолжить исследование</button>
              <button type="button" className="btn" onClick={resetPosition}>Вернуться в начало</button>
              <a className="btn" href="/spaces/">Выйти на сайт</a>
            </div>
            <div style={{ height: 1, background: 'var(--line)' }} />
            <div className="setting-row">
              <span>Качество графики</span>
              <select className="select select-compact" value={quality} onChange={(e) => changeQuality(e.target.value as Quality)} aria-label="Качество графики">
                {QUALITY_OPTIONS.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
              </select>
            </div>
            <div className="setting-row">
              <span>Звук ветра {soundOn ? '(включён)' : '(выключен)'}</span>
              <button type="button" className={`hud-btn${soundOn ? ' is-on' : ''}`} onClick={toggleSound} aria-pressed={soundOn}>{soundOn ? 'Выключить' : 'Включить'}</button>
            </div>
            <div className="setting-row">
              <span>Чувствительность обзора</span>
              <input type="range" min="0.4" max="1.8" step="0.1" value={sensitivity} onChange={(e) => changeSensitivity(Number(e.target.value))} aria-label="Чувствительность обзора" />
            </div>
            <p className="small muted" style={{ marginBottom: 0 }}>
              {touch ? 'Продолжить можно касанием: джойстик и обзор снова станут активны.' : dragFallback ? 'Захват указателя недоступен в этом браузере: после продолжения удерживайте мышь для обзора.' : 'После продолжения браузер снова захватит указатель. Нажмите Esc, чтобы вернуться в паузу.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
