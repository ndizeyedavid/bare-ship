type Tone = "good" | "warn" | "bad" | "idle";

const TONES: Record<string, Tone> = {
  running: "good",
  static: "good",
  live: "good",
  backoff: "warn",
  building: "warn",
  waiting: "warn",
  queued: "warn",
  errored: "bad",
  failed: "bad",
};

const LABELS: Record<string, string> = { waiting: "building on GitHub", static: "serving files" };

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${TONES[status] ?? "idle"}`}>{LABELS[status] ?? status}</span>;
}
