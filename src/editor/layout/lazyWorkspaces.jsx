import { Component, Suspense, lazy } from 'react';
import { WORKSPACE_LOADERS } from './lazyWorkspaceLoaders.js';

export const LazyProjectArtWorkspace = lazy(WORKSPACE_LOADERS.projectArt);
export const LazyAiAssetsWorkspace = lazy(WORKSPACE_LOADERS.ai);
export const LazyCharactersWorkspace = lazy(WORKSPACE_LOADERS.characters);
export const LazyAnimationWorkspace = lazy(WORKSPACE_LOADERS.animation);
export const LazyVideoEditorWorkspace = lazy(WORKSPACE_LOADERS.video);
export const LazyCanvasWorkspace = lazy(WORKSPACE_LOADERS.canvas);

/** Shown while a workspace chunk downloads. Same shell chrome stays visible around it. */
export function WorkspaceLoading({ label = 'workspace' }) {
  return (
    <div className="bb-workspace bb-workspace--loading" role="status" aria-live="polite" data-workspace-loading>
      <p>Loading {label}…</p>
    </div>
  );
}

/** A failed chunk download (offline, stale tab after a deploy) must be visible and recoverable. */
export class WorkspaceLoadBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error(`Workspace "${this.props.label}" failed to load`, error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="bb-workspace bb-workspace--loading" role="alert" data-workspace-load-error>
        <p>The {this.props.label} workspace could not be loaded: {String(error?.message || error)}</p>
        <button type="button" onClick={() => window.location.reload()}>Reload editor</button>
      </div>
    );
  }
}

export function LazyWorkspaceHost({ label, children }) {
  return (
    <WorkspaceLoadBoundary label={label} key={label}>
      <Suspense fallback={<WorkspaceLoading label={label} />}>{children}</Suspense>
    </WorkspaceLoadBoundary>
  );
}
