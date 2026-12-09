import { useLogStream } from "../../hooks/useLogStream.ts";
import { StatusBadge } from "../ui/StatusBadge.tsx";
import { LogView } from "../ui/LogView.tsx";

export function LogPanel({ slug }: { slug: string }) {
  const stream = useLogStream(slug);
  return (
    <div className="stack">
      <StatusBadge status={stream.connected ? "live" : "reconnecting"} />
      <LogView lines={stream.lines} empty="No output yet." />
    </div>
  );
}
