import { useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  boundsDeItens,
  boundsDoSetor,
  snapGrade,
  STATUS_MESA_SALAO,
} from "@/lib/salao";
import type { ElementoSalao, FormatoMesa, SetorSalao, StatusMesaSalao } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { MesaCena, SelecaoSalao } from "./SalaoCanvas";

type Props = {
  modo: "cliente" | "editor";
  setores: SetorSalao[];
  mesas: MesaCena[];
  elementos: ElementoSalao[];
  selecionado: SelecaoSalao | null;
  idsAlerta?: ReadonlySet<string>;
  setorDestaque?: string | null;
  onSelecionarMesa?: (id: string) => void;
  onSelecionarElemento?: (id: string) => void;
  onSelecionarSetor?: (id: string) => void;
  onMoverItem?: (tipo: "mesa" | "elemento", id: string, posicaoX: number, posicaoY: number) => void;
  onFimArrasto?: () => void;
  onLimparSelecao?: () => void;
  className?: string;
};

const CORES_ELEMENTO: Record<string, { fill: string; stroke: string }> = {
  parede: { fill: "#8b7e6b", stroke: "#cbbda4" },
  divisoria: { fill: "#5b4030", stroke: "#b18a4a" },
  porta: { fill: "#6f4a33", stroke: "#e0b979" },
  janela: { fill: "#5e777a", stroke: "#c8dfe1" },
  sofa: { fill: "#6a493c", stroke: "#9a7461" },
  lounge: { fill: "#4c3c33", stroke: "#94745c" },
  cadeira: { fill: "#7a6a56", stroke: "#d3c3a8" },
  banco: { fill: "#5c3e2b", stroke: "#a37c58" },
  balcao: { fill: "#543827", stroke: "#b18a4a" },
  bar: { fill: "#4d3222", stroke: "#b18a4a" },
  palco: { fill: "#2b2420", stroke: "#b18a4a" },
  planta: { fill: "#3f5a3f", stroke: "#7e9c77" },
};

function corStatus(status: MesaCena["status"]): { fill: string; stroke: string; texto: string } {
  if (status === "inativa") {
    return { fill: "#33302b", stroke: "#6f6a60", texto: "#9b9488" };
  }
  const info = STATUS_MESA_SALAO[status as StatusMesaSalao];
  if (status === "disponivel") {
    return { fill: "rgba(177, 138, 74, 0.16)", stroke: info.cor, texto: "#f0c674" };
  }
  if (status === "bloqueada") {
    return { fill: "rgba(201, 74, 58, 0.14)", stroke: info.cor, texto: "#e79b90" };
  }
  return { fill: "rgba(58, 56, 52, 0.55)", stroke: info.cor, texto: "#b7ac97" };
}

function formaMesa(formato: FormatoMesa): "circulo" | "retangulo" | "vip" {
  if (formato === "redonda" || formato === "bistro") return "circulo";
  if (formato === "vip") return "vip";
  return "retangulo";
}

export function SalaoPlanta2D({
  modo,
  setores,
  mesas,
  elementos,
  selecionado,
  idsAlerta,
  setorDestaque,
  onSelecionarMesa,
  onSelecionarElemento,
  onSelecionarSetor,
  onMoverItem,
  onFimArrasto,
  onLimparSelecao,
  className,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const moverRef = useRef(onMoverItem);
  moverRef.current = onMoverItem;
  const [arrasto, setArrasto] = useState<{
    tipo: "mesa" | "elemento";
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const bounds = useMemo(
    () =>
      boundsDeItens([
        ...mesas.map((mesa) => ({
          posicao_x: mesa.posicao_x,
          posicao_y: mesa.posicao_y,
          rotacao: mesa.rotacao,
          largura: mesa.largura,
          profundidade: mesa.profundidade,
        })),
        ...elementos.map((elemento) => ({
          posicao_x: elemento.posicao_x,
          posicao_y: elemento.posicao_y,
          rotacao: elemento.rotacao,
          largura: elemento.largura,
          profundidade: elemento.profundidade,
        })),
      ]),
    [mesas, elementos],
  );

  const pad = 1.4;
  const minX = bounds.minX - pad;
  const minY = bounds.minY - pad;
  const larguraView = bounds.largura + pad * 2;
  const profundidadeView = bounds.profundidade + pad * 2;
  const somaY = bounds.minY + bounds.maxY;

  const paraTelaX = (x: number) => x;
  const paraTelaY = (y: number) => somaY - y;

  const converterClienteParaPlano = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const vx = minX + ((clientX - rect.left) / rect.width) * larguraView;
    const vy = minY + ((clientY - rect.top) / rect.height) * profundidadeView;
    return { x: vx, y: somaY - vy };
  };

  const iniciarArrasto = (
    evento: ReactPointerEvent<SVGGElement>,
    tipo: "mesa" | "elemento",
    id: string,
    posicaoX: number,
    posicaoY: number,
  ) => {
    if (modo !== "editor" || !onMoverItem) return;
    const ponto = converterClienteParaPlano(evento.clientX, evento.clientY);
    if (!ponto) return;
    evento.stopPropagation();
    evento.currentTarget.setPointerCapture?.(evento.pointerId);
    setArrasto({
      tipo,
      id,
      offsetX: posicaoX - ponto.x,
      offsetY: posicaoY - ponto.y,
    });
  };

  const mover = (evento: ReactPointerEvent<SVGSVGElement>) => {
    if (!arrasto || !moverRef.current) return;
    const ponto = converterClienteParaPlano(evento.clientX, evento.clientY);
    if (!ponto) return;
    moverRef.current(
      arrasto.tipo,
      arrasto.id,
      snapGrade(ponto.x + arrasto.offsetX),
      snapGrade(ponto.y + arrasto.offsetY),
    );
  };

  const encerrar = () => {
    if (!arrasto) return;
    setArrasto(null);
    onFimArrasto?.();
  };

  const rotulosSetor = useMemo(
    () =>
      setores
        .map((setor) => {
          const boundsSetor = boundsDoSetor(setor.id, mesas, elementos);
          if (!boundsSetor) return null;
          return { setor, bounds: boundsSetor };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [setores, mesas, elementos],
  );

  return (
    <svg
      ref={svgRef}
      viewBox={`${minX} ${minY} ${larguraView} ${profundidadeView}`}
      preserveAspectRatio={modo === "cliente" ? "xMidYMin meet" : "xMidYMid meet"}
      className={cn("h-full w-full select-none", modo === "editor" && "touch-none", className)}
      onPointerMove={mover}
      onPointerUp={encerrar}
      onPointerCancel={encerrar}
      onPointerDown={() => {
        if (modo === "editor") onLimparSelecao?.();
      }}
      role="img"
      aria-label="Planta baixa do salão"
    >
      <defs>
        <pattern id="grade-salao" width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M 1 0 L 0 0 0 1" fill="none" stroke="rgba(233,223,201,0.08)" strokeWidth="0.02" />
        </pattern>
        <radialGradient id="salao-brilho" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stopColor="#3a3228" />
          <stop offset="100%" stopColor="#1b1916" />
        </radialGradient>
      </defs>

      <rect
        x={minX}
        y={minY}
        width={larguraView}
        height={profundidadeView}
        fill="url(#salao-brilho)"
      />
      <rect
        x={minX}
        y={minY}
        width={larguraView}
        height={profundidadeView}
        fill="url(#grade-salao)"
      />

      {rotulosSetor.map(({ setor, bounds: boundsSetor }) => {
        const destaque = setorDestaque === setor.id;
        const x = boundsSetor.centroX;
        const y = paraTelaY(boundsSetor.maxY) + 0.55;
        return (
          <g
            key={setor.id}
            opacity={destaque ? 1 : 0.72}
            onClick={() => onSelecionarSetor?.(setor.id)}
            className={onSelecionarSetor ? "cursor-pointer" : undefined}
          >
            <rect
              x={x - 0.95}
              y={y - 0.3}
              width={1.9}
              height={0.42}
              rx={0.2}
              fill="rgba(23,23,21,0.72)"
              stroke={setor.cor}
              strokeWidth={destaque ? 0.05 : 0.02}
            />
            <text
              x={x}
              y={y - 0.01}
              pointerEvents="none"
              textAnchor="middle"
              fontSize={0.22}
              fontWeight={600}
              fill={setor.cor}
              fontFamily="Figtree, system-ui, sans-serif"
              letterSpacing={0.02}
            >
              {setor.nome.toUpperCase()}
            </text>
          </g>
        );
      })}

      {elementos.map((elemento) => {
        if (!elemento.ativo && modo === "cliente") return null;
        const cores = CORES_ELEMENTO[elemento.tipo] ?? { fill: "#4a4038", stroke: "#8a7a64" };
        const ativo = elemento.ativo;
        const selecionadoItem =
          selecionado?.tipo === "elemento" && selecionado.id === elemento.id;
        const alerta = Boolean(idsAlerta?.has(`elemento:${elemento.id}`));
        const x = paraTelaX(elemento.posicao_x);
        const y = paraTelaY(elemento.posicao_y);
        const largura = Math.max(0.05, elemento.largura);
        const profundidade = Math.max(0.05, elemento.profundidade);
        const stroke = selecionadoItem
          ? "#F0C674"
          : alerta
            ? "#E06B5A"
            : elemento.cor || cores.stroke;
        return (
          <g
            key={elemento.id}
            opacity={ativo ? 1 : 0.35}
            transform={`translate(${x} ${y}) rotate(${-elemento.rotacao})`}
            onPointerDown={(evento) => {
              if (modo !== "editor") return;
              evento.stopPropagation();
              onSelecionarElemento?.(elemento.id);
              iniciarArrasto(evento, "elemento", elemento.id, elemento.posicao_x, elemento.posicao_y);
            }}
            className={modo === "editor" ? "cursor-move" : undefined}
          >
            {elemento.tipo === "planta" ? (
              <>
                <circle r={largura / 2} fill={cores.fill} stroke={stroke} strokeWidth={0.03} />
                <circle r={largura / 4} fill="none" stroke={stroke} strokeWidth={0.02} opacity={0.7} />
              </>
            ) : (
              <rect
                x={-largura / 2}
                y={-profundidade / 2}
                width={largura}
                height={profundidade}
                rx={elemento.tipo === "sofa" || elemento.tipo === "lounge" ? 0.08 : 0.02}
                fill={cores.fill}
                stroke={stroke}
                strokeWidth={selecionadoItem ? 0.06 : 0.025}
                strokeDasharray={elemento.tipo === "janela" ? "0.15 0.08" : undefined}
              />
            )}
          </g>
        );
      })}

      {mesas.map((mesa) => {
        const cores = corStatus(mesa.status);
        const selecionada = selecionado?.tipo === "mesa" && selecionado.id === mesa.id;
        const alerta = Boolean(idsAlerta?.has(`mesa:${mesa.id}`));
        const x = paraTelaX(mesa.posicao_x);
        const y = paraTelaY(mesa.posicao_y);
        const clicavel =
          modo === "editor" || (Boolean(onSelecionarMesa) && mesa.status === "disponivel");
        const stroke = selecionada ? "#F0C674" : alerta ? "#E06B5A" : cores.stroke;
        const forma = formaMesa(mesa.formato);
        const largura = Math.max(0.2, mesa.largura);
        const profundidade = Math.max(0.2, mesa.profundidade);
        const raio = Math.max(largura, profundidade) / 2;
        return (
          <g key={mesa.id} opacity={mesa.status === "inativa" ? 0.45 : 1}>
            <g
              transform={`translate(${x} ${y}) rotate(${-mesa.rotacao})`}
              onPointerDown={(evento) => {
                if (!clicavel) return;
                evento.stopPropagation();
                if (modo === "cliente") {
                  onSelecionarMesa?.(mesa.id);
                  return;
                }
                onSelecionarMesa?.(mesa.id);
                iniciarArrasto(evento, "mesa", mesa.id, mesa.posicao_x, mesa.posicao_y);
              }}
              className={clicavel ? (modo === "editor" ? "cursor-move" : "cursor-pointer") : undefined}
            >
              {forma === "circulo" ? (
                <circle
                  r={raio}
                  fill={cores.fill}
                  stroke={stroke}
                  strokeWidth={selecionada ? 0.09 : 0.045}
                  strokeDasharray={mesa.status === "inativa" ? "0.12 0.1" : undefined}
                />
              ) : (
                <rect
                  x={-largura / 2}
                  y={-profundidade / 2}
                  width={largura}
                  height={profundidade}
                  rx={forma === "vip" ? 0.16 : 0.06}
                  fill={cores.fill}
                  stroke={stroke}
                  strokeWidth={selecionada ? 0.09 : 0.045}
                  strokeDasharray={mesa.status === "inativa" ? "0.12 0.1" : undefined}
                />
              )}
              {mesa.status === "bloqueada" ? (
                <g stroke={cores.stroke} strokeWidth={0.045} opacity={0.85}>
                  <line x1={-raio * 0.55} y1={-raio * 0.55} x2={raio * 0.55} y2={raio * 0.55} />
                  <line x1={-raio * 0.55} y1={raio * 0.55} x2={raio * 0.55} y2={-raio * 0.55} />
                </g>
              ) : null}
            </g>
            <text
              x={x}
              y={y - 0.02}
              pointerEvents="none"
              textAnchor="middle"
              fontSize={Math.min(0.24, Math.max(0.15, raio * 0.34))}
              fontWeight={600}
              fill={selecionada ? "#F8E9C9" : cores.texto}
              fontFamily="Figtree, system-ui, sans-serif"
            >
              {mesa.nome}
            </text>
            {modo === "cliente" || selecionada ? (
              <text
                x={x}
                y={y + 0.26}
                pointerEvents="none"
                textAnchor="middle"
                fontSize={0.16}
                fill={cores.texto}
                opacity={0.85}
                fontFamily="Figtree, system-ui, sans-serif"
              >
                {modo === "cliente"
                  ? `${mesa.capacidade} lug · ${STATUS_MESA_SALAO[mesa.status as StatusMesaSalao]?.rotulo ?? "Inativa"}`
                  : `${mesa.formato} · ${Math.round(mesa.rotacao)}°`}
              </text>
            ) : null}
          </g>
        );
      })}

      {selecionado?.tipo === "elemento" && modo === "editor"
        ? (() => {
            const elemento = elementos.find((item) => item.id === selecionado.id);
            if (!elemento) return null;
            return (
              <text
                x={paraTelaX(elemento.posicao_x)}
                y={paraTelaY(elemento.posicao_y) - Math.max(0.25, elemento.profundidade / 2 + 0.2)}
                pointerEvents="none"
                textAnchor="middle"
                fontSize={0.17}
                fill="#F0C674"
                fontFamily="Figtree, system-ui, sans-serif"
              >
                {elemento.nome || elemento.tipo}
              </text>
            );
          })()
        : null}
    </svg>
  );
}

export type { SelecaoSalao };
