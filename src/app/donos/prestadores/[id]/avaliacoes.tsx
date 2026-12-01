import Link from "next/link";
import { Stars } from "@/components/avaliacao/stars";
import { resumoPrestador } from "@/server/avaliacoes/avaliacoes";

/** Média de avaliações do prestador (visão dos donos), com link para os comentários. */
export async function AvaliacaoResumoDonos({ prestadorId }: { prestadorId: number }) {
  const resumo = await resumoPrestador(prestadorId);
  return (
    <p className="mb-3 flex flex-wrap items-center gap-2 text-sm" data-testid="media-prestador">
      {resumo.media === null ? (
        "Ainda sem avaliações."
      ) : (
        <>
          <strong className="text-base">{resumo.media.toLocaleString("pt-BR")}</strong>
          <Stars value={resumo.media} />
          <span>({resumo.total} avaliação(ões))</span>
        </>
      )}
      <Link
        href={`/donos/comentarios?prestador=${prestadorId}`}
        className="underline underline-offset-4"
      >
        Ver comentários
      </Link>
    </p>
  );
}
