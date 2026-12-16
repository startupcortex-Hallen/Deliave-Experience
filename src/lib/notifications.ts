const CHAVE_SOM = "deliave-experience.admin.som.v1";
const EVENTO_SOM = "deliave-experience:som-notificacao";

type AudioContextConstructor = typeof AudioContext;

let contextoAudio: AudioContext | null = null;

function obterContextoAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const construtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  if (!construtor) return null;
  if (!contextoAudio || contextoAudio.state === "closed") {
    try {
      contextoAudio = new construtor();
    } catch {
      return null;
    }
  }
  return contextoAudio;
}

export function prepararAudioNotificacoes(): void {
  const contexto = obterContextoAudio();
  if (contexto?.state === "suspended") {
    void contexto.resume().catch(() => undefined);
  }
}

export function tocarSomNotificacao(): void {
  const contexto = obterContextoAudio();
  if (!contexto) return;

  const tocar = () => {
    const inicio = contexto.currentTime + 0.02;
    const notas = [
      { frequencia: 987.77, deslocamento: 0 },
      { frequencia: 1318.51, deslocamento: 0.16 },
    ];
    for (const nota of notas) {
      const oscilador = contexto.createOscillator();
      const ganho = contexto.createGain();
      const comeco = inicio + nota.deslocamento;
      const fim = comeco + 0.18;
      oscilador.type = "sine";
      oscilador.frequency.setValueAtTime(nota.frequencia, comeco);
      ganho.gain.setValueAtTime(0.0001, comeco);
      ganho.gain.exponentialRampToValueAtTime(0.16, comeco + 0.015);
      ganho.gain.exponentialRampToValueAtTime(0.0001, fim);
      oscilador.connect(ganho);
      ganho.connect(contexto.destination);
      oscilador.start(comeco);
      oscilador.stop(fim + 0.02);
      oscilador.onended = () => {
        oscilador.disconnect();
        ganho.disconnect();
      };
    }
  };

  if (contexto.state === "suspended") {
    void contexto
      .resume()
      .then(tocar)
      .catch(() => undefined);
  } else {
    tocar();
  }
}

export function lerSomNotificacao(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(CHAVE_SOM) !== "off";
  } catch {
    return true;
  }
}

export function salvarSomNotificacao(ativo: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHAVE_SOM, ativo ? "on" : "off");
  } catch {
    // A preferência vale apenas para a sessão se o armazenamento estiver bloqueado.
  }
  window.dispatchEvent(new CustomEvent<boolean>(EVENTO_SOM, { detail: ativo }));
}

export function ouvirSomNotificacao(handler: (ativo: boolean) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const aoEvento = (evento: Event) => handler(Boolean((evento as CustomEvent<boolean>).detail));
  const aoArmazenamento = (evento: StorageEvent) => {
    if (evento.key === CHAVE_SOM) handler(evento.newValue !== "off");
  };
  window.addEventListener(EVENTO_SOM, aoEvento);
  window.addEventListener("storage", aoArmazenamento);
  return () => {
    window.removeEventListener(EVENTO_SOM, aoEvento);
    window.removeEventListener("storage", aoArmazenamento);
  };
}

export type PedidoNotificavel = {
  status: string;
  pagamento_provedor?: string | null;
  status_pagamento?: string | null;
};

export function pedidoParaNotificar(pedido: PedidoNotificavel): boolean {
  if (pedido.status !== "novo") return false;
  if (pedido.pagamento_provedor === "infinitepay") return pedido.status_pagamento === "pago";
  return true;
}
