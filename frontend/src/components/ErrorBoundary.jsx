import React from 'react';
import { reportClientError } from '../lib/errorReporting';

// Catches render errors in a page so one broken page doesn't blank the whole
// app, and reports them to the backend. A failed lazy chunk (usually after a
// redeploy) gets a reload button instead.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    reportClientError(error, { kind: 'render', componentStack: info?.componentStack });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = /Loading chunk|dynamically imported module|Failed to fetch dynamically/i.test(String(error?.message));
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center" role="alert">
        <div className="label-mono">{chunk ? 'Update available' : 'Something went wrong'}</div>
        <h1 className="mt-3 font-display text-3xl font-semibold">{chunk ? 'This page has a new version.' : 'This page hit an error.'}</h1>
        <p className="mt-3 text-white/60">{chunk ? 'Reload to get the latest version.' : 'It has been reported. Try reloading, or go back to the dashboard.'}</p>
        <div className="mt-6 flex justify-center gap-2">
          <button className="rounded-full bg-ember-400 px-5 py-2.5 text-sm font-semibold text-ink focus-ring" onClick={() => window.location.reload()}>Reload</button>
          <a href="/dashboard" className="rounded-full border border-white/15 px-5 py-2.5 text-sm focus-ring">Dashboard</a>
        </div>
      </div>
    );
  }
}

export function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" aria-busy="true" aria-label="Loading page">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-ember-400" />
    </div>
  );
}
