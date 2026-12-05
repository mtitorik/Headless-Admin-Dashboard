"use client";

import * as React from "react";
import { Upload, CheckCircle2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";

export function ImageUploader({
  value,
  onChange,
  folder = "cms",
  label = "Upload Image (Auto WebP)",
}: {
  value: string;
  onChange: (url: string) => void;
  folder?: string;
  label?: string;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [meta, setMeta] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("folder", folder);
      form.append("kind", "image");

      const data = await adminFetch<{
        url: string;
        width: number;
        height: number;
        sizeBytes: number;
      }>("/api/admin/media/upload", {
        method: "POST",
        body: form,
      });

      onChange(data.url);
      setMeta(
        `WebP ${data.width}×${data.height} (${(data.sizeBytes / 1024).toFixed(1)} KB)`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" />
          {uploading ? "Converting to WebP..." : label}
        </Button>
        {meta ? (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {meta}
          </span>
        ) : null}
      </div>
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary/50 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Preview"
            className="h-12 w-20 rounded-lg object-cover"
          />
          <span className="truncate text-xs text-muted-foreground">{value}</span>
        </div>
      ) : null}
      {error ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : null}
    </div>
  );
}
