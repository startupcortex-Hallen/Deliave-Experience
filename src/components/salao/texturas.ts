import { useEffect, useMemo } from "react";
import * as THREE from "three";

function rng(seed: number) {
  let estado = seed >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function criarTexturaPiso(estilo: "madeira" | "pedra" | "vip"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const vazio = new THREE.CanvasTexture(canvas);
    return vazio;
  }
  const random = rng(estilo === "madeira" ? 11 : estilo === "pedra" ? 29 : 47);
  const paletas = {
    madeira: {
      base: "#5e3d2a",
      variacoes: ["#68452f", "#563624", "#714c35", "#5a3927", "#7a5239"],
      veio: "rgba(28, 16, 10, 0.26)",
      brilho: "rgba(255, 224, 184, 0.08)",
    },
    pedra: {
      base: "#5b554b",
      variacoes: ["#635d52", "#544e45", "#696256", "#4f4a42", "#5f584d"],
      veio: "rgba(22, 20, 17, 0.22)",
      brilho: "rgba(236, 224, 200, 0.1)",
    },
    vip: {
      base: "#3c2a22",
      variacoes: ["#422f26", "#36251e", "#49332a", "#3a2820", "#513a30"],
      veio: "rgba(15, 10, 8, 0.3)",
      brilho: "rgba(238, 198, 132, 0.08)",
    },
  } as const;
  const paleta = paletas[estilo];
  ctx.fillStyle = paleta.base;
  ctx.fillRect(0, 0, 512, 512);

  if (estilo === "pedra") {
    const lado = 128;
    for (let y = 0; y < 512; y += lado) {
      for (let x = 0; x < 512; x += lado) {
        ctx.fillStyle = paleta.variacoes[Math.floor(random() * paleta.variacoes.length)] ?? paleta.base;
        ctx.fillRect(x + 2, y + 2, lado - 4, lado - 4);
        ctx.fillStyle = paleta.brilho;
        for (let i = 0; i < 8; i += 1) {
          ctx.beginPath();
          ctx.arc(x + random() * lado, y + random() * lado, random() * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.strokeStyle = "rgba(20, 18, 15, 0.55)";
    ctx.lineWidth = 5;
    for (let i = 0; i <= 512; i += lado) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  } else {
    const alturaTábua = 64;
    for (let linha = 0; linha < 512 / alturaTábua; linha += 1) {
      const y = linha * alturaTábua;
      const deslocamento = (linha % 2) * 96 + Math.floor(random() * 30);
      for (let x = -128; x < 512; x += 160) {
        ctx.fillStyle =
          paleta.variacoes[Math.floor(random() * paleta.variacoes.length)] ?? paleta.base;
        ctx.fillRect(x + deslocamento, y, 158, alturaTábua - 2);
        ctx.fillStyle = paleta.brilho;
        ctx.fillRect(x + deslocamento, y + 1, 158, 2);
        ctx.strokeStyle = paleta.veio;
        ctx.lineWidth = 1;
        for (let i = 0; i < 5; i += 1) {
          const gy = y + 10 + random() * (alturaTábua - 20);
          ctx.beginPath();
          ctx.moveTo(x + deslocamento + 6, gy);
          ctx.bezierCurveTo(
            x + deslocamento + 50,
            gy + (random() - 0.5) * 8,
            x + deslocamento + 100,
            gy + (random() - 0.5) * 8,
            x + deslocamento + 152,
            gy + (random() - 0.5) * 5,
          );
          ctx.stroke();
        }
      }
      ctx.fillStyle = "rgba(12, 8, 6, 0.5)";
      ctx.fillRect(0, y + alturaTábua - 2, 512, 2);
    }
  }

  const textura = new THREE.CanvasTexture(canvas);
  textura.wrapS = THREE.RepeatWrapping;
  textura.wrapT = THREE.RepeatWrapping;
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 8;
  textura.needsUpdate = true;
  return textura;
}

export function useTexturasSalao() {
  const texturas = useMemo(
    () => ({
      madeira: criarTexturaPiso("madeira"),
      pedra: criarTexturaPiso("pedra"),
      vip: criarTexturaPiso("vip"),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      texturas.madeira.dispose();
      texturas.pedra.dispose();
      texturas.vip.dispose();
    };
  }, [texturas]);

  return texturas;
}

function quebrarLinhas(ctx: CanvasRenderingContext2D, texto: string, maxLargura: number): string[] {
  const palavras = texto.split(/\s+/);
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of palavras) {
    const candidata = atual ? `${atual} ${palavra}` : palavra;
    if (ctx.measureText(candidata).width <= maxLargura || !atual) {
      atual = candidata;
    } else {
      linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.slice(0, 2);
}

export function criarTexturaRotulo(entrada: {
  titulo: string;
  subtitulo?: string | null;
  cor: string;
  destaque?: boolean;
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 132;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const largura = canvas.width;
  const altura = canvas.height;
  const raio = 28;
  ctx.beginPath();
  ctx.moveTo(raio, 6);
  ctx.lineTo(largura - raio, 6);
  ctx.quadraticCurveTo(largura - 6, 6, largura - 6, raio);
  ctx.lineTo(largura - 6, altura - raio);
  ctx.quadraticCurveTo(largura - 6, altura - 6, largura - raio, altura - 6);
  ctx.lineTo(raio, altura - 6);
  ctx.quadraticCurveTo(6, altura - 6, 6, altura - raio);
  ctx.lineTo(6, raio);
  ctx.quadraticCurveTo(6, 6, raio, 6);
  ctx.closePath();
  ctx.fillStyle = entrada.destaque ? "rgba(23, 23, 21, 0.94)" : "rgba(23, 23, 21, 0.78)";
  ctx.fill();
  ctx.lineWidth = entrada.destaque ? 5 : 3;
  ctx.strokeStyle = entrada.cor;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = entrada.destaque ? "#F3E7CE" : "#E9DFC9";
  const temSubtitulo = Boolean(entrada.subtitulo);
  const fonte = `600 ${temSubtitulo ? 44 : 50}px "Figtree", system-ui, sans-serif`;
  ctx.font = fonte;
  const linhas = quebrarLinhas(ctx, entrada.titulo, largura - 44);
  const baseY = temSubtitulo ? 52 : altura / 2;
  linhas.forEach((linha, indice) => {
    ctx.fillText(linha, largura / 2, baseY + (indice - (linhas.length - 1) / 2) * 46);
  });
  if (entrada.subtitulo) {
    ctx.font = '500 26px "Figtree", system-ui, sans-serif';
    ctx.fillStyle = entrada.cor;
    ctx.fillText(entrada.subtitulo, largura / 2, 102);
  }

  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.needsUpdate = true;
  return textura;
}

export function texturaGradienteSuave(cor: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradiente = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradiente.addColorStop(0, cor);
    gradiente.addColorStop(0.55, `${cor}66`);
    gradiente.addColorStop(1, `${cor}00`);
    ctx.fillStyle = gradiente;
    ctx.fillRect(0, 0, 64, 64);
  }
  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.needsUpdate = true;
  return textura;
}
