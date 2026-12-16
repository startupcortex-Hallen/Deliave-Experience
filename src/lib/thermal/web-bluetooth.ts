import {
  escolherCaracteristicaImpressora,
  type PreferenciaCaracteristica,
} from "./ble-characteristic";
import {
  COMMON_PRINTER_SERVICES,
  delay,
  type PrinterDevice,
  type SavedPrinter,
} from "./services";

type WebConnection = {
  device: BluetoothDevice;
  characteristic: BluetoothRemoteGATTCharacteristic;
};

let conexao: WebConnection | null = null;
let dispositivoPendente: BluetoothDevice | null = null;

function suportaWebBluetooth(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator && Boolean(navigator.bluetooth);
}

function exigirSuporte() {
  if (!suportaWebBluetooth()) {
    throw new Error(
      "Este navegador não suporta Bluetooth. Use Chrome/Edge no Android ou no computador. No iPhone, use um aplicativo nativo.",
    );
  }
}

function nomeDispositivo(device: BluetoothDevice): string {
  return device.name?.trim() || "Impressora Bluetooth";
}

export function webBluetoothSuportado(): boolean {
  return suportaWebBluetooth();
}

export async function listarImpressorasPareadasWeb(): Promise<PrinterDevice[]> {
  if (!suportaWebBluetooth()) return [];
  const bluetooth = navigator.bluetooth;
  if (typeof bluetooth.getDevices !== "function") return [];
  try {
    const devices = await bluetooth.getDevices();
    return devices.map((device) => ({
      id: device.id,
      name: nomeDispositivo(device),
      mode: "ble" as const,
    }));
  } catch {
    return [];
  }
}

async function descobrirCaracteristica(
  server: BluetoothRemoteGATTServer,
  preferida?: PreferenciaCaracteristica | null,
): Promise<{
  serviceUuid: string;
  characteristic: BluetoothRemoteGATTCharacteristic;
  writeWithoutResponse: boolean;
}> {
  const services = await server.getPrimaryServices();
  const encontrados = await Promise.allSettled(
    services.map(async (service) => ({
      uuid: service.uuid,
      characteristics: await service.getCharacteristics(),
    })),
  );
  const resumos = encontrados.flatMap((resultado) =>
    resultado.status === "fulfilled" ? [resultado.value] : [],
  );
  const escolha = escolherCaracteristicaImpressora(resumos, preferida);
  if (!escolha) {
    throw new Error(
      "A impressora conectou, mas não expôs uma característica de escrita ESC/POS. Ela pode usar Bluetooth Clássico; nesse caso, use o app Android.",
    );
  }
  return {
    serviceUuid: escolha.serviceUuid,
    characteristic: escolha.caracteristica,
    writeWithoutResponse: Boolean(escolha.caracteristica.properties.writeWithoutResponse),
  };
}

async function conectarDevice(
  device: BluetoothDevice,
  preferida?: PreferenciaCaracteristica | null,
): Promise<SavedPrinter> {
  if (!device.gatt) throw new Error("Este dispositivo não oferece conexão GATT.");
  const server = await device.gatt.connect();
  try {
    const { serviceUuid, characteristic, writeWithoutResponse } = await descobrirCaracteristica(
      server,
      preferida,
    );
    conexao = { device, characteristic };
    return {
      id: device.id,
      name: nomeDispositivo(device),
      mode: "ble",
      serviceUuid,
      characteristicUuid: characteristic.uuid,
      writeWithoutResponse,
      width: 80,
    };
  } catch (erro) {
    conexao = null;
    try {
      server.disconnect();
    } catch {
      // Ignora falha ao desconectar um dispositivo já desconectado.
    }
    throw erro;
  }
}

export async function selecionarImpressoraWeb(): Promise<SavedPrinter> {
  exigirSuporte();
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [...COMMON_PRINTER_SERVICES],
  });
  dispositivoPendente = device;
  return conectarDevice(device);
}

export async function conectarImpressoraWeb(saved: SavedPrinter): Promise<SavedPrinter> {
  exigirSuporte();
  let device: BluetoothDevice | null = null;
  if (dispositivoPendente?.id === saved.id) {
    device = dispositivoPendente;
  } else if (typeof navigator.bluetooth.getDevices === "function") {
    try {
      const devices = await navigator.bluetooth.getDevices();
      device = devices.find((item) => item.id === saved.id) ?? null;
    } catch {
      device = null;
    }
  }
  if (!device) {
    throw new Error("A impressora não está mais autorizada. Clique em Procurar e selecione novamente.");
  }
  const conectada = await conectarDevice(device, saved);
  return {
    ...conectada,
    width: saved.width,
  };
}

export async function enviarImpressoraWeb(bytes: Uint8Array): Promise<void> {
  if (!conexao) throw new Error("Impressora Bluetooth não conectada.");
  const { characteristic } = conexao;
  if (conexao.device.gatt && !conexao.device.gatt.connected) {
    throw new Error("A conexão Bluetooth caiu. Reconecte a impressora.");
  }
  const tamanho = 20;
  for (let offset = 0; offset < bytes.length; offset += tamanho) {
    const pedaco = bytes.slice(offset, offset + tamanho);
    if (characteristic.properties.writeWithoutResponse) {
      await characteristic.writeValueWithoutResponse(pedaco);
    } else {
      await characteristic.writeValue(pedaco);
    }
    await delay(30);
  }
}

export async function desconectarImpressoraWeb(): Promise<void> {
  try {
    conexao?.device.gatt?.disconnect();
  } catch {
    // Ignora falha ao desconectar um dispositivo já desconectado.
  }
  conexao = null;
  dispositivoPendente = null;
}

export function webBluetoothConectado(): boolean {
  return Boolean(conexao?.device.gatt?.connected);
}
