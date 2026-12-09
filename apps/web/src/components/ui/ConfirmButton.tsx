import { useEffect, useState } from "react";
import { Button } from "./Button.tsx";

interface ConfirmButtonProps {
  label: string;
  confirmLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}

const DISARM_AFTER_MS = 4000;

export function ConfirmButton({ label, confirmLabel, disabled = false, onConfirm }: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), DISARM_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);

  const click = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    onConfirm();
  };

  return (
    <Button variant="danger" className={armed ? "armed" : ""} disabled={disabled} onClick={click}>
      {armed ? confirmLabel : label}
    </Button>
  );
}
