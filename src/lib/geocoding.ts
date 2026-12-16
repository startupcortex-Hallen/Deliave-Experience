import { somenteDigitos } from "./format";

export type Coordenadas = { latitude: number; longitude: number };

export type EnderecoGeocodificado = {
  cep?: string;
  endereco?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  pais?: string;
  rotulo: string;
  coordenadas: Coordenadas;
};

export type BuscaEndereco = {
  cep?: string | null;
  endereco?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
};

export type ResultadoCoordenadas = EnderecoGeocodificado & { aproximado: boolean };

type ViaCepResposta = {
  erro?: boolean | string;
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
};

type PhotonFeature = {
  properties?: Record<string, unknown>;
  geometry?: { coordinates?: unknown };
};

type PhotonResposta = { features?: PhotonFeature[] };

export function formatarCep(valor: string): string {
  const digitos = somenteDigitos(valor).slice(0, 8);
  return digitos.length > 5 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos;
}

export async function buscarCep(cep: string): Promise<{
  cep: string;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
} | null> {
  const digitos = somenteDigitos(cep);
  if (digitos.length !== 8) return null;
  const resposta = await fetch(`https://viacep.com.br/ws/${digitos}/json/`);
  if (!resposta.ok) throw new Error("Não foi possível consultar o CEP.");
  const dados = (await resposta.json()) as ViaCepResposta;
  if (dados.erro === true || dados.erro === "true") return null;
  return {
    cep: formatarCep(dados.cep ?? digitos),
    endereco: dados.logradouro?.trim() || null,
    bairro: dados.bairro?.trim() || null,
    cidade: dados.localidade?.trim() || null,
    estado: dados.uf?.trim() || null,
  };
}

function textoPropriedade(propriedades: Record<string, unknown>, chaves: string[]): string | null {
  for (const chave of chaves) {
    const valor = propriedades[chave];
    if (typeof valor === "string" && valor.trim()) return valor.trim();
    if (typeof valor === "number") return String(valor);
  }
  return null;
}

export function normalizarTexto(valor: string | null | undefined): string {
  return (valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function mesmoTexto(a?: string | null, b?: string | null): boolean {
  const primeiro = normalizarTexto(a);
  const segundo = normalizarTexto(b);
  if (!primeiro || !segundo) return false;
  return primeiro === segundo || primeiro.includes(segundo) || segundo.includes(primeiro);
}

function mapearFeature(feature: PhotonFeature, fallback: string): EnderecoGeocodificado | null {
  const coordenadas = feature.geometry?.coordinates;
  if (!Array.isArray(coordenadas) || coordenadas.length < 2) return null;
  const longitude = Number(coordenadas[0]);
  const latitude = Number(coordenadas[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const props = feature.properties ?? {};
  const tipo = textoPropriedade(props, ["type"]);
  const nome = textoPropriedade(props, ["name"]);
  const ehCidade =
    tipo === "city" || tipo === "town" || tipo === "village" || tipo === "municipality";
  const rua = ehCidade ? null : textoPropriedade(props, ["street", "name"]);
  const numero = textoPropriedade(props, ["housenumber"]);
  const bairro = textoPropriedade(props, ["district", "locality", "city_district"]);
  const cidade =
    textoPropriedade(props, ["city", "town", "village", "municipality"]) ??
    (ehCidade ? nome : null);
  const estado = textoPropriedade(props, ["state"]);
  const cep = textoPropriedade(props, ["postcode"]);
  const pais = textoPropriedade(props, ["countrycode", "country"]);
  const rotulo =
    [rua, numero].filter(Boolean).join(", ") ||
    (ehCidade ? nome : null) ||
    textoPropriedade(props, ["name", "city", "street"]) ||
    fallback;
  return {
    ...(cep ? { cep: formatarCep(cep) } : {}),
    ...(rua ? { endereco: rua } : {}),
    ...(numero ? { numero } : {}),
    ...(bairro ? { bairro } : {}),
    ...(cidade ? { cidade } : {}),
    ...(estado ? { estado } : {}),
    ...(pais ? { pais } : {}),
    rotulo,
    coordenadas: { latitude, longitude },
  };
}

export async function buscarEnderecoPhoton(texto: string): Promise<EnderecoGeocodificado[]> {
  const consulta = texto.trim();
  if (consulta.length < 3) return [];
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(consulta)}&limit=6`;
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error("Busca de endereço indisponível.");
  const dados = (await resposta.json()) as PhotonResposta;
  return (dados.features ?? [])
    .map((feature) => mapearFeature(feature, consulta))
    .filter((item): item is EnderecoGeocodificado => {
      if (!item) return false;
      if (
        item.pais &&
        normalizarTexto(item.pais) !== "br" &&
        !normalizarTexto(item.pais).includes("brasil")
      ) {
        return false;
      }
      return true;
    });
}

export async function reverterCoordenadas(
  latitude: number,
  longitude: number,
): Promise<EnderecoGeocodificado> {
  try {
    const url = `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}&limit=1`;
    const resposta = await fetch(url);
    if (resposta.ok) {
      const dados = (await resposta.json()) as PhotonResposta;
      const primeiro = dados.features?.[0];
      const mapeado = primeiro ? mapearFeature(primeiro, "Local selecionado") : null;
      if (mapeado) return mapeado;
    }
  } catch {
    // O ponto continua válido mesmo se o serviço de reverse geocoding falhar.
  }
  return { rotulo: "Local selecionado", coordenadas: { latitude, longitude } };
}

type ConsultaGeocodificacao = {
  texto: string;
  aproximado: boolean;
  conferirRua: boolean;
};

function montarConsultas(busca: BuscaEndereco | string): ConsultaGeocodificacao[] {
  if (typeof busca === "string") {
    const texto = busca.trim();
    return texto.length >= 3 ? [{ texto, aproximado: true, conferirRua: false }] : [];
  }

  const juntar = (partes: Array<string | null | undefined>) =>
    partes
      .map((parte) => parte?.trim())
      .filter((parte): parte is string => Boolean(parte))
      .join(", ");

  const consultas: ConsultaGeocodificacao[] = [];
  if (busca.endereco) {
    consultas.push({
      texto: juntar([
        busca.endereco,
        busca.numero,
        busca.bairro,
        busca.cidade,
        busca.estado,
        "Brasil",
      ]),
      aproximado: false,
      conferirRua: true,
    });
    consultas.push({
      texto: juntar([busca.endereco, busca.bairro, busca.cidade, busca.estado, "Brasil"]),
      aproximado: false,
      conferirRua: true,
    });
  }
  if (busca.bairro) {
    consultas.push({
      texto: juntar([busca.bairro, busca.cidade, busca.estado, "Brasil"]),
      aproximado: true,
      conferirRua: false,
    });
  }
  if (busca.cidade) {
    consultas.push({
      texto: juntar([busca.cidade, busca.estado, "Brasil"]),
      aproximado: true,
      conferirRua: false,
    });
  }
  if (busca.cep) {
    consultas.push({ texto: busca.cep, aproximado: true, conferirRua: false });
  }

  const vistos = new Set<string>();
  return consultas.filter((consulta) => {
    const chave = normalizarTexto(consulta.texto);
    if (chave.length < 3 || vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

function pontuarResultado(
  resultado: EnderecoGeocodificado,
  busca: BuscaEndereco,
  consulta: ConsultaGeocodificacao,
): number {
  if (
    resultado.pais &&
    normalizarTexto(resultado.pais) !== "br" &&
    !normalizarTexto(resultado.pais).includes("brasil")
  ) {
    return -1;
  }

  if (busca.cidade) {
    if (!mesmoTexto(resultado.cidade, busca.cidade)) return -1;
  }

  if (consulta.conferirRua && busca.endereco) {
    const ruaDoResultado = resultado.endereco ?? resultado.rotulo;
    if (!mesmoTexto(ruaDoResultado, busca.endereco)) return -1;
  }

  let pontuacao = 0;
  if (busca.cidade && mesmoTexto(resultado.cidade, busca.cidade)) pontuacao += 100;
  if (busca.estado && resultado.estado && mesmoTexto(resultado.estado, busca.estado))
    pontuacao += 20;
  if (busca.bairro && resultado.bairro && mesmoTexto(resultado.bairro, busca.bairro))
    pontuacao += 30;
  if (busca.endereco && resultado.endereco && mesmoTexto(resultado.endereco, busca.endereco)) {
    pontuacao += 60;
  }
  if (
    busca.numero &&
    resultado.numero &&
    normalizarTexto(resultado.numero) === normalizarTexto(busca.numero)
  ) {
    pontuacao += 20;
  }
  return pontuacao;
}

export async function buscarCoordenadasEndereco(
  busca: BuscaEndereco | string,
): Promise<ResultadoCoordenadas | null> {
  const alvo: BuscaEndereco = typeof busca === "string" ? { endereco: busca } : busca;
  const consultas = montarConsultas(busca);

  for (const consulta of consultas) {
    try {
      const resultados = await buscarEnderecoPhoton(consulta.texto);
      let melhor: { pontuacao: number; resultado: EnderecoGeocodificado } | null = null;
      for (const resultado of resultados) {
        const pontuacao = pontuarResultado(resultado, alvo, consulta);
        if (pontuacao < 0) continue;
        if (!melhor || pontuacao > melhor.pontuacao) {
          melhor = { pontuacao, resultado };
        }
      }
      if (melhor) {
        return { ...melhor.resultado, aproximado: consulta.aproximado };
      }
    } catch {
      // Tenta a próxima estratégia de busca.
    }
  }

  return null;
}
