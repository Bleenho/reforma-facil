import type { MetadataRoute } from "next";

/** Deixa o site instalável como aplicativo ("Adicionar à tela de início"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "De Forma Rápida",
    short_name: "De Forma Rápida",
    description: "Orçamentos de reforma, limpeza, frete e guincho para o seu imóvel.",
    lang: "pt-BR",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#070b12",
    theme_color: "#070b12",
    icons: [
      { src: "/marca/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/marca/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
