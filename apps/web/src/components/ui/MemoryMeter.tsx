interface MemoryMeterProps {
  usedMb: number;
  limitMb: number | null;
}

function tone(ratio: number): string {
  if (ratio > 0.9) return "bad";
  return ratio > 0.75 ? "warn" : "";
}

export function MemoryMeter({ usedMb, limitMb }: MemoryMeterProps) {
  if (limitMb === null) return <span className="meter">{usedMb} MiB used</span>;
  const ratio = Math.min(1, usedMb / limitMb);
  return (
    <span className="meter" title="Memory used by everything in this container">
      <span className="meter-track" role="img" aria-label={`${Math.round(ratio * 100)}% of memory used`}>
        <span className={`meter-fill ${tone(ratio)}`} style={{ display: "block", width: `${ratio * 100}%` }} />
      </span>
      {usedMb} / {limitMb} MiB
    </span>
  );
}
