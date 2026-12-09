import type { ReactNode } from "react";

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="note error" role="alert">
      {message}
    </p>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="note muted">{children}</p>;
}
