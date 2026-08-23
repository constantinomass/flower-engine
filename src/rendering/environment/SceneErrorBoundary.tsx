import { Component, type ErrorInfo, type ReactNode } from 'react'

export class SceneErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}

  static getDerivedStateFromError(error: Error) { return { error } }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Audio Plant renderer failed to initialise', error, info)
  }

  render() {
    if (this.state.error) return <div className="scene-failure"><strong>RENDERER DORMANT</strong><span>{this.state.error.message}</span><button onClick={() => window.location.reload()}>Restart habitat</button></div>
    return this.props.children
  }
}
