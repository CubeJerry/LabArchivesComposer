import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: string }
> {
  state = { error: "" };
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    if (this.state.error)
      return (
        <main className="loading-screen">
          <h1>Composer encountered an error</h1>
          <p>{this.state.error}</p>
          <p>
            Your saved documents remain in this browser. Reload to recover the
            last autosave.
          </p>
          <button onClick={() => location.reload()}>Reload workspace</button>
        </main>
      );
    return this.props.children;
  }
}
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
