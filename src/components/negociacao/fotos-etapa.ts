export const MAX_FOTOS_ETAPA_TELA = 6;

/** Envia as fotos de uma etapa, uma por vez (privadas). Devolve quantas falharam. */
export async function enviarFotosDaEtapa(
  pedidoId: number,
  etapaId: number,
  files: File[],
  reduzir: (file: File) => Promise<Blob>,
  onStatus: (texto: string) => void,
): Promise<number> {
  let falhas = 0;
  for (const [i, file] of files.slice(0, MAX_FOTOS_ETAPA_TELA).entries()) {
    onStatus(`Enviando foto ${i + 1} de ${files.length}...`);
    try {
      const body = new FormData();
      body.set("foto", await reduzir(file), "foto.jpg");
      const res = await fetch(`/api/pedidos/${pedidoId}/fotos?etapa=obra&etapaId=${etapaId}`, {
        method: "POST",
        body,
      });
      if (!res.ok) falhas++;
    } catch {
      falhas++;
    }
  }
  return falhas;
}
