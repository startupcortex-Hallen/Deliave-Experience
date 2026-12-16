import { Capacitor, registerPlugin } from "@capacitor/core";
import { BleClient, type BleDevice } from "@capacitor-community/bluetooth-le";
import {
  escolherCaracteristicaImpressora,
  type PreferenciaCaracteristica,
} from "./ble-characteristic";
import {
  COMMON_PRINTER_SERVICES,
  bytesParaBase64,
  delay,
  type PrinterDevice,
  type SavedPrinter,
} from "./services";

type ClassicDevice = { address: string; name?: string | null };

type ThermalPrinterPlugin = {
  listDevices(): Promise<{ devices: ClassicDevice[] }>;
  connect(options: { address: string }): Promise<{ name?: string | null }>;
  write(options: { data: string }): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): Promise<{ connected: boolean }>;
};

const ThermalPrinter = registerPlugin<ThermalPrinterPlugin>("ThermalPrinter");

let bleConnection: { deviceId: string; serviceUuid: string; characteristicUuid: string; writeWithoutResponse: boolean } | null = null;
let classicConectado = false;

export function plataformaNativa(): "web" | "android" | "ios" {
  const plataforma = Capacitor.getPlatform();
  if (plataforma === "android" || plataforma === "ios") return plataforma;
  return "web";
}

export function suportaClassicoNativo(): boolean {
  return Capacitor.getPlatform() === "android";
}

async function inicializarBle(): Promise<void> {
  await BleClient.initialize({ androidNeverForLocation: true });
  await BleClient.setDisplayStrings({
    scanning: "Procurando impressoras…",
    noDeviceFound: "Nenhuma impressora encontrada.",
    cancel: "Cancelar",
  });
}

function nomeBle(device: BleDevice): string {
  return device.name?.trim() || "Impressora BLE";
}

async function descobrirCaracteristicaBle(
  deviceId: string,
  preferida?: PreferenciaCaracteristica | null,
): Promise<{
  serviceUuid: string;
  characteristicUuid: string;
  writeWithoutResponse: boolean;
}> {
  const services = await BleClient.getServices(deviceId);
  const escolha = escolherCaracteristicaImpressora(services, preferida);
  if (!escolha) {
    throw new Error(
      "A impressora conectou, mas não expôs uma característica de escrita ESC/POS. Verifique se ela é compatível.",
    );
  }
  return {
    serviceUuid: escolha.serviceUuid,
    characteristicUuid: escolha.caracteristica.uuid,
    writeWithoutResponse: Boolean(escolha.caracteristica.properties.writeWithoutResponse),
  };
}

export async function listarImpressorasClassicas(): Promise<PrinterDevice[]> {
  if (!suportaClassicoNativo()) return [];
  const { devices } = await ThermalPrinter.listDevices();
  return devices
    .filter((device) => Boolean(device.address))
    .map((device) => ({
      id: device.address,
      name: device.name?.trim() || device.address,
      mode: "classic" as const,
      address: device.address,
    }));
}

export async function conectarImpressoraClassica(address: string, width: SavedPrinter["width"]): Promise<SavedPrinter> {
  const resultado = await ThermalPrinter.connect({ address });
  classicConectado = true;
  return {
    id: address,
    name: resultado.name?.trim() || address,
    mode: "classic",
    address,
    width,
  };
}

export async function enviarImpressoraClassica(bytes: Uint8Array): Promise<void> {
  if (!classicConectado) throw new Error("Impressora Bluetooth Clássico não conectada.");
  await ThermalPrinter.write({ data: bytesParaBase64(bytes) });
}

export async function desconectarImpressoraClassica(): Promise<void> {
  try {
    await ThermalPrinter.disconnect();
  } catch {
    // Ignora se já estava desconectado.
  }
  classicConectado = false;
}

async function desconectarDeviceBle(deviceId: string): Promise<void> {
  try {
    await BleClient.disconnect(deviceId);
  } catch {
    // Ignora falha ao desconectar um dispositivo já desconectado.
  }
}

export async function selecionarImpressoraBleNativa(width: SavedPrinter["width"]): Promise<SavedPrinter> {
  await inicializarBle();
  const device = await BleClient.requestDevice({
    services: [],
    optionalServices: [...COMMON_PRINTER_SERVICES],
    displayMode: "list",
  });
  await BleClient.connect(device.deviceId, () => {
    bleConnection = null;
  });
  try {
    const caracteristica = await descobrirCaracteristicaBle(device.deviceId);
    bleConnection = { deviceId: device.deviceId, ...caracteristica };
    return {
      id: device.deviceId,
      name: nomeBle(device),
      mode: "ble",
      serviceUuid: caracteristica.serviceUuid,
      characteristicUuid: caracteristica.characteristicUuid,
      writeWithoutResponse: caracteristica.writeWithoutResponse,
      width,
    };
  } catch (erro) {
    bleConnection = null;
    await desconectarDeviceBle(device.deviceId);
    throw erro;
  }
}

export async function conectarImpressoraBleNativa(saved: SavedPrinter): Promise<SavedPrinter> {
  if (!saved.id) throw new Error("Identificador da impressora BLE ausente.");
  await inicializarBle();
  await BleClient.connect(saved.id, () => {
    bleConnection = null;
  });
  try {
    const caracteristica = await descobrirCaracteristicaBle(saved.id, saved);
    bleConnection = {
      deviceId: saved.id,
      ...caracteristica,
    };
    return {
      ...saved,
      mode: "ble",
      serviceUuid: caracteristica.serviceUuid,
      characteristicUuid: caracteristica.characteristicUuid,
      writeWithoutResponse: caracteristica.writeWithoutResponse,
    };
  } catch (erro) {
    bleConnection = null;
    await desconectarDeviceBle(saved.id);
    throw erro;
  }
}

export async function enviarImpressoraBleNativa(bytes: Uint8Array): Promise<void> {
  const conexao = bleConnection;
  if (!conexao) throw new Error("Impressora BLE não conectada.");
  const { deviceId, serviceUuid, characteristicUuid, writeWithoutResponse } = conexao;
  const tamanho = 20;
  for (let offset = 0; offset < bytes.length; offset += tamanho) {
    const pedaco = bytes.slice(offset, offset + tamanho);
    const view = new DataView(pedaco.buffer, pedaco.byteOffset, pedaco.byteLength);
    if (writeWithoutResponse) {
      await BleClient.writeWithoutResponse(deviceId, serviceUuid, characteristicUuid, view);
    } else {
      await BleClient.write(deviceId, serviceUuid, characteristicUuid, view);
    }
    await delay(30);
  }
}

export async function desconectarImpressoraBleNativa(): Promise<void> {
  if (bleConnection) {
    await desconectarDeviceBle(bleConnection.deviceId);
  }
  bleConnection = null;
}

export async function bleNativoConectado(): Promise<boolean> {
  return Boolean(bleConnection);
}

export async function classicoNativoConectado(): Promise<boolean> {
  return classicConectado;
}
