import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/components/ui/button";

interface CopyTextButtonProps {
  value: string;
  label?: string;
}

export function CopyTextButton({ value, label = "Copy" }: CopyTextButtonProps): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  async function handleCopy(): Promise<void> {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={value.length === 0}
      onClick={() => {
        void handleCopy();
      }}
    >
      {copied ? (
        <>
          <Check className="mr-1 h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          Copied
        </>
      ) : (
        <>
          <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </>
      )}
    </Button>
  );
}
