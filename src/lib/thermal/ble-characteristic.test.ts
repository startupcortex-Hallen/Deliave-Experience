import { describe, expect, it } from "vitest";
import { escolherCaracteristicaImpressora, type BleServicoLike } from "./ble-characteristic";

type CaracteristicaFalsa = {
  uuid: string;
  properties: { write: boolean; writeWithoutResponse: boolean };
};

function servico(
  uuid: string,
  characteristics: Array<{ uuid: string; write?: boolean; writeWithoutResponse?: boolean }>,
): BleServicoLike<CaracteristicaFalsa> {
  return {
    uuid,
    characteristics: characteristics.map((item) => ({
      uuid: item.uuid,
      properties: {
        write: item.write ?? false,
        writeWithoutResponse: item.writeWithoutResponse ?? false,
      },
    })),
  };
}

describe("escolherCaracteristicaImpressora", () => {
  it("ignora o Device Name gravável do GATT padrão e usa o canal da impressora", () => {
    const escolha = escolherCaracteristicaImpressora([
      servico("00001800-0000-1000-8000-00805f9b34fb", [
        { uuid: "00002a00-0000-1000-8000-00805f9b34fb", write: true },
      ]),
      servico("0000ff00-0000-1000-8000-00805f9b34fb", [
        { uuid: "0000ff02-0000-1000-8000-00805f9b34fb", writeWithoutResponse: true },
      ]),
    ]);

    expect(escolha?.serviceUuid).toBe("0000ff00-0000-1000-8000-00805f9b34fb");
    expect(escolha?.caracteristica.uuid).toBe("0000ff02-0000-1000-8000-00805f9b34fb");
  });

  it("prioriza o par salvo ao reconectar", () => {
    const escolha = escolherCaracteristicaImpressora(
      [
        servico("0000ff00-0000-1000-8000-00805f9b34fb", [
          { uuid: "0000ff02-0000-1000-8000-00805f9b34fb", writeWithoutResponse: true },
        ]),
        servico("12345678-1234-1234-1234-1234567890ab", [
          { uuid: "abcdefab-1234-1234-1234-abcdefabcdef", write: true },
        ]),
      ],
      {
        serviceUuid: "12345678-1234-1234-1234-1234567890ab",
        characteristicUuid: "abcdefab-1234-1234-1234-abcdefabcdef",
      },
    );

    expect(escolha?.serviceUuid).toBe("12345678-1234-1234-1234-1234567890ab");
    expect(escolha?.caracteristica.uuid).toBe("abcdefab-1234-1234-1234-abcdefabcdef");
    expect(escolha?.caracteristica.properties.writeWithoutResponse).toBe(false);
  });

  it("descarta preferência salva que aponta para o GATT padrão", () => {
    const escolha = escolherCaracteristicaImpressora(
      [
        servico("00001800-0000-1000-8000-00805f9b34fb", [
          { uuid: "00002a00-0000-1000-8000-00805f9b34fb", write: true },
        ]),
        servico("0000ffe0-0000-1000-8000-00805f9b34fb", [
          { uuid: "0000ffe1-0000-1000-8000-00805f9b34fb", writeWithoutResponse: true },
        ]),
      ],
      {
        serviceUuid: "00001800-0000-1000-8000-00805f9b34fb",
        characteristicUuid: "00002a00-0000-1000-8000-00805f9b34fb",
      },
    );

    expect(escolha?.serviceUuid).toBe("0000ffe0-0000-1000-8000-00805f9b34fb");
    expect(escolha?.caracteristica.uuid).toBe("0000ffe1-0000-1000-8000-00805f9b34fb");
  });

  it("normaliza UUIDs em maiúsculas da preferência salva", () => {
    const escolha = escolherCaracteristicaImpressora(
      [
        servico("0000FF00-0000-1000-8000-00805F9B34FB", [
          { uuid: "0000FF02-0000-1000-8000-00805F9B34FB", writeWithoutResponse: true },
        ]),
      ],
      {
        serviceUuid: "0000ff00-0000-1000-8000-00805f9b34fb",
        characteristicUuid: "0000ff02-0000-1000-8000-00805f9b34fb",
      },
    );

    expect(escolha?.caracteristica.uuid).toBe("0000FF02-0000-1000-8000-00805F9B34FB");
  });

  it("prefere característica conhecida de impressora mesmo com serviço desconhecido", () => {
    const escolha = escolherCaracteristicaImpressora([
      servico("aaaaaaaa-1111-1111-1111-111111111111", [
        { uuid: "0000ff02-0000-1000-8000-00805f9b34fb", write: true },
      ]),
      servico("bbbbbbbb-2222-2222-2222-222222222222", [
        { uuid: "cccccccc-3333-3333-3333-333333333333", writeWithoutResponse: true },
      ]),
    ]);

    expect(escolha?.serviceUuid).toBe("aaaaaaaa-1111-1111-1111-111111111111");
    expect(escolha?.caracteristica.uuid).toBe("0000ff02-0000-1000-8000-00805f9b34fb");
  });

  it("prefere serviço conhecido de impressora a serviço desconhecido", () => {
    const escolha = escolherCaracteristicaImpressora([
      servico("bbbbbbbb-2222-2222-2222-222222222222", [
        { uuid: "cccccccc-3333-3333-3333-333333333333", writeWithoutResponse: true },
      ]),
      servico("0000ffe0-0000-1000-8000-00805f9b34fb", [
        { uuid: "0000ffe1-0000-1000-8000-00805f9b34fb", write: true },
      ]),
    ]);

    expect(escolha?.serviceUuid).toBe("0000ffe0-0000-1000-8000-00805f9b34fb");
  });

  it("devolve a propriedade real de escrita sem resposta", () => {
    const semResposta = escolherCaracteristicaImpressora([
      servico("0000fff0-0000-1000-8000-00805f9b34fb", [
        { uuid: "0000fff2-0000-1000-8000-00805f9b34fb", writeWithoutResponse: true },
      ]),
    ]);
    const comResposta = escolherCaracteristicaImpressora([
      servico("0000fff0-0000-1000-8000-00805f9b34fb", [
        { uuid: "0000fff2-0000-1000-8000-00805f9b34fb", write: true },
      ]),
    ]);

    expect(semResposta?.caracteristica.properties.writeWithoutResponse).toBe(true);
    expect(comResposta?.caracteristica.properties.writeWithoutResponse).toBe(false);
  });

  it("retorna null quando só existem serviços padrão ou características de leitura", () => {
    const escolha = escolherCaracteristicaImpressora([
      servico("0000180f-0000-1000-8000-00805f9b34fb", [
        { uuid: "00002a19-0000-1000-8000-00805f9b34fb" },
      ]),
      servico("0000180a-0000-1000-8000-00805f9b34fb", [
        { uuid: "00002a29-0000-1000-8000-00805f9b34fb", write: true },
      ]),
    ]);

    expect(escolha).toBeNull();
  });
});
