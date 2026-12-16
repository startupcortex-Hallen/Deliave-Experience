import { COMMON_PRINTER_SERVICES, PRINTER_WRITE_CHARACTERISTICS } from "./services";

export type BleCaracteristicaLike = {
  uuid: string;
  properties: {
    write: boolean;
    writeWithoutResponse: boolean;
  };
};

export type BleServicoLike<T extends BleCaracteristicaLike = BleCaracteristicaLike> = {
  uuid: string;
  characteristics: readonly T[];
};

export type PreferenciaCaracteristica = {
  serviceUuid?: string | null;
  characteristicUuid?: string | null;
};

export type CaracteristicaEscolhida<T extends BleCaracteristicaLike> = {
  serviceUuid: string;
  caracteristica: T;
};

const SERVICOS_GATT_PADRAO = new Set([
  "00001800-0000-1000-8000-00805f9b34fb",
  "00001801-0000-1000-8000-00805f9b34fb",
  "0000180a-0000-1000-8000-00805f9b34fb",
  "0000180f-0000-1000-8000-00805f9b34fb",
]);

const SERVICOS_IMPRESSORA = new Set(COMMON_PRINTER_SERVICES.map(normalizarUuid));
const CARACTERISTICAS_IMPRESSORA = new Set(PRINTER_WRITE_CHARACTERISTICS.map(normalizarUuid));

export function normalizarUuid(uuid: string): string {
  return uuid.trim().toLowerCase();
}

function gravavel(caracteristica: BleCaracteristicaLike): boolean {
  return Boolean(caracteristica.properties.write || caracteristica.properties.writeWithoutResponse);
}

export function escolherCaracteristicaImpressora<T extends BleCaracteristicaLike>(
  services: readonly BleServicoLike<T>[],
  preferida?: PreferenciaCaracteristica | null,
): CaracteristicaEscolhida<T> | null {
  const servicoSalvo = preferida?.serviceUuid ? normalizarUuid(preferida.serviceUuid) : null;
  const caracteristicaSalva = preferida?.characteristicUuid
    ? normalizarUuid(preferida.characteristicUuid)
    : null;

  let melhor: { pontuacao: number; escolha: CaracteristicaEscolhida<T> } | null = null;

  for (const servico of services) {
    const uuidServico = normalizarUuid(servico.uuid);
    if (SERVICOS_GATT_PADRAO.has(uuidServico)) continue;

    for (const caracteristica of servico.characteristics) {
      if (!gravavel(caracteristica)) continue;
      const uuidCaracteristica = normalizarUuid(caracteristica.uuid);

      let pontuacao = 0;
      if (
        servicoSalvo &&
        caracteristicaSalva &&
        uuidServico === servicoSalvo &&
        uuidCaracteristica === caracteristicaSalva
      ) {
        pontuacao += 10000;
      }
      if (CARACTERISTICAS_IMPRESSORA.has(uuidCaracteristica)) pontuacao += 1000;
      if (SERVICOS_IMPRESSORA.has(uuidServico)) pontuacao += 500;
      if (servicoSalvo && uuidServico === servicoSalvo) pontuacao += 200;
      if (caracteristicaSalva && uuidCaracteristica === caracteristicaSalva) pontuacao += 100;
      if (caracteristica.properties.writeWithoutResponse) pontuacao += 10;

      if (!melhor || pontuacao > melhor.pontuacao) {
        melhor = {
          pontuacao,
          escolha: {
            serviceUuid: servico.uuid,
            caracteristica,
          },
        };
      }
    }
  }

  return melhor?.escolha ?? null;
}
