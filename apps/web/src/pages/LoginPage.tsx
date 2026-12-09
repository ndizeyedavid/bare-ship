import { Panel } from "../components/ui/Panel.tsx";

export function LoginPage() {
  return (
    <div className="centered stack">
      <h1 className="mono">bare-ship</h1>
      <Panel title="Log in">
        <div className="stack">
          <p>Logging in takes a one-time link. On the server, run:</p>
          <pre className="log" style={{ minHeight: 0 }}>
            node dist/cli/bare-ship.js login-link
          </pre>
          <p className="muted">Open the link it prints within 15 minutes. It works once and keeps this browser logged in for 7 days.</p>
        </div>
      </Panel>
    </div>
  );
}
