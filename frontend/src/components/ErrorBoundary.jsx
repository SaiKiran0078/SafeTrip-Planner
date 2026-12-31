import React from "react";

export default class ErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty-state" role="alert">
        <h3>This page failed to load</h3>
        <p>Check your connection, then reload.</p>
        <button className="btn" onClick={() => window.location.reload()}>Reload page</button>
      </div>
    );
  }
}
