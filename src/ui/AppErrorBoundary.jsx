import { Component } from 'react';

const wrap = {
  position: 'fixed',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  padding: 24,
  background: '#14161a',
  color: '#d7dbe0',
  fontFamily: 'system-ui, sans-serif',
  textAlign: 'center',
};
const button = {
  padding: '6px 14px',
  borderRadius: 4,
  border: '1px solid #3a4048',
  background: '#232830',
  color: 'inherit',
  cursor: 'pointer',
};

/**
 * Last-resort boundary: a render error in any panel would otherwise unmount the whole
 * editor and leave a blank page. Unsaved level edits live in memory, so the message
 * says what happened and offers a reload / layout reset instead of silently dying.
 */
export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[BloodBound] UI crashed', error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" style={wrap}>
        <h2 style={{ margin: 0 }}>Something went wrong</h2>
        <p style={{ margin: 0, maxWidth: 560, opacity: 0.8 }}>
          The editor hit an unexpected error and stopped rendering. Unsaved changes may be lost
          if you reload. If this keeps happening after a reload, reset the panel layout.
        </p>
        <code style={{ maxWidth: 640, overflow: 'auto', opacity: 0.7 }}>
          {String(error?.message || error)}
        </code>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={button} onClick={() => window.location.reload()}>
            Reload
          </button>
          <button
            type="button"
            style={button}
            onClick={() => {
              window.location.search = '?resetDock=1';
            }}
          >
            Reset panel layout
          </button>
        </div>
      </div>
    );
  }
}
