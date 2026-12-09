import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "danger" | "quiet";
}

export function Button({ variant = "default", className = "", type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={`button ${variant} ${className}`.trim()} {...rest} />;
}
