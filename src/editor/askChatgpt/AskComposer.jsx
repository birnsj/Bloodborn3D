import { useCallback, useEffect, useRef, useState } from 'react';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditor } from '../EditorContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { fetchOpenAiStatus } from '../../io/openaiClient.js';
import { chatLlm, estimateLlmChat, fetchLlmStatus } from '../../io/llmClient.js';
import {
  loadAiAuthoringPrefs,
  saveAiAuthoringPrefs,
} from '../aiAuthoring/aiAuthoringPrefs.js';
import { isLocalLlmProvider } from '../../providers/llm/llmProviders.js';
import { buildAskProjectContext } from './askProjectContext.js';
import {
  ASK_CHATGPT_CHANGED_EVENT,
  loadAskChatgptStateFromStorage,
  updateAskPrompt,
} from './askChatgptStore.js';
import {
  ASK_ATTACHMENT_MAX,
  ASK_ATTACHMENTS_CHANGED_EVENT,
  addAskAttachmentFiles,
  clearAskAttachments,
  getAskAttachments,
  isAskImageFile,
  removeAskAttachment,
} from './askChatgptAttachments.js';
import {
  ASK_THREAD_CHANGED_EVENT,
  appendAskMessage,
  blobToDataUrl,
  clearAskThread,
  loadAskThreadFromStorage,
} from './askChatgptThread.js';
import {
  ASK_TRACKED_CHANGED_EVENT,
  askTrackFingerprint,
  clearAskTracked,
  isAnswerTracked,
  loadAskTrackedFromStorage,
  trackAskAnswer,
  untrackAskAnswer,
} from './askChatgptTracked.js';
import { sendPromptToChatGPT } from './askChatgptSend.js';
import {
  estimateAskCostUsd,
  estimateAskTokens,
  formatAskCostUsd,
} from '../../providers/openai/openaiModels.js';
import {
  ASK_SPEND_CHANGED_EVENT,
  askCreditLeftUsd,
  loadAskSpend,
  recordAskUsageSpend,
} from './askChatgptSpend.js';

function precedingUserQuestion(messages, index) {
  for (let i = index - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === 'user') return String(messages[i].content || '');
  }
  return '';
}

/**
 * Ask composer — message field is the main surface; replies appear above when present.
 * @param {{ variant?: 'float' | 'dock' }} props
 */
export function AskComposer({ variant = 'float' }) {
  const { alert } = useEditorDialogs();
  const { world, selectedActorIds, levelName, mode } = useEditor();
  const { layout } = useLayout();
  const [prompt, setPrompt] = useState(() => loadAskChatgptStateFromStorage().prompt);
  const [messages, setMessages] = useState(() => loadAskThreadFromStorage().messages);
  const [attachments, setAttachments] = useState(() => getAskAttachments());
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [llmPrefs, setLlmPrefs] = useState(() => loadAiAuthoringPrefs());
  const [dragging, setDragging] = useState(false);
  const [spend, setSpend] = useState(() => loadAskSpend());
  const [tracked, setTracked] = useState(() => loadAskTrackedFromStorage());
  const [view, setView] = useState('thread'); // 'thread' | 'tracked'
  const fileRef = useRef(null);
  const threadEndRef = useRef(null);

  useEffect(() => {
    const onChanged = (e) => {
      if (!e?.detail) return;
      setPrompt(typeof e.detail.prompt === 'string' ? e.detail.prompt : '');
    };
    window.addEventListener(ASK_CHATGPT_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(ASK_CHATGPT_CHANGED_EVENT, onChanged);
  }, []);

  useEffect(() => {
    const onThread = (e) => {
      if (e?.detail?.messages) setMessages(e.detail.messages);
    };
    window.addEventListener(ASK_THREAD_CHANGED_EVENT, onThread);
    return () => window.removeEventListener(ASK_THREAD_CHANGED_EVENT, onThread);
  }, []);

  useEffect(() => {
    const onAttach = (e) => {
      if (e?.detail?.attachments) setAttachments(e.detail.attachments);
    };
    window.addEventListener(ASK_ATTACHMENTS_CHANGED_EVENT, onAttach);
    return () => window.removeEventListener(ASK_ATTACHMENTS_CHANGED_EVENT, onAttach);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const st = await fetchOpenAiStatus();
        if (!cancelled) setHasKey(Boolean(st?.hasKey));
      } catch {
        if (!cancelled) setHasKey(false);
      }
      try {
        const llm = await fetchLlmStatus();
        if (!cancelled && llm?.prefs) {
          const next = saveAiAuthoringPrefs({
            provider: llm.prefs.provider,
            model: llm.prefs.model,
          });
          setLlmPrefs(next);
        }
      } catch {
        if (!cancelled) setLlmPrefs(loadAiAuthoringPrefs());
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const onSpend = (e) => {
      if (e?.detail) setSpend(e.detail);
    };
    window.addEventListener(ASK_SPEND_CHANGED_EVENT, onSpend);
    return () => window.removeEventListener(ASK_SPEND_CHANGED_EVENT, onSpend);
  }, []);

  useEffect(() => {
    const onTracked = (e) => {
      if (e?.detail?.items) setTracked(e.detail);
    };
    window.addEventListener(ASK_TRACKED_CHANGED_EVENT, onTracked);
    return () => window.removeEventListener(ASK_TRACKED_CHANGED_EVENT, onTracked);
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages, busy]);

  const onPromptChange = useCallback((value) => {
    setPrompt(value);
    updateAskPrompt(value);
  }, []);

  const reportAttachResults = useCallback((results) => {
    const failed = results.find((r) => !r.ok);
    if (!failed) {
      setStatus('');
      return;
    }
    if (failed.reason === 'limit') setStatus(`Up to ${ASK_ATTACHMENT_MAX} images.`);
    else if (failed.reason === 'size') setStatus('Image too large (max 8 MB).');
    else if (failed.reason === 'type') setStatus('Use PNG, JPEG, WebP, or GIF.');
    else setStatus('Could not attach image.');
  }, []);

  const onPickFiles = useCallback((fileList) => {
    if (!fileList?.length) return;
    reportAttachResults(addAskAttachmentFiles(fileList));
  }, [reportAttachResults]);

  const onAskInEditor = useCallback(async () => {
    const text = String(prompt).trim();
    const images = getAskAttachments();
    if (!text && images.length === 0) {
      setStatus('Type a question or attach an image.');
      return;
    }
    setStatus('');
    try {
      const prefs = loadAiAuthoringPrefs();
      setLlmPrefs(prefs);
      const local = isLocalLlmProvider(prefs.provider);

      if (!local) {
        let st;
        try {
          st = await fetchOpenAiStatus();
          setHasKey(Boolean(st?.hasKey));
        } catch {
          setHasKey(false);
          await alert(
            'OpenAI Ask needs the local editor server (npm run dev). Set your API key under Edit → Settings.',
            { title: 'Ask ChatGPT' },
          );
          return;
        }
        if (!st?.hasKey) {
          await alert(
            'No OpenAI API key saved. Edit → Settings → OpenAI → paste a key from platform.openai.com.',
            { title: 'Ask ChatGPT' },
          );
          return;
        }
      } else if (!prefs.model) {
        await alert(
          'Select a local model under Edit → Settings → Local AI before asking.',
          { title: 'Ask' },
        );
        return;
      }

      const userContent = text || '(see attached image)';
      const prior = loadAskThreadFromStorage().messages;
      const nextMessages = [...prior, { role: 'user', content: userContent }];
      const projectContext = buildAskProjectContext({
        world,
        selectedActorIds,
        levelName,
        mode,
        workspace: layout?.workspace,
      });

      setBusy(true);

      const estimate = await estimateLlmChat({
        provider: prefs.provider,
        model: prefs.model,
        messages: nextMessages,
        imageCount: local ? 0 : images.length,
        projectContext,
      });

      const imagePayload = [];
      if (!local) {
        for (const item of images) {
          try {
            const dataUrl = await blobToDataUrl(item.blob);
            if (dataUrl.startsWith('data:image/')) {
              imagePayload.push({ mime: item.mime, dataUrl });
            }
          } catch {
            /* skip */
          }
        }
      }

      appendAskMessage('user', userContent);
      onPromptChange('');
      clearAskAttachments();

      // Ask chat auto-approves spend after estimate (local still goes through confirmSpend).
      const result = await chatLlm({
        estimateId: estimate.estimateId,
        confirmSpend: true,
        images: imagePayload,
      });
      appendAskMessage('assistant', result.reply);
      if (result.usage && !local) setSpend(recordAskUsageSpend(result.usage));
      setStatus(local ? `Local · ${prefs.model}` : '');
    } catch (err) {
      setStatus(String(err?.message || err || 'Ask failed'));
    } finally {
      setBusy(false);
    }
  }, [alert, layout, levelName, mode, onPromptChange, prompt, selectedActorIds, world]);

  const onOpenBrowser = useCallback(async () => {
    setStatus('');
    const result = await sendPromptToChatGPT(prompt, getAskAttachments());
    if (!result.ok) {
      setStatus(result.reason === 'empty'
        ? 'Type a question or attach an image.'
        : 'Could not open ChatGPT.');
      return;
    }
    setStatus(result.opened ? 'ChatGPT opened — paste if needed.' : 'Allow pop-ups, then open chatgpt.com.');
  }, [prompt]);

  const onPaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file && isAskImageFile(file)) files.push(file);
      }
    }
    if (files.length) {
      e.preventDefault();
      reportAttachResults(addAskAttachmentFiles(files));
    }
  }, [reportAttachResults]);

  const onDragOver = useCallback((e) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();
    setDragging(true);
  }, []);

  const onDragLeave = useCallback((e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setDragging(false);
  }, []);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    onPickFiles(e.dataTransfer?.files);
  }, [onPickFiles]);

  const onTrackMessage = useCallback((question, answer) => {
    const result = trackAskAnswer({
      question,
      answer,
      levelName: levelName || '',
    });
    if (!result.entry) {
      setStatus('Nothing to track.');
      return;
    }
    setTracked(result.doc);
    setStatus(result.already ? 'Already tracked.' : 'Tracked — open Tracked to review.');
  }, [levelName]);

  const onUntrack = useCallback((id) => {
    setTracked(untrackAskAnswer(id));
    setStatus('');
  }, []);

  const canAsk = !busy && (String(prompt).trim().length > 0 || attachments.length > 0);
  const showThread = view === 'thread' && (messages.length > 0 || busy);
  const trackedCount = tracked.items?.length || 0;

  const draftMessages = [
    ...messages,
    ...(String(prompt).trim() || attachments.length
      ? [{ role: 'user', content: String(prompt).trim() || '(image)' }]
      : []),
  ];
  const projectContextPreview = buildAskProjectContext({
    world,
    selectedActorIds,
    levelName,
    mode,
    workspace: layout?.workspace,
  });
  const localAsk = isLocalLlmProvider(llmPrefs.provider);
  const liveEst = localAsk
    ? '$0 / Local'
    : formatAskCostUsd(
      estimateAskCostUsd(
        estimateAskTokens(draftMessages, attachments.length, projectContextPreview),
      ),
    );
  const leftUsd = askCreditLeftUsd(spend);
  const selectionHint = selectedActorIds.length
    ? `${selectedActorIds.length} selected`
    : 'nothing selected';

  return (
    <div
      className={`bb-ask-composer bb-ask-composer--${variant}${dragging ? ' is-drop' : ''}`}
      onPaste={onPaste}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      {...tutorialProps('askChatgpt.panel')}
    >
      <div className="bb-ask-composer__tabs" role="tablist" aria-label="Ask views">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'thread'}
          className={`bb-btn bb-btn--ghost bb-btn--tiny${view === 'thread' ? ' is-active' : ''}`}
          onClick={() => setView('thread')}
        >
          Thread
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'tracked'}
          className={`bb-btn bb-btn--ghost bb-btn--tiny${view === 'tracked' ? ' is-active' : ''}`}
          onClick={() => setView('tracked')}
          {...helpProps('askChatgpt.tracked')}
        >
          Tracked{trackedCount ? ` (${trackedCount})` : ''}
        </button>
      </div>

      {showThread && (
        <div className="bb-ask-composer__thread" aria-label="Conversation">
          {messages.map((msg, i) => {
            const isAssistant = msg.role === 'assistant';
            const question = isAssistant ? precedingUserQuestion(messages, i) : '';
            const trackedAlready = isAssistant
              && isAnswerTracked(tracked, question, msg.content);
            return (
              <div
                key={`${msg.role}-${i}-${msg.content.slice(0, 12)}`}
                className={`bb-ask-composer__msg bb-ask-composer__msg--${msg.role}`}
              >
                <div className="bb-ask-composer__msg-head">
                  <div className="bb-ask-composer__msg-role">
                    {isAssistant ? 'Assistant' : 'You'}
                  </div>
                  {isAssistant && (
                    <button
                      type="button"
                      className={`bb-btn bb-btn--ghost bb-btn--tiny${trackedAlready ? ' is-active' : ''}`}
                      disabled={busy}
                      onClick={() => {
                        if (trackedAlready) {
                          const fp = askTrackFingerprint(question, msg.content);
                          const entry = tracked.items.find((item) => item.fingerprint === fp);
                          if (entry) onUntrack(entry.id);
                          return;
                        }
                        onTrackMessage(question, msg.content);
                      }}
                      {...helpProps('askChatgpt.track')}
                    >
                      {trackedAlready ? 'Tracked' : 'Track'}
                    </button>
                  )}
                </div>
                <div className="bb-ask-composer__msg-body">{msg.content}</div>
              </div>
            );
          })}
          {busy && (
            <div className="bb-ask-composer__msg bb-ask-composer__msg--assistant">
              <div className="bb-ask-composer__msg-role">Assistant</div>
              <div className="bb-ask-composer__msg-body">Thinking…</div>
            </div>
          )}
          <div ref={threadEndRef} />
        </div>
      )}

      {view === 'tracked' && (
        <div className="bb-ask-composer__thread bb-ask-composer__tracked" aria-label="Tracked answers">
          {trackedCount === 0 ? (
            <p className="bb-ask-composer__empty">
              No tracked answers yet. Use Track on an assistant reply to save it here.
            </p>
          ) : (
            tracked.items.map((item) => (
              <div key={item.id} className="bb-ask-composer__msg bb-ask-composer__msg--assistant">
                <div className="bb-ask-composer__msg-head">
                  <div className="bb-ask-composer__msg-role">
                    Tracked
                    {item.levelName ? ` · ${item.levelName}` : ''}
                  </div>
                  <button
                    type="button"
                    className="bb-btn bb-btn--ghost bb-btn--tiny"
                    onClick={() => onUntrack(item.id)}
                    {...helpProps('askChatgpt.untrack')}
                  >
                    Untrack
                  </button>
                </div>
                {item.question ? (
                  <div className="bb-ask-composer__msg-q">{item.question}</div>
                ) : null}
                <div className="bb-ask-composer__msg-body">{item.answer}</div>
              </div>
            ))
          )}
        </div>
      )}

      {view === 'thread' && (
        <>
          <textarea
            id={`bb-ask-prompt-${variant}`}
            className="bb-ask-composer__input bb-input"
            value={prompt}
            placeholder="Ask anything… (Enter to send, Shift+Enter for new line)"
            disabled={busy}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent?.isComposing) return;
              e.preventDefault();
              if (canAsk) void onAskInEditor();
            }}
            {...helpProps('askChatgpt.prompt')}
          />

          {attachments.length > 0 && (
            <ul className="bb-ask-composer__thumbs" aria-label="Attached images">
              {attachments.map((item) => (
                <li key={item.id} className="bb-ask-composer__thumb">
                  <img src={item.url} alt={item.name} />
                  <div className="bb-ask-composer__thumb-actions">
                    <button
                      type="button"
                      className="bb-btn bb-btn--ghost bb-btn--tiny"
                      title="Remove"
                      aria-label={`Remove ${item.name}`}
                      disabled={busy}
                      onClick={() => removeAskAttachment(item.id)}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="bb-ask-composer__actions">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              hidden
              onChange={(e) => {
                onPickFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="bb-btn bb-btn--active"
              disabled={!canAsk}
              onClick={() => { void onAskInEditor(); }}
              {...helpProps('askChatgpt.send')}
            >
              Ask
            </button>
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={busy || attachments.length >= ASK_ATTACHMENT_MAX}
              onClick={() => fileRef.current?.click()}
              {...helpProps('askChatgpt.attach')}
            >
              Attach
            </button>
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={!canAsk || busy}
              onClick={() => { void onOpenBrowser(); }}
              {...helpProps('askChatgpt.browser')}
            >
              Browser
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={busy}
                onClick={() => {
                  clearAskThread();
                  setStatus('');
                }}
                {...helpProps('askChatgpt.clearThread')}
              >
                Clear
              </button>
            )}
            {localAsk ? (
              <span className="bb-ask-composer__attach-hint">
                {llmPrefs.provider}
                {llmPrefs.model ? ` · ${llmPrefs.model}` : ' · set model in Settings'}
              </span>
            ) : !hasKey ? (
              <span className="bb-ask-composer__attach-hint">Settings → OpenAI key</span>
            ) : null}
          </div>
        </>
      )}

      {view === 'tracked' && trackedCount > 0 && (
        <div className="bb-ask-composer__actions">
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={() => {
              clearAskTracked();
              setStatus('');
            }}
            {...helpProps('askChatgpt.clearTracked')}
          >
            Clear tracked
          </button>
        </div>
      )}
      <p className="bb-ask-composer__meter" {...helpProps('askChatgpt.meter')}>
        <span title="Sent with each Ask">{selectionHint} · {levelName || 'untitled'}</span>
        <span>Est. {liveEst}</span>
        <span>Spent {formatAskCostUsd(spend.spentUsd)}</span>
        <span>
          {leftUsd != null
            ? `Left ${formatAskCostUsd(leftUsd)}`
            : 'Left — set credits in Settings'}
        </span>
      </p>
      {status ? (
        <p className="bb-ask-composer__status" role="status">{status}</p>
      ) : null}
    </div>
  );
}
