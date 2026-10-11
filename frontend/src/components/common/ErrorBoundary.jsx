import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    // Errors are reported to the console here. In a
    // production deployment this is where an error-reporting
    // service would be called. Error payloads must never
    // contain credentials, tokens, or private user data.
    console.error('Application error:', error, info?.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="error-boundary" role="alert">
          <div className="container">
            <div className="error-boundary-icon" aria-hidden="true">
              ⚠
            </div>
            <h1 className="error-boundary-title">Something went wrong</h1>
            <p className="error-boundary-description">
              We could not display this page. Your account and cart are safe —
              please refresh the page or try again.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => this.setState({ hasError: false })}
            >
              Try again
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}
