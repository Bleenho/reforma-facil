"use client";

import { ErrorScreen } from "@/components/error-screen";

/** Erro inesperado na tela. */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorScreen reset={reset} />;
}
