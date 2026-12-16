import { afterEach, describe, expect, it, vi } from "vitest";
import { buscarCoordenadasEndereco, buscarEnderecoPhoton } from "./geocoding";

function feature(props: Record<string, unknown>, coordinates: [number, number]) {
  return {
    type: "Feature",
    properties: props,
    geometry: { type: "Point", coordinates },
  };
}

function resposta(features: unknown[]) {
  return {
    ok: true,
    json: async () => ({ features }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buscarEnderecoPhoton", () => {
  it("descarta resultados fora do Brasil", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          resposta([
            feature(
              { type: "street", name: "Rua A", city: "Lisboa", countrycode: "PT" },
              [-9.1, 38.7],
            ),
            feature(
              { type: "street", name: "Rua A", city: "Bom Despacho", countrycode: "BR" },
              [-45.27, -19.74],
            ),
          ]),
        ),
    );

    const resultados = await buscarEnderecoPhoton("Rua A, Bom Despacho");

    expect(resultados).toHaveLength(1);
    expect(resultados[0]?.cidade).toBe("Bom Despacho");
  });
});

describe("buscarCoordenadasEndereco", () => {
  it("ignora rua homônima de outra cidade e usa a cidade como aproximação", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        resposta([
          feature(
            {
              type: "street",
              name: "Rua Um",
              district: "Santa Clara",
              city: "Uberaba",
              state: "Minas Gerais",
              countrycode: "BR",
            },
            [-47.9, -19.79],
          ),
        ]),
      )
      .mockResolvedValueOnce(resposta([]))
      .mockResolvedValueOnce(
        resposta([
          feature(
            {
              type: "city",
              name: "Piumhi",
              state: "Minas Gerais",
              countrycode: "BR",
            },
            [-45.95, -20.46],
          ),
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    const resultado = await buscarCoordenadasEndereco({
      endereco: "Rua Um",
      bairro: "Santa Clara",
      cidade: "Piumhi",
      estado: "MG",
    });

    expect(resultado?.coordenadas).toEqual({ latitude: -20.46, longitude: -45.95 });
    expect(resultado?.aproximado).toBe(true);
  });

  it("aceita a rua quando a cidade confere", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        resposta([
          feature(
            {
              type: "street",
              name: "Rua A",
              district: "São Vicente",
              city: "Bom Despacho",
              state: "Minas Gerais",
              countrycode: "BR",
            },
            [-45.27, -19.74],
          ),
        ]),
      ),
    );

    const resultado = await buscarCoordenadasEndereco({
      endereco: "Rua A",
      bairro: "Sao Vicente",
      cidade: "Bom Despacho",
      estado: "MG",
    });

    expect(resultado?.coordenadas).toEqual({ latitude: -19.74, longitude: -45.27 });
    expect(resultado?.aproximado).toBe(false);
    expect(resultado?.bairro).toBe("São Vicente");
  });

  it("retorna null quando nenhum resultado pertence à cidade informada", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        resposta([
          feature(
            {
              type: "street",
              name: "Rua Um",
              city: "Uberaba",
              state: "Minas Gerais",
              countrycode: "BR",
            },
            [-47.9, -19.79],
          ),
        ]),
      ),
    );

    const resultado = await buscarCoordenadasEndereco({
      endereco: "Rua Um",
      cidade: "Piumhi",
      estado: "MG",
    });

    expect(resultado).toBeNull();
  });
});
