type Tone = "good" | "warn" | "bad" | "idle";

const TONES: Record<string, Tone> = {
  running: "good",
  live: "good",
  backoff: "warn",
  building: "warn",
  queued: "warn",
  errored: "bad",
  failed: "bad",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${TONES[status] ?? "idle"}`}>{status}</span>;
}
