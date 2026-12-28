"use client";

import Link from "next/link";
import { Camera, ClipboardPen, MapPin, UserRound, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { TextAreaField, TextField } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/password-field";
import { Label } from "@/components/ui/label";
import { createPedidoAction, type CreatePedidoState } from "./actions";
import { resizeImage } from "./resize-image";
import {
  aplicarValores,
  apagarRascunho,
  chaveRascunho,
  guardarRascunho,
  lerRascunho,
  valoresDoForm,
} from "./rascunho";

type Pergunta = {
  id: number;
  texto: string;
  tipo: "texto_curto" | "texto_longo" | "numero" | "sim_nao" | "opcoes";
  obrigatoria: boolean;
  opcoes: string[];
};

const PRAZOS = [
  { value: "urgente", label: "O quanto antes" },
  { value: "uma_semana", label: "Em até 1 semana" },
  { value: "um_mes", label: "Em até 1 mês" },
  { value: "sem_pressa", label: "Sem pressa" },
];

const MAX_FOTOS = 6;

/** Opção de rádio em formato de "chip" grande, fácil de tocar. */
const OPCAO =
  "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 transition-colors hover:border-primary/50 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50";

function Bloco({
  icon: Icon,
  titulo,
  children,
}: {
  icon: typeof MapPin;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid min-w-0 grid-cols-1 gap-5 rounded-2xl border bg-card/60 p-4 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-brand">
          <Icon className="size-4.5" aria-hidden />
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function PerguntaField({ p }: { p: Pergunta }) {
  const name = `resposta_${p.id}`;
  const label = `${p.texto}${p.obrigatoria ? "" : " (opcional)"}`;
  if (p.tipo === "texto_longo")
    return <TextAreaField name={name} label={label} required={p.obrigatoria} maxLength={1000} />;
  if (p.tipo === "numero") {
    return (
      <TextField
        name={name}
        label={label}
        required={p.obrigatoria}
        inputMode="decimal"
        maxLength={20}
      />
    );
  }
  if (p.tipo === "sim_nao" || p.tipo === "opcoes") {
    const options =
      p.tipo === "sim_nao"
        ? [
            { v: "sim", l: "Sim" },
            { v: "nao", l: "Não" },
          ]
        : p.opcoes.map((o) => ({ v: o, l: o }));
    return (
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{label}</legend>
        {options.map((o) => (
          <label key={o.v} className={OPCAO}>
            <input
              type="radio"
              name={name}
              value={o.v}
              required={p.obrigatoria}
              className="size-5 accent-primary"
            />
            {o.l}
          </label>
        ))}
      </fieldset>
    );
  }
  return <TextField name={name} label={label} required={p.obrigatoria} maxLength={200} />;
}

export function OrcamentoForm({
  subsegmentoId,
  perguntas,
  cidades,
  logado,
  voltarPara,
  fotosIniciais,
}: {
  subsegmentoId: number;
  perguntas: Pergunta[];
  cidades: { id: number; nome: string; uf: string }[];
  /** Cliente já logado: não vê a etapa de conta. */
  logado: boolean;
  /** Endereço desta página, para o "Já tenho conta" voltar para cá. */
  voltarPara: string;
  /** Fotos que já estão no rascunho do navegador (lidas pelo cookie, no servidor). */
  fotosIniciais: number[];
}) {
  const [state, action, pending] = useActionState<CreatePedidoState, FormData>(createPedidoAction, {
    error: null,
  });
  const formRef = useRef<HTMLFormElement>(null);
  const valoresRef = useRef<Record<string, string>>({});
  const storageKey = chaveRascunho(subsegmentoId);
  const [fotos, setFotos] = useState<number[]>(fotosIniciais);
  const [enviando, setEnviando] = useState(0);
  const [fotoErro, setFotoErro] = useState<string | null>(null);

  // Ao abrir (ou voltar de "Já tenho conta"): devolve o que o cliente já tinha preenchido.
  useEffect(() => {
    const form = formRef.current;
    const guardado = lerRascunho(storageKey);
    if (form && guardado) {
      aplicarValores(form, guardado);
      valoresRef.current = { ...guardado };
    }
  }, [storageKey]);

  // O React limpa o formulário depois de cada envio; se deu erro, recoloca o que estava digitado.
  useEffect(() => {
    if (!state.error || !formRef.current) return;
    aplicarValores(formRef.current, valoresRef.current);
    guardarRascunho(storageKey, valoresRef.current);
  }, [state, storageKey]);

  function lembrar() {
    const form = formRef.current;
    if (!form) return;
    valoresRef.current = valoresDoForm(form);
    guardarRascunho(storageKey, valoresRef.current);
  }

  async function enviarFotos(escolhidas: File[]) {
    const vagas = MAX_FOTOS - fotos.length;
    setFotoErro(
      escolhidas.length > vagas
        ? `Escolha no máximo ${MAX_FOTOS} fotos. Ficaram só as que cabiam.`
        : null,
    );
    for (const file of escolhidas.slice(0, Math.max(0, vagas))) {
      setEnviando((n) => n + 1);
      try {
        const body = new FormData();
        body.set("foto", await resizeImage(file), "foto.jpg");
        const res = await fetch("/api/rascunhos/fotos", { method: "POST", body });
        const json = (await res.json().catch(() => ({}))) as { id?: number; erro?: string };
        if (res.ok && json.id) setFotos((cur) => [...cur, json.id!]);
        else setFotoErro(json.erro ?? "Não deu para enviar uma das fotos. Tente de novo.");
      } catch {
        setFotoErro("Não deu para enviar uma das fotos. Confira a internet e tente de novo.");
      } finally {
        setEnviando((n) => n - 1);
      }
    }
  }

  async function tirarFoto(id: number) {
    const res = await fetch(`/api/rascunhos/fotos/${id}`, { method: "DELETE" });
    if (res.ok || res.status === 404) setFotos((cur) => cur.filter((f) => f !== id));
  }

  return (
    <form
      ref={formRef}
      action={(formData) => {
        apagarRascunho(storageKey);
        return action(formData);
      }}
      onChange={lembrar}
      className="grid grid-cols-1 gap-5"
    >
      <FormMessage error={state.error} />
      <input type="hidden" name="subsegmentoId" value={subsegmentoId} />

      <Bloco icon={MapPin} titulo="Onde é o serviço">
        <div className="grid gap-2">
          <Label htmlFor="cidadeId">Cidade</Label>
          <select
            id="cidadeId"
            name="cidadeId"
            required
            defaultValue=""
            className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <option value="" disabled>
              Escolha a cidade
            </option>
            {cidades.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}/{c.uf}
              </option>
            ))}
          </select>
        </div>
        <TextField
          name="bairro"
          label="Bairro"
          required
          maxLength={80}
          autoComplete="address-level3"
        />
      </Bloco>

      <Bloco icon={ClipboardPen} titulo="Sobre o serviço">
        <TextAreaField
          name="descricao"
          label="O que você precisa?"
          required
          maxLength={2000}
          rows={4}
          hint="Conte com suas palavras: o que fazer, tamanho, material, se há urgência."
        />

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Para quando?</legend>
          {PRAZOS.map((p) => (
            <label key={p.value} className={OPCAO}>
              <input
                type="radio"
                name="prazo"
                value={p.value}
                required
                className="size-5 accent-primary"
              />
              {p.label}
            </label>
          ))}
        </fieldset>

        {perguntas.map((p) => (
          <PerguntaField key={p.id} p={p} />
        ))}
      </Bloco>

      <Bloco icon={Camera} titulo="Fotos">
        <div className="grid gap-3">
          <Label htmlFor="fotos">Fotos (opcional, até {MAX_FOTOS})</Label>
          <input
            id="fotos"
            type="file"
            accept="image/*"
            multiple
            disabled={fotos.length >= MAX_FOTOS}
            className="w-full min-w-0 rounded-xl border border-dashed bg-card p-3 text-base file:mr-3 file:h-11 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:font-semibold file:text-primary-foreground"
            onChange={(e) => {
              const chosen = Array.from(e.target.files ?? []).filter(
                (f) => f.type.startsWith("image/") || f.name.match(/\.(heic|heif)$/i),
              );
              e.target.value = "";
              void enviarFotos(chosen);
            }}
          />
          <p className="text-sm text-muted-foreground">
            {enviando > 0
              ? "Enviando foto..."
              : fotos.length > 0
                ? `${fotos.length} foto(s) pronta(s).`
                : "Tire fotos do local ou escolha da galeria."}{" "}
            Só o prestador que pegar o pedido e os donos veem.
          </p>
          {fotos.length > 0 ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {fotos.map((id, i) => (
                <li key={id} className="relative aspect-square overflow-hidden rounded-lg border">
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto temporária servida pelo app, só a quem tem o cookie */}
                  <img
                    src={`/api/rascunhos/fotos/${id}`}
                    alt={`Foto ${i + 1}`}
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Tirar a foto ${i + 1}`}
                    onClick={() => void tirarFoto(id)}
                    className="absolute top-1 right-1 flex size-10 items-center justify-center rounded-full bg-black/70 text-white"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <FormMessage error={fotoErro} />
        </div>
      </Bloco>

      {logado ? null : (
        <Bloco icon={UserRound} titulo="Seus dados">
          <p className="text-sm text-muted-foreground">
            Para o prestador falar com você e para acompanhar o pedido. Já tem conta?{" "}
            <Link
              href={`/cliente/entrar?next=${encodeURIComponent(voltarPara)}`}
              className="font-semibold text-foreground underline underline-offset-4"
            >
              Já tenho conta
            </Link>{" "}
            (o que você preencheu fica salvo).
          </p>
          <TextField name="nome" label="Seu nome" required maxLength={120} autoComplete="name" />
          <TextField
            name="telefone"
            label="WhatsApp"
            type="tel"
            required
            maxLength={20}
            inputMode="tel"
            autoComplete="tel"
            placeholder="(11) 98765-4321"
          />
          <TextField
            name="email"
            label="E-mail"
            type="email"
            required
            maxLength={254}
            inputMode="email"
            autoComplete="email"
          />
          <PasswordField
            name="senha"
            label="Crie uma senha"
            autoComplete="new-password"
            hint="Pelo menos 10 caracteres. Depois você entra com e-mail e senha."
          />
        </Bloco>
      )}

      <div className="sticky bottom-0 -mx-4 border-t bg-background/90 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="submit" disabled={pending || enviando > 0} size="lg" className="w-full">
          {pending ? "Enviando pedido..." : enviando > 0 ? "Enviando fotos..." : "Pedir orçamento"}
        </Button>
      </div>
    </form>
  );
}
