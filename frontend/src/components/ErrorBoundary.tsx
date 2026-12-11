import { Component, type ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid h-dvh place-items-center px-6 text-center">
        <div>
          <h1 className="text-2xl font-bold">This page hit a problem</h1>
          <p className="mt-2 text-slate">Your documents are safe. Reload to continue.</p>
          <button onClick={() => location.reload()} className="mt-5 rounded-field bg-cobalt px-4 py-2 font-bold text-white">
            Reload
          </button>
        </div>
      </div>
    );
  }
}
