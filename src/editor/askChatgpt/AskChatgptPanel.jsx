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
import { readUiScale } from '../../ui/uiScale.js';
import { usePointerDrag } from '../../ui/pointerDrag.js';

/**
 * Floating Ask panel (shell-global). Hidden in Play.
 */
export function AskChatgptPanel() {
  const { mode } = useEditor();
  const [state, setState] = useState(() => loadAskChatgptStateFromStorage());
  const startDrag = usePointerDrag();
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
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = pos.x == null
      ? window.innerWidth - askFloatSize(state).w * scale - 16
      : pos.x;
    const origY = pos.y;
    let latest = pos;
    const maxX = Math.max(0, window.innerWidth / scale - askFloatSize(state).w);
    startDrag({
      onMove: (ev) => {
        latest = {
          x: Math.round(Math.max(0, Math.min(maxX, origX + (ev.clientX - startX) / scale))),
          y: Math.max(0, Math.round(origY + (ev.clientY - startY) / scale)),
        };
        setPos(latest);
      },
      onEnd: () => updateAskFloatGeometry({ x: latest.x, y: latest.y }),
    });
  };

  const onResizeCornerDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowResize) return;
    e.preventDefault();
    e.stopPropagation();
    const scale = readUiScale(e.currentTarget);
    const size = askFloatSize(state);
    const startX = e.clientX;
    const startY = e.clientY;
    startDrag({
      onMove: (ev) => updateAskFloatGeometry({
        w: size.w + (ev.clientX - startX) / scale,
        h: size.h + (ev.clientY - startY) / scale,
      }),
    });
  };

  if (mode === 'play' || !askFloatVisible(state)) return null;

  const size = askFloatSize(state);
  // A saved position can be off-screen (older drags, or a smaller window): bring it back.
  const maxLeft = Math.max(0, window.innerWidth / readUiScale(document.querySelector('.bb-app')) - size.w);
  const style = chrome.applyFrameStyle({
    ...(pos.x == null
      ? { top: `${pos.y}px`, right: '16px' }
      : { top: `${pos.y}px`, left: `${Math.max(0, Math.min(pos.x, maxLeft))}px` }),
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
