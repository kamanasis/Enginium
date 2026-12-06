import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (import.meta.env?.DEV) {
      console.warn('Enginium ErrorBoundary caught runtime error:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return typeof this.props.fallback === 'function'
          ? this.props.fallback(() => this.setState({ hasError: false }))
          : this.props.fallback;
      }
      return (
        <div className="ui-empty" role="alert" style={{ padding: '24px' }}>
          <strong>{this.props.title || 'This section encountered an unexpected error'}</strong>
          <span>{this.props.description || 'Other screens and saved vehicle data remain unaffected.'}</span>
          <button
            type="button"
            className="ui-btn ui-btn-quiet"
            style={{ marginTop: '10px' }}
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset?.();
            }}
          >
            {this.props.resetLabel || 'Retry'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
