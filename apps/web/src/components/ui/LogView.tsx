import { useEffect, useRef } from "react";

const STICK_WITHIN_PX = 40;

export function LogView({ lines, empty }: { lines: string[]; empty: string }) {
  const box = useRef<HTMLPreElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const element = box.current;
    if (element && pinned.current) element.scrollTop = element.scrollHeight;
  }, [lines]);

  const onScroll = () => {
    const element = box.current;
    if (!element) return;
    pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < STICK_WITHIN_PX;
  };

  return (
    <pre className="log" ref={box} onScroll={onScroll} tabIndex={0}>
      {lines.length > 0 ? lines.join("\n") : empty}
    </pre>
  );
}
