import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";

interface LovableSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}

export function LovableSignInButton({
  onClick,
  disabled = false,
  label = "Continuar com Lovable",
}: LovableSignInButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      onClick={onClick}
      className="h-11 w-full justify-center gap-[10px] px-3 text-[14px] leading-5 font-medium"
    >
      <LovableMark className="size-[18px] shrink-0" />
      <span>{label}</span>
    </Button>
  );
}
