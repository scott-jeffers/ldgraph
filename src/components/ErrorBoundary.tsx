import { Component, type ErrorInfo, type ReactNode } from 'react';
import './ErrorBoundary.css';

/**
 * Last line of defence: if a screen throws while drawing, show a calm panel instead of a
 * blank page. The project is already autosaved in the browser, so reloading brings it back.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; copied: boolean }> {
  state = { error: null as Error | null, copied: false };

  static getDerivedStateFromError(error: Error) {
    return { error, copied: false };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('LDGraph hit an error while drawing', error, info.componentStack);
  }

  private details(): string {
    const e = this.state.error;
    return `LDGraph ${__APP_VERSION__}\n${navigator.userAgent}\n\n${e?.name}: ${e?.message}\n${e?.stack ?? ''}`;
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <div className="crash-panel">
          <h1>Something went wrong on this screen</h1>
          <p>Your project was saved in this browser as you worked, so reloading brings it back as it was a moment ago.</p>
          <div className="crash-actions">
            <button className="crash-primary" onClick={() => location.reload()} autoFocus>
              Reload LDGraph
            </button>
            <button
              onClick={() =>
                void navigator.clipboard?.writeText(this.details()).then(
                  () => this.setState({ copied: true }),
                  () => {},
                )
              }
            >
              {this.state.copied ? 'Copied' : 'Copy error details'}
            </button>
          </div>
          <p className="crash-note">
            To report it, paste the details into a new issue on <a href="https://github.com/scott-jeffers/ldgraph/issues" target="_blank" rel="noreferrer">GitHub</a>. They hold no data from your tables.
          </p>
        </div>
      </div>
    );
  }
}
