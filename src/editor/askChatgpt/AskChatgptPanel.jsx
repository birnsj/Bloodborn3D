import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { AskComposer } from './AskComposer.jsx';
import {
  askFloatPosition,
  askFloatSize,
  askFloatVisible,
} from './askChatgptModel.js';
import {
  ASK_CHATGPT_CHANGED_EVENT,
  closeAskFloat,
  loadAskChatgptStateFromStorage,
  toggleAskFloatVisible,
  updateAskFloatGeometry,
} from './askChatgptStore.js';

function readUiScale(el) {
  const app = el?.closest?.('.bb-app');
  const scaleRaw = app
    ? Number(getComputedStyle(app).getPropertyValue('--bb-ui-scale'))
    : 1;
  return Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
}

/**
 * Floating Ask panel (shell-global). Hidden in Play.
 */
export function AskChatgptPanel() {
  const { mode } = useEditor();
  const [state, setState] = useState(() => loadAskChatgptStateFromStorage());
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const panelRef = useRef(null);
  const getHostEl = useCallback(
    () => panelRef.current?.closest?.('.bb-app') || document.querySelector('.bb-app'),
    [],
  );
  const chrome = useFloatingWindowChrome({
    getHostEl,
    trayId: 'ask-chatgpt',
    trayTitle: 'Ask ChatGPT',
    onTrayClose: () => closeAskFloat(),
  });
  const [pos, setPos] = useState(() => {
    const p = askFloatPosition(loadAskChatgptStateFromStorage());
    return { x: p.x, y: p.y ?? 72 };
  });

  useEffect(() => {
    const onChanged = (e) => {
      if (e?.detail) {
        setState(e.detail);
        const p = askFloatPosition(e.detail);
        setPos({ x: p.x, y: p.y ?? 72 });
      }
    };
    window.addEventListener(ASK_CHATGPT_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(ASK_CHATGPT_CHANGED_EVENT, onChanged);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return;
      if (e.code !== 'Slash' && e.key !== '?' && e.key !== '/') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      e.preventDefault();
      toggleAskFloatVisible();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onDragHandleDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowMove) return;
    e.preventDefault();
    const scale = readUiScale(e.currentTarget);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x == null
        ? window.innerWidth - askFloatSize(state).w * scale - 16
        : pos.x,
      origY: pos.y,
      scale,
    };
    const onMove = (ev) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = (ev.clientX - d.startX) / d.scale;
      const dy = (ev.clientY - d.startY) / d.scale;
      setPos({
        x: Math.round(d.origX + dx),
        y: Math.max(0, Math.round(d.origY + dy)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setPos((current) => {
        updateAskFloatGeometry({ x: current.x, y: current.y });
        return current;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onResizeCornerDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowResize) return;
    e.preventDefault();
    e.stopPropagation();
    const scale = readUiScale(e.currentTarget);
    const size = askFloatSize(state);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: size.w,
      origH: size.h,
      scale,
    };
    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dw = (ev.clientX - r.startX) / r.scale;
      const dh = (ev.clientY - r.startY) / r.scale;
      updateAskFloatGeometry({
        w: r.origW + dw,
        h: r.origH + dh,
      });
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (mode === 'play' || !askFloatVisible(state)) return null;

  const size = askFloatSize(state);
  const style = chrome.applyFrameStyle({
    ...(pos.x == null
      ? { top: `${pos.y}px`, right: '16px' }
      : { top: `${pos.y}px`, left: `${pos.x}px` }),
    width: `${size.w}px`,
    height: `${size.h}px`,
  });

  return (
    <div className="bb-ask-layer" aria-label="Ask ChatGPT">
      <aside
        ref={panelRef}
        className={`bb-ask-panel${chrome.frameClassName ? ` ${chrome.frameClassName}` : ''}`}
        style={style}
        {...tutorialProps('askChatgpt.panel')}
      >
        <header
          className="bb-ask-panel__bar"
          onPointerDown={onDragHandleDown}
        >
          <span className="bb-ask-panel__title">Ask ChatGPT</span>
          <WindowChromeButtons
            className="bb-ask-panel__chrome"
            closeTitle="Close Ask ChatGPT"
            {...chrome.chromeProps}
            onClose={() => closeAskFloat()}
          />
        </header>
        <AskComposer variant="float" />
        {chrome.allowResize ? (
          <div
            className="bb-ask-panel__resize bb-float-resize"
            role="separator"
            aria-orientation="both"
            aria-label="Resize Ask ChatGPT"
            title="Drag to resize"
            onPointerDown={onResizeCornerDown}
            {...helpProps('askChatgpt.resize')}
          />
        ) : null}
      </aside>
    </div>
  );
}
