"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ConfirmDeleteButton({
  onConfirm,
  title = "Delete",
  disabled = false,
}: {
  onConfirm: () => void | Promise<void>;
  title?: string;
  disabled?: boolean;
}) {
  const [confirming, setConfirming] = React.useState(false);

  React.useEffect(() => {
    if (!confirming) return;
    const t = window.setTimeout(() => setConfirming(false), 3200);
    return () => window.clearTimeout(t);
  }, [confirming]);

  if (confirming) {
    return (
      <Button
        type="button"
        size="sm"
        variant="destructive"
        disabled={disabled}
        className="h-7 px-2 text-[11px]"
        onClick={() => {
          setConfirming(false);
          void onConfirm();
        }}
      >
        Confirm?
      </Button>
    );
  }

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      title={title}
      disabled={disabled}
      onClick={() => setConfirming(true)}
    >
      <Trash2 className="size-3.5 text-muted-foreground hover:text-rose-500" />
    </Button>
  );
}
