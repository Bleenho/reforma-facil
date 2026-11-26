"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Uma ou mais datas (até 5), com botão para acrescentar. */
export function DatasField({
  name,
  label,
  required,
}: {
  name: string;
  label: string;
  required?: boolean;
}) {
  const [count, setCount] = useState(1);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {Array.from({ length: count }, (_, i) => (
        <Input
          key={i}
          type="date"
          name={name}
          required={required && i === 0}
          aria-label={`Data ${i + 1}`}
          className="h-11 text-base"
        />
      ))}
      {count < 5 ? (
        <Button
          type="button"
          variant="ghost"
          className="w-fit"
          onClick={() => setCount((c) => c + 1)}
        >
          + Outra data
        </Button>
      ) : null}
    </fieldset>
  );
}
