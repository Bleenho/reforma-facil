import Link from "next/link";
import { formatDate } from "@/lib/dates";
import { resumoPrestador } from "@/server/avaliacoes/avaliacoes";
import { Stars } from "./stars";

/** Nota média, quantidade e comentários visíveis do prestador (sem contato do autor). */
export async function ResumoPrestador({
  prestadorId,
  page = 1,
  basePath,
}: {
  prestadorId: number;
  page?: number;
  basePath: string;
}) {
  const resumo = await resumoPrestador(prestadorId, page);
  return (
    <section
      aria-labelledby="titulo-avaliacoes"
      className="grid gap-3"
      data-testid="resumo-avaliacoes"
    >
      <h2 id="titulo-avaliacoes" className="text-lg font-semibold">
        Avaliações
      </h2>
      {resumo.media === null ? (
        <p>Ainda sem avaliações.</p>
      ) : (
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-3xl font-bold">{resumo.media.toLocaleString("pt-BR")}</span>
          <Stars value={resumo.media} />
          <span className="text-muted-foreground">({resumo.total} avaliação(ões))</span>
        </p>
      )}
      <ul className="grid gap-3">
        {resumo.items.map((a) => (
          <li key={a.id} className="rounded-md border p-3" data-testid="comentario">
            <p className="flex flex-wrap items-center gap-2">
              <Stars value={a.nota} />
              <span className="text-sm text-muted-foreground">
                {a.autor} · {formatDate(a.createdAt)}
              </span>
            </p>
            {a.comentario ? (
              <p className="mt-1 whitespace-pre-wrap break-words">{a.comentario}</p>
            ) : null}
            {a.resposta ? (
              <div className="mt-2 rounded-md bg-muted/50 p-2 text-sm">
                <p className="font-medium">Resposta do prestador</p>
                <p className="whitespace-pre-wrap break-words">{a.resposta.texto}</p>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {resumo.page < resumo.pages ? (
        <Link
          href={`${basePath}?pagina=${resumo.page + 1}`}
          className="underline underline-offset-4"
        >
          Carregar mais
        </Link>
      ) : null}
    </section>
  );
}
