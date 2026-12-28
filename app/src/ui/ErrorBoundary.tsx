import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto flex h-full max-w-xl flex-col justify-center gap-3 p-8">
        <h1 className="text-title font-semibold">The twin stopped</h1>
        <p>{this.state.error.message}</p>
        <p className="text-ink-2">If this mentions WebGL, turn on hardware acceleration in the browser settings.</p>
        <button className="self-start rounded-sm bg-brand px-4 py-2 font-medium text-on-brand" onClick={() => location.reload()}>Load it again</button>
      </div>
    )
  }
}
