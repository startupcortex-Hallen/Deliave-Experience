import { ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls, RoundedBox, useCursor } from "@react-three/drei";
import * as THREE from "three";
import { nivelDispositivo, type NivelDispositivo } from "@/lib/device";
import {
  boundsDeItens,
  snapGrade,
  STATUS_MESA_SALAO,
  type BoundsSalao,
} from "@/lib/salao";
import type { ElementoSalao, FormatoMesa, SetorSalao, StatusMesaSalao } from "@/lib/types";
import { criarTexturaRotulo, useTexturasSalao } from "./texturas";

export type StatusMesaCena = StatusMesaSalao | "inativa";

export type MesaCena = {
  id: string;
  nome: string;
  capacidade: number;
  capacidade_min: number;
  setor_id: string | null;
  formato: FormatoMesa;
  posicao_x: number;
  posicao_y: number;
  rotacao: number;
  largura: number;
  profundidade: number;
  altura: number;
  observacoes: string | null;
  status: StatusMesaCena;
  ativo?: boolean;
};

export type CameraSalao = {
  chave: string;
  posicao: [number, number, number];
  alvo: [number, number, number];
};

export type SelecaoSalao = { tipo: "mesa" | "elemento"; id: string };

export type SalaoCanvasProps = {
  modo: "cliente" | "editor";
  setores: SetorSalao[];
  mesas: MesaCena[];
  elementos: ElementoSalao[];
  camera: CameraSalao;
  selecionado: SelecaoSalao | null;
  onSelecionarMesa?: (id: string) => void;
  onSelecionarElemento?: (id: string) => void;
  onLimparSelecao?: () => void;
  onMoverItem?: (tipo: "mesa" | "elemento", id: string, posicaoX: number, posicaoY: number) => void;
  onFimArrasto?: () => void;
  idsAlerta?: ReadonlySet<string>;
  fundo?: string;
};

const RAD = Math.PI / 180;

function formatarStatus(status: StatusMesaCena): string {
  if (status === "inativa") return "Inativa";
  return STATUS_MESA_SALAO[status].rotulo;
}

export default function SalaoCanvas(props: SalaoCanvasProps) {
  const nivel = useMemo(() => nivelDispositivo(), []);
  const bounds = useMemo(
    () =>
      boundsDeItens([
        ...props.mesas.map((mesa) => ({
          posicao_x: mesa.posicao_x,
          posicao_y: mesa.posicao_y,
          rotacao: mesa.rotacao,
          largura: mesa.largura,
          profundidade: mesa.profundidade,
        })),
        ...props.elementos.map((elemento) => ({
          posicao_x: elemento.posicao_x,
          posicao_y: elemento.posicao_y,
          rotacao: elemento.rotacao,
          largura: elemento.largura,
          profundidade: elemento.profundidade,
        })),
      ]),
    [props.mesas, props.elementos],
  );
  const centro = useMemo<[number, number]>(() => [bounds.centroX, bounds.centroY], [bounds]);

  return (
    <Canvas
      dpr={[1, nivel === "alta" ? 1.75 : nivel === "media" ? 1.4 : 1]}
      shadows={nivel !== "baixa"}
      gl={{
        antialias: nivel !== "baixa",
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.04,
      }}
      camera={{
        position: props.camera.posicao,
        fov: 42,
        near: 0.1,
        far: 220,
      }}
      onPointerMissed={() => {
        if (props.modo === "editor") props.onLimparSelecao?.();
      }}
      onCreated={({ gl }) => {
        gl.domElement.style.touchAction = "none";
      }}
    >
      <color attach="background" args={[props.fundo ?? "#131210"]} />
      <fog
        attach="fog"
        args={[
          "#131210",
          Math.max(30, Math.max(bounds.largura, bounds.profundidade) * 2.8),
          Math.max(80, Math.max(bounds.largura, bounds.profundidade) * 5.2),
        ]}
      />
      <CenaSalao {...props} bounds={bounds} centro={centro} nivel={nivel} />
    </Canvas>
  );
}

function CenaSalao({
  modo,
  mesas,
  elementos,
  camera,
  selecionado,
  onSelecionarMesa,
  onSelecionarElemento,
  onMoverItem,
  onFimArrasto,
  idsAlerta,
  bounds,
  centro,
  nivel,
}: SalaoCanvasProps & {
  bounds: BoundsSalao;
  centro: [number, number];
  nivel: NivelDispositivo;
}) {
  const { pointer, camera: cameraThree } = useThree();
  const arrasto = useRef<{ tipo: "mesa" | "elemento"; id: string; offsetX: number; offsetY: number } | null>(
    null,
  );
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const moverRef = useRef(onMoverItem);
  moverRef.current = onMoverItem;
  const fimRef = useRef(onFimArrasto);
  fimRef.current = onFimArrasto;

  const plano = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const intersecao = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const encerrar = () => {
      if (!arrasto.current) return;
      arrasto.current = null;
      ultimo.current = null;
      setArrastando(false);
      fimRef.current?.();
    };
    window.addEventListener("pointerup", encerrar);
    window.addEventListener("pointercancel", encerrar);
    return () => {
      window.removeEventListener("pointerup", encerrar);
      window.removeEventListener("pointercancel", encerrar);
    };
  }, []);

  useFrame(() => {
    const atual = arrasto.current;
    if (!atual || !moverRef.current) return;
    raycaster.setFromCamera(pointer, cameraThree);
    if (!raycaster.ray.intersectPlane(plano, intersecao)) return;
    const alvoX = snapGrade(intersecao.x + centro[0] + atual.offsetX);
    const alvoY = snapGrade(intersecao.z + centro[1] + atual.offsetY);
    if (ultimo.current && ultimo.current.x === alvoX && ultimo.current.y === alvoY) return;
    ultimo.current = { x: alvoX, y: alvoY };
    moverRef.current(atual.tipo, atual.id, alvoX, alvoY);
  });

  const iniciarArrasto = (
    tipo: "mesa" | "elemento",
    id: string,
    evento: ThreeEvent<PointerEvent>,
    posicaoX: number,
    posicaoY: number,
  ) => {
    if (modo !== "editor" || !onMoverItem) return;
    if (!evento.ray.intersectPlane(plano, intersecao)) return;
    arrasto.current = {
      tipo,
      id,
      offsetX: posicaoX - (intersecao.x + centro[0]),
      offsetY: posicaoY - (intersecao.z + centro[1]),
    };
    ultimo.current = { x: posicaoX, y: posicaoY };
    setArrastando(true);
  };

  return (
    <>
      <Iluminacao nivel={nivel} bounds={bounds} />
      <CameraEControles
        camera={camera}
        arrastando={arrastando}
        modo={modo}
        maxDistance={Math.max(38, Math.max(bounds.largura, bounds.profundidade) * 3.6)}
      />
      <Piso bounds={bounds} nivel={nivel} />
      <Pendentes bounds={bounds} nivel={nivel} />
      <group>
        {elementos.map((elemento) => {
          const selecionadoItem = selecionado?.tipo === "elemento" && selecionado.id === elemento.id;
          const interativo = modo === "editor";
          return (
            <Elemento3D
              key={elemento.id}
              elemento={elemento}
              deslocamento={centro}
              selecionado={selecionadoItem}
              alerta={Boolean(idsAlerta?.has(`elemento:${elemento.id}`))}
              interativo={interativo}
              onPointerDown={(evento) => {
                if (!interativo) return;
                evento.stopPropagation();
                onSelecionarElemento?.(elemento.id);
                iniciarArrasto("elemento", elemento.id, evento, elemento.posicao_x, elemento.posicao_y);
              }}
            />
          );
        })}
        {mesas.map((mesa) => {
          const selecionada = selecionado?.tipo === "mesa" && selecionado.id === mesa.id;
          const podeSelecionar =
            modo === "editor" || (Boolean(onSelecionarMesa) && mesa.status === "disponivel");
          return (
            <Mesa3D
              key={mesa.id}
              mesa={mesa}
              deslocamento={centro}
              modo={modo}
              selecionada={selecionada}
              alerta={Boolean(idsAlerta?.has(`mesa:${mesa.id}`))}
              onPointerDown={
                podeSelecionar
                  ? (evento) => {
                      evento.stopPropagation();
                      if (modo === "cliente") {
                        if (mesa.status === "disponivel") onSelecionarMesa?.(mesa.id);
                        return;
                      }
                      onSelecionarMesa?.(mesa.id);
                      iniciarArrasto("mesa", mesa.id, evento, mesa.posicao_x, mesa.posicao_y);
                    }
                  : undefined
              }
            />
          );
        })}
      </group>
    </>
  );
}

function CameraEControles({
  camera,
  arrastando,
  modo,
  maxDistance,
}: {
  camera: CameraSalao;
  arrastando: boolean;
  modo: "cliente" | "editor";
  maxDistance: number;
}) {
  const controleRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera: cameraThree } = useThree();
  const primeira = useRef(true);
  const transicao = useRef<{
    t: number;
    origemPos: THREE.Vector3;
    origemAlvo: THREE.Vector3;
    destinoPos: THREE.Vector3;
    destinoAlvo: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    const controle = controleRef.current;
    if (!controle) return;
    const destinoPos = new THREE.Vector3(...camera.posicao);
    const destinoAlvo = new THREE.Vector3(...camera.alvo);
    if (primeira.current) {
      primeira.current = false;
      cameraThree.position.copy(destinoPos);
      controle.target.copy(destinoAlvo);
      controle.update();
      return;
    }
    transicao.current = {
      t: 0,
      origemPos: cameraThree.position.clone(),
      origemAlvo: controle.target.clone(),
      destinoPos,
      destinoAlvo,
    };
  }, [camera, cameraThree]);

  useEffect(() => {
    const controle = controleRef.current;
    if (!controle) return;
    const cancelar = () => {
      transicao.current = null;
    };
    controle.addEventListener("start", cancelar);
    return () => controle.removeEventListener("start", cancelar);
  }, []);

  useFrame((_, delta) => {
    const atual = transicao.current;
    const controle = controleRef.current;
    if (!atual || !controle) return;
    atual.t = Math.min(1, atual.t + delta / 0.95);
    const suave = 1 - Math.pow(1 - atual.t, 3);
    cameraThree.position.lerpVectors(atual.origemPos, atual.destinoPos, suave);
    controle.target.lerpVectors(atual.origemAlvo, atual.destinoAlvo, suave);
    controle.update();
    if (atual.t >= 1) transicao.current = null;
  });

  return (
    <OrbitControls
      ref={controleRef}
      makeDefault
      enabled={!arrastando}
      enableDamping
      dampingFactor={0.08}
      minDistance={2.2}
      maxDistance={maxDistance}
      maxPolarAngle={Math.PI / 2 - 0.05}
      minPolarAngle={modo === "editor" ? 0.03 : 0.16}
      rotateSpeed={0.65}
      zoomSpeed={0.85}
      panSpeed={0.7}
    />
  );
}

function Iluminacao({ nivel, bounds }: { nivel: NivelDispositivo; bounds: BoundsSalao }) {
  const sombras = nivel !== "baixa";
  const resolucao = nivel === "alta" ? 2048 : 1024;
  const limite = Math.max(bounds.largura, bounds.profundidade) / 2 + 6;
  const luzesPontuais =
    nivel === "baixa"
      ? [[-bounds.largura * 0.2, -bounds.profundidade * 0.16] as const]
      : [
          [-bounds.largura * 0.23, -bounds.profundidade * 0.17] as const,
          [bounds.largura * 0.05, -bounds.profundidade * 0.12] as const,
          [bounds.largura * 0.24, bounds.profundidade * 0.16] as const,
        ];

  return (
    <>
      <hemisphereLight args={["#f3e4c8", "#1d1610", 0.55]} />
      <ambientLight intensity={0.16} color="#ffe8c4" />
      <directionalLight
        castShadow={sombras}
        position={[bounds.largura * 0.25, 13, bounds.profundidade * 0.4]}
        intensity={nivel === "baixa" ? 1.35 : 1.85}
        color="#ffe1b6"
        shadow-mapSize-width={resolucao}
        shadow-mapSize-height={resolucao}
        shadow-camera-left={-limite}
        shadow-camera-right={limite}
        shadow-camera-top={limite}
        shadow-camera-bottom={-limite}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
      {luzesPontuais.map(([x, z], indice) => (
        <pointLight
          key={`${x}-${z}-${indice}`}
          position={[x, 3.15, z]}
          intensity={nivel === "baixa" ? 6 : 10}
          distance={10}
          decay={2}
          color="#ffc98c"
        />
      ))}
      {nivel !== "baixa" ? (
        <Environment resolution={64} frames={1}>
          <Lightformer
            form="rect"
            intensity={1.6}
            color="#ffe0ae"
            position={[0, 7, 0]}
            rotation-x={Math.PI / 2}
            scale={[bounds.largura * 0.7, bounds.profundidade * 0.7, 1]}
          />
          <Lightformer
            form="rect"
            intensity={0.9}
            color="#fff4df"
            position={[0, 4, -bounds.profundidade]}
            scale={[bounds.largura, 3, 1]}
          />
          <Lightformer
            form="rect"
            intensity={0.55}
            color="#d8a465"
            position={[-bounds.largura, 3, 0]}
            rotation-y={Math.PI / 2}
            scale={[5, 4, 1]}
          />
        </Environment>
      ) : null}
    </>
  );
}

function Piso({ bounds, nivel }: { bounds: BoundsSalao; nivel: NivelDispositivo }) {
  const texturas = useTexturasSalao();
  const largura = bounds.largura + 3.4;
  const profundidade = bounds.profundidade + 3.4;
  const textura = useMemo(() => {
    const clone = texturas.madeira.clone();
    clone.repeat.set(largura / 2.4, profundidade / 2.4);
    clone.anisotropy = nivel === "alta" ? 8 : 4;
    clone.needsUpdate = true;
    return clone;
  }, [texturas.madeira, largura, profundidade, nivel]);

  useEffect(() => () => textura.dispose(), [textura]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0]} receiveShadow>
        <planeGeometry args={[largura, profundidade]} />
        <meshStandardMaterial map={textura} roughness={0.76} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.13, 0]} receiveShadow>
        <boxGeometry args={[largura + 0.35, 0.24, profundidade + 0.35]} />
        <meshStandardMaterial color="#1a1714" roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[largura - 0.08, profundidade - 0.08]} />
        <meshBasicMaterial color="#b18a4a" transparent opacity={0.09} />
      </mesh>
    </group>
  );
}

function Pendentes({ bounds, nivel }: { bounds: BoundsSalao; nivel: NivelDispositivo }) {
  const pontos =
    nivel === "baixa"
      ? [[bounds.largura * 0.04, -bounds.profundidade * 0.08] as const]
      : [
          [-bounds.largura * 0.23, -bounds.profundidade * 0.14] as const,
          [bounds.largura * 0.04, -bounds.profundidade * 0.1] as const,
          [bounds.largura * 0.23, bounds.profundidade * 0.15] as const,
        ];
  return (
    <group>
      {pontos.map(([x, z], indice) => (
        <group key={`${indice}-${x}`} position={[x, 0, z]}>
          <mesh position={[0, 3.25, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 1.5, 6]} />
            <meshStandardMaterial color="#1f1b17" roughness={0.5} metalness={0.7} />
          </mesh>
          <mesh position={[0, 2.44, 0]}>
            <coneGeometry args={[0.22, 0.26, 18, 1, true]} />
            <meshStandardMaterial
              color="#2a231c"
              metalness={0.75}
              roughness={0.35}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 2.33, 0]}>
            <sphereGeometry args={[0.085, 12, 12]} />
            <meshStandardMaterial
              color="#ffd99a"
              emissive="#ffbe6a"
              emissiveIntensity={2.4}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

type EventoPonteiro = ThreeEvent<PointerEvent>;

function Mesa3D({
  mesa,
  deslocamento,
  modo,
  selecionada,
  alerta = false,
  onPointerDown,
}: {
  mesa: MesaCena;
  deslocamento: [number, number];
  modo: "cliente" | "editor";
  selecionada: boolean;
  alerta?: boolean;
  onPointerDown?: (evento: EventoPonteiro) => void;
}) {
  const [sobre, setSobre] = useState(false);
  useCursor(sobre && Boolean(onPointerDown));
  const inativa = mesa.status === "inativa";
  const opacidade = inativa ? 0.38 : 1;
  const statusInfo =
    mesa.status === "inativa"
      ? { cor: "#7a7468", rotulo: "Inativa" }
      : STATUS_MESA_SALAO[mesa.status];
  const destaque = modo === "cliente" && mesa.status === "disponivel";
  const corAnel = alerta && !selecionada ? "#E06B5A" : selecionada ? "#F0C674" : statusInfo.cor;
  const desabilitada = modo === "cliente" && mesa.status !== "disponivel";

  const textura = useMemo(
    () =>
      criarTexturaRotulo({
        titulo: mesa.nome,
        subtitulo:
          modo === "cliente"
            ? `${mesa.capacidade} ${mesa.capacidade === 1 ? "lugar" : "lugares"}`
            : `${mesa.formato} · ${alerta ? "Alerta de proximidade" : formatarStatus(mesa.status)}`,
        cor: corAnel,
        destaque: selecionada || destaque,
      }),
    [mesa.nome, mesa.capacidade, mesa.formato, mesa.status, modo, corAnel, selecionada, destaque, alerta],
  );
  useEffect(() => () => textura.dispose(), [textura]);

  const raio = Math.max(mesa.largura, mesa.profundidade) / 2;
  const redonda = mesa.formato === "redonda" || mesa.formato === "bistro";

  return (
    <group
      position={[mesa.posicao_x - deslocamento[0], 0, mesa.posicao_y - deslocamento[1]]}
      rotation={[0, -(mesa.rotacao * RAD), 0]}
      onPointerDown={onPointerDown}
      onPointerOver={(evento) => {
        if (!onPointerDown) return;
        evento.stopPropagation();
        setSobre(true);
      }}
      onPointerOut={() => setSobre(false)}
    >
      <MesaGeometria mesa={mesa} desabilitada={desabilitada} opacidade={opacidade} redonda={redonda} />
      <CadeirasMesa mesa={mesa} desabilitada={desabilitada} opacidade={opacidade} redonda={redonda} />
      <mesh position={[0, 0.026, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[raio + 0.2, raio + 0.255, 48]} />
        <meshBasicMaterial
          color={corAnel}
          transparent
          opacity={selecionada ? 0.95 : destaque ? 0.78 : 0.42}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {alerta ? (
        <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[raio + 0.32, raio + 0.4, 48]} />
          <meshBasicMaterial
            color="#E06B5A"
            transparent
            opacity={0.9}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ) : null}
      {selecionada || destaque ? (
        <mesh position={[0, 0.018, 0]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[raio + 0.55, 40]} />
          <meshBasicMaterial
            color={selecionada ? "#F0C674" : "#B18A4A"}
            transparent
            opacity={selecionada ? 0.18 : 0.08}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ) : null}
      {selecionada && modo === "editor" ? (
        <mesh position={[0, mesa.altura + 0.55, 0]}>
          <ringGeometry args={[0.12, 0.22, 24]} />
          <meshBasicMaterial color="#F0C674" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ) : null}
      <sprite position={[0, mesa.altura + 0.62, 0]} scale={[1.08, 0.45, 1]}>
        <spriteMaterial map={textura} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

function materialMesa(desabilitada: boolean, vip: boolean) {
  if (desabilitada) {
    return { color: "#6d675e", roughness: 0.82, metalness: 0.05 };
  }
  if (vip) {
    return { color: "#4a2f22", roughness: 0.32, metalness: 0.08 };
  }
  return { color: "#68432c", roughness: 0.42, metalness: 0.06 };
}

function MesaGeometria({
  mesa,
  desabilitada,
  opacidade,
  redonda,
}: {
  mesa: MesaCena;
  desabilitada: boolean;
  opacidade: number;
  redonda: boolean;
}) {
  const material = materialMesa(desabilitada, mesa.formato === "vip");
  const transparente = opacidade < 1;
  const altura = Math.max(0.5, mesa.altura);
  const topoY = altura - 0.035;

  if (redonda) {
    const raio = Math.max(0.3, Math.max(mesa.largura, mesa.profundidade) / 2);
    const baseRaio = Math.max(0.2, raio * 0.36);
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, topoY, 0]}>
          <cylinderGeometry args={[raio, raio, 0.07, 36]} />
          <meshStandardMaterial
            {...material}
            transparent={transparente}
            opacity={opacidade}
          />
        </mesh>
        <mesh castShadow position={[0, topoY - 0.05, 0]}>
          <cylinderGeometry args={[raio + 0.015, raio + 0.015, 0.02, 36]} />
          <meshStandardMaterial
            color={desabilitada ? "#777167" : "#B18A4A"}
            metalness={0.75}
            roughness={0.32}
            transparent={transparente}
            opacity={opacidade}
          />
        </mesh>
        <mesh castShadow position={[0, (altura - 0.07) / 2, 0]}>
          <cylinderGeometry args={[0.055, 0.075, Math.max(0.1, altura - 0.07), 14]} />
          <meshStandardMaterial
            color={desabilitada ? "#5f5a52" : "#2b2621"}
            metalness={0.6}
            roughness={0.45}
            transparent={transparente}
            opacity={opacidade}
          />
        </mesh>
        <mesh castShadow receiveShadow position={[0, 0.025, 0]}>
          <cylinderGeometry args={[baseRaio, baseRaio + 0.04, 0.05, 24]} />
          <meshStandardMaterial
            color={desabilitada ? "#5f5a52" : "#2b2621"}
            metalness={0.6}
            roughness={0.45}
            transparent={transparente}
            opacity={opacidade}
          />
        </mesh>
      </group>
    );
  }

  const pernasX = Math.max(0.12, mesa.largura / 2 - 0.12);
  const pernasZ = Math.max(0.12, mesa.profundidade / 2 - 0.12);
  return (
    <group>
      <RoundedBox
        args={[mesa.largura, 0.07, mesa.profundidade]}
        radius={Math.min(0.06, mesa.profundidade / 4)}
        smoothness={2}
        castShadow
        receiveShadow
        position={[0, topoY, 0]}
      >
        <meshStandardMaterial {...material} transparent={transparente} opacity={opacidade} />
      </RoundedBox>
      <RoundedBox
        args={[mesa.largura + 0.025, 0.022, mesa.profundidade + 0.025]}
        radius={Math.min(0.05, mesa.profundidade / 4)}
        smoothness={2}
        position={[0, topoY - 0.052, 0]}
      >
        <meshStandardMaterial
          color={desabilitada ? "#777167" : "#B18A4A"}
          metalness={0.72}
          roughness={0.34}
          transparent={transparente}
          opacity={opacidade}
        />
      </RoundedBox>
      {[
        [-pernasX, -pernasZ],
        [pernasX, -pernasZ],
        [-pernasX, pernasZ],
        [pernasX, pernasZ],
      ].map(([x, z], indice) => (
        <mesh
          key={indice}
          castShadow
          position={[x ?? 0, (altura - 0.07) / 2, z ?? 0]}
        >
          <boxGeometry args={[0.055, Math.max(0.1, altura - 0.07), 0.055]} />
          <meshStandardMaterial
            color={desabilitada ? "#5f5a52" : "#2b2621"}
            metalness={0.62}
            roughness={0.42}
            transparent={transparente}
            opacity={opacidade}
          />
        </mesh>
      ))}
    </group>
  );
}

function posicoesCadeiras(mesa: MesaCena): { x: number; y: number; rot: number }[] {
  const quantidade = Math.max(1, Math.min(Math.trunc(mesa.capacidade) || 1, 10));
  const redonda = mesa.formato === "redonda" || mesa.formato === "bistro";
  const resultado: { x: number; y: number; rot: number }[] = [];
  if (redonda) {
    const raio = Math.max(mesa.largura, mesa.profundidade) / 2 + 0.4;
    for (let i = 0; i < quantidade; i += 1) {
      const angulo = (i / quantidade) * Math.PI * 2 + (quantidade === 2 ? Math.PI / 2 : 0);
      const x = Math.cos(angulo) * raio;
      const y = Math.sin(angulo) * raio;
      resultado.push({ x, y, rot: Math.atan2(-x, -y) });
    }
    return resultado;
  }
  const ladoA = Math.floor(quantidade / 2);
  const ladoB = quantidade - ladoA;
  const espalhar = (n: number, lado: 1 | -1) => {
    for (let i = 0; i < n; i += 1) {
      const fracao = n === 1 ? 0 : i / (n - 1) - 0.5;
      const x = fracao * Math.max(0, mesa.largura - 0.5);
      const y = lado * (mesa.profundidade / 2 + 0.36);
      resultado.push({ x, y, rot: lado === 1 ? Math.PI : 0 });
    }
  };
  if (quantidade === 1) {
    resultado.push({ x: 0, y: mesa.profundidade / 2 + 0.36, rot: Math.PI });
    return resultado;
  }
  espalhar(ladoA, 1);
  espalhar(ladoB, -1);
  return resultado;
}

function Cadeira({
  posicao,
  rotacao,
  escala = 1,
  cor,
  opacidade,
  desabilitada,
}: {
  posicao: [number, number, number];
  rotacao: number;
  escala?: number;
  cor: string;
  opacidade: number;
  desabilitada: boolean;
}) {
  const transparente = opacidade < 1;
  const corFinal = desabilitada ? "#5f5a52" : cor;
  return (
    <group position={posicao} rotation={[0, rotacao, 0]} scale={escala}>
      <mesh castShadow receiveShadow position={[0, 0.46, 0]}>
        <boxGeometry args={[0.42, 0.06, 0.42]} />
        <meshStandardMaterial
          color={corFinal}
          roughness={0.7}
          metalness={0.03}
          transparent={transparente}
          opacity={opacidade}
        />
      </mesh>
      <mesh castShadow position={[0, 0.73, -0.19]}>
        <boxGeometry args={[0.42, 0.44, 0.055]} />
        <meshStandardMaterial
          color={corFinal}
          roughness={0.7}
          metalness={0.03}
          transparent={transparente}
          opacity={opacidade}
        />
      </mesh>
      {[-0.17, 0.17].map((x) => (
        <mesh key={x} castShadow position={[x, 0.22, 0]}>
          <boxGeometry args={[0.04, 0.44, 0.36]} />
          <meshStandardMaterial
            color={desabilitada ? "#4e4a44" : "#2a241f"}
            metalness={0.45}
            roughness={0.5}
            transparent={transparente}
            opacity={opacidade}
          />
        </mesh>
      ))}
    </group>
  );
}

function CadeirasMesa({
  mesa,
  desabilitada,
  opacidade,
  redonda,
}: {
  mesa: MesaCena;
  desabilitada: boolean;
  opacidade: number;
  redonda: boolean;
}) {
  void redonda;
  const cor = mesa.formato === "vip" ? "#7a5a45" : "#cdbb9e";
  const posicoes = useMemo(() => posicoesCadeiras(mesa), [mesa]);
  return (
    <group>
      {posicoes.map((posicao, indice) => (
        <Cadeira
          key={indice}
          posicao={[posicao.x, 0, posicao.y]}
          rotacao={posicao.rot}
          cor={cor}
          opacidade={opacidade}
          desabilitada={desabilitada}
        />
      ))}
    </group>
  );
}

function Elemento3D({
  elemento,
  deslocamento,
  selecionado,
  alerta = false,
  interativo,
  onPointerDown,
}: {
  elemento: ElementoSalao;
  deslocamento: [number, number];
  selecionado: boolean;
  alerta?: boolean;
  interativo: boolean;
  onPointerDown?: (evento: EventoPonteiro) => void;
}) {
  const [sobre, setSobre] = useState(false);
  useCursor(sobre && interativo && Boolean(onPointerDown));
  const opacidade = elemento.ativo ? 1 : interativo ? 0.35 : 0;
  if (opacidade <= 0) return null;
  const transparente = opacidade < 1;

  return (
    <group
      position={[elemento.posicao_x - deslocamento[0], 0, elemento.posicao_y - deslocamento[1]]}
      rotation={[0, -(elemento.rotacao * RAD), 0]}
      onPointerDown={onPointerDown}
      onPointerOver={(evento) => {
        if (!interativo || !onPointerDown) return;
        evento.stopPropagation();
        setSobre(true);
      }}
      onPointerOut={() => setSobre(false)}
    >
      <GeometriaElemento elemento={elemento} opacidade={opacidade} transparente={transparente} />
      {alerta ? (
        <mesh position={[0, Math.max(0.2, elemento.altura / 2), 0]}>
          <boxGeometry
            args={[
              elemento.largura + 0.05,
              Math.max(0.2, elemento.altura) + 0.05,
              elemento.profundidade + 0.05,
            ]}
          />
          <meshBasicMaterial color="#E06B5A" wireframe transparent opacity={0.6} toneMapped={false} />
        </mesh>
      ) : null}
      {selecionado ? (
        <mesh position={[0, Math.max(0.2, elemento.altura / 2), 0]}>
          <boxGeometry
            args={[
              elemento.largura + 0.08,
              Math.max(0.2, elemento.altura) + 0.08,
              elemento.profundidade + 0.08,
            ]}
          />
          <meshBasicMaterial color="#F0C674" wireframe transparent opacity={0.85} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

function GeometriaElemento({
  elemento,
  opacidade,
  transparente,
}: {
  elemento: ElementoSalao;
  opacidade: number;
  transparente: boolean;
}) {
  const cor = elemento.cor || undefined;
  const propsOpacidade = { transparent: transparente, opacity: opacidade };
  const tipo = elemento.tipo;
  const largura = Math.max(0.05, elemento.largura);
  const profundidade = Math.max(0.05, elemento.profundidade);
  const altura = Math.max(0.05, elemento.altura);

  if (tipo === "parede") {
    return (
      <mesh castShadow receiveShadow position={[0, altura / 2, 0]}>
        <boxGeometry args={[largura, altura, profundidade]} />
        <meshStandardMaterial
          color={cor || "#c8baa1"}
          roughness={0.92}
          metalness={0.02}
          {...propsOpacidade}
        />
      </mesh>
    );
  }

  if (tipo === "divisoria") {
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, altura / 2, 0]}>
          <boxGeometry args={[largura, altura, profundidade]} />
          <meshStandardMaterial
            color={cor || "#5b3b29"}
            roughness={0.6}
            metalness={0.05}
            {...propsOpacidade}
          />
        </mesh>
        <mesh position={[0, altura + 0.01, 0]}>
          <boxGeometry args={[largura + 0.02, 0.035, profundidade + 0.02]} />
          <meshStandardMaterial
            color="#B18A4A"
            metalness={0.75}
            roughness={0.3}
            {...propsOpacidade}
          />
        </mesh>
      </group>
    );
  }

  if (tipo === "porta") {
    const alturaParede = 2.8;
    const lintel = Math.max(0, alturaParede - altura);
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, altura / 2, 0]}>
          <boxGeometry args={[largura, altura, 0.05]} />
          <meshStandardMaterial
            color={cor || "#5a3a28"}
            roughness={0.55}
            metalness={0.05}
            {...propsOpacidade}
          />
        </mesh>
        {[-1, 1].map((lado) => (
          <mesh key={lado} castShadow position={[lado * (largura / 2 - 0.03), altura / 2, 0]}>
            <boxGeometry args={[0.09, altura + 0.05, profundidade + 0.03]} />
            <meshStandardMaterial
              color="#3a2a20"
              roughness={0.6}
              metalness={0.1}
              {...propsOpacidade}
            />
          </mesh>
        ))}
        <mesh position={[0, altura + 0.02, 0]}>
          <boxGeometry args={[largura + 0.09, 0.07, profundidade + 0.03]} />
          <meshStandardMaterial color="#3a2a20" roughness={0.6} {...propsOpacidade} />
        </mesh>
        {lintel > 0.02 ? (
          <mesh castShadow receiveShadow position={[0, altura + lintel / 2, 0]}>
            <boxGeometry args={[largura, lintel, profundidade]} />
            <meshStandardMaterial color="#c8baa1" roughness={0.92} {...propsOpacidade} />
          </mesh>
        ) : null}
        <mesh position={[largura / 2 - 0.19, 1.02, 0.055]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial color="#B18A4A" metalness={0.85} roughness={0.25} />
        </mesh>
      </group>
    );
  }

  if (tipo === "janela") {
    const base = 0.9;
    const alturaTotal = 2.8;
    const topoJanela = base + altura;
    const peitoril = base;
    const lintel = Math.max(0, alturaTotal - topoJanela);
    const moldura = 0.065;
    return (
      <group>
        {peitoril > 0.02 ? (
          <mesh castShadow receiveShadow position={[0, peitoril / 2, 0]}>
            <boxGeometry args={[largura, peitoril, profundidade]} />
            <meshStandardMaterial color="#c8baa1" roughness={0.92} {...propsOpacidade} />
          </mesh>
        ) : null}
        {lintel > 0.02 ? (
          <mesh castShadow receiveShadow position={[0, topoJanela + lintel / 2, 0]}>
            <boxGeometry args={[largura, lintel, profundidade]} />
            <meshStandardMaterial color="#c8baa1" roughness={0.92} {...propsOpacidade} />
          </mesh>
        ) : null}
        <mesh position={[0, base + altura / 2, 0]}>
          <boxGeometry args={[largura - moldura * 2, altura - moldura * 2, 0.025]} />
          <meshStandardMaterial
            color="#bfd3d4"
            roughness={0.12}
            metalness={0.25}
            transparent
            opacity={0.38 * opacidade}
            emissive="#ffd7a0"
            emissiveIntensity={0.22}
          />
        </mesh>
        {[-1, 1].map((lado) => (
          <mesh key={lado} position={[lado * (largura / 2 - moldura / 2), base + altura / 2, 0]}>
            <boxGeometry args={[moldura, altura, profundidade + 0.01]} />
            <meshStandardMaterial color="#3a2a20" roughness={0.5} {...propsOpacidade} />
          </mesh>
        ))}
        {[base + moldura / 2, base + altura - moldura / 2].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <boxGeometry args={[largura, moldura, profundidade + 0.01]} />
            <meshStandardMaterial color="#3a2a20" roughness={0.5} {...propsOpacidade} />
          </mesh>
        ))}
        <mesh position={[0, base + altura / 2, 0]}>
          <boxGeometry args={[moldura * 0.6, altura - moldura * 2, profundidade * 0.7]} />
          <meshStandardMaterial color="#3a2a20" roughness={0.5} {...propsOpacidade} />
        </mesh>
      </group>
    );
  }

  if (tipo === "planta") {
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, 0.22, 0]}>
          <cylinderGeometry args={[Math.max(0.14, Math.min(largura, profundidade) * 0.28), Math.max(0.1, Math.min(largura, profundidade) * 0.22), 0.44, 14]} />
          <meshStandardMaterial
            color={cor || "#4a3f34"}
            roughness={0.8}
            {...propsOpacidade}
          />
        </mesh>
        <mesh castShadow position={[0, altura * 0.48, 0]}>
          <cylinderGeometry args={[0.035, 0.05, Math.max(0.2, altura * 0.45), 8]} />
          <meshStandardMaterial color="#4c3a29" roughness={0.9} {...propsOpacidade} />
        </mesh>
        {[
          [0, 0.78, 0, 0.34],
          [-0.16, 0.68, 0.06, 0.26],
          [0.17, 0.7, -0.05, 0.27],
          [0.02, 0.92, -0.08, 0.24],
          [-0.05, 0.62, -0.16, 0.22],
        ].map(([x, fracao, z, raio], indice) => (
          <mesh
            key={indice}
            castShadow
            position={[x ?? 0, altura * (fracao ?? 0.7), z ?? 0]}
            rotation={[indice * 0.4, indice * 0.7, indice * 0.25]}
          >
            <icosahedronGeometry args={[raio ?? 0.24, 1]} />
            <meshStandardMaterial
              color={indice % 2 === 0 ? cor || "#3f5a3f" : cor || "#4d6b4b"}
              roughness={0.85}
              flatShading
              {...propsOpacidade}
            />
          </mesh>
        ))}
      </group>
    );
  }

  if (tipo === "sofa") {
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, 0.24, 0]}>
          <boxGeometry args={[largura, 0.34, profundidade]} />
          <meshStandardMaterial color={cor || "#654437"} roughness={0.82} {...propsOpacidade} />
        </mesh>
        <mesh castShadow position={[0, 0.58, -profundidade / 2 + 0.09]}>
          <boxGeometry args={[largura, 0.52, 0.18]} />
          <meshStandardMaterial color={cor || "#654437"} roughness={0.82} {...propsOpacidade} />
        </mesh>
        {[-1, 1].map((lado) => (
          <mesh key={lado} castShadow position={[lado * (largura / 2 - 0.09), 0.45, 0]}>
            <boxGeometry args={[0.18, 0.42, profundidade]} />
            <meshStandardMaterial color={cor || "#5a3b30"} roughness={0.82} {...propsOpacidade} />
          </mesh>
        ))}
        {[-0.25, 0.25].map((fracao) => (
          <mesh key={fracao} position={[largura * fracao, 0.45, 0.04]}>
            <boxGeometry args={[largura * 0.38, 0.1, profundidade * 0.72]} />
            <meshStandardMaterial color={cor || "#7b5948"} roughness={0.86} {...propsOpacidade} />
          </mesh>
        ))}
      </group>
    );
  }

  if (tipo === "lounge") {
    return (
      <group>
        <mesh receiveShadow position={[0, 0.018, 0]}>
          <boxGeometry args={[largura, 0.035, profundidade]} />
          <meshStandardMaterial color={cor || "#4a3b33"} roughness={0.95} {...propsOpacidade} />
        </mesh>
        <mesh castShadow position={[0, 0.3, 0]}>
          <cylinderGeometry args={[Math.min(largura, profundidade) * 0.27, Math.min(largura, profundidade) * 0.27, 0.05, 24]} />
          <meshStandardMaterial color="#5a3c29" roughness={0.45} {...propsOpacidade} />
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[0.06, 0.14, 0.3, 16]} />
          <meshStandardMaterial color="#2b2520" metalness={0.55} roughness={0.45} {...propsOpacidade} />
        </mesh>
        {[-1, 1].map((lado) => (
          <mesh key={lado} castShadow position={[lado * largura * 0.32, 0.2, 0]}>
            <cylinderGeometry args={[0.2, 0.22, 0.32, 16]} />
            <meshStandardMaterial color={cor || "#7a5947"} roughness={0.86} {...propsOpacidade} />
          </mesh>
        ))}
      </group>
    );
  }

  if (tipo === "cadeira") {
    const escala = Math.min(1.3, Math.max(0.8, largura / 0.45));
    return (
      <Cadeira
        posicao={[0, 0, 0]}
        rotacao={0}
        escala={escala}
        cor={cor || "#cdbb9e"}
        opacidade={opacidade}
        desabilitada={false}
      />
    );
  }

  if (tipo === "banco") {
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, altura * 0.58, 0]}>
          <boxGeometry args={[largura, 0.12, profundidade]} />
          <meshStandardMaterial color={cor || "#5f3f2c"} roughness={0.55} {...propsOpacidade} />
        </mesh>
        {[-0.36, 0, 0.36].map((fracao) => (
          <mesh key={fracao} castShadow position={[largura * fracao, altura * 0.29, 0]}>
            <boxGeometry args={[0.07, altura * 0.58, profundidade * 0.78]} />
            <meshStandardMaterial color="#2b2520" metalness={0.4} roughness={0.5} {...propsOpacidade} />
          </mesh>
        ))}
      </group>
    );
  }

  if (tipo === "balcao" || tipo === "bar") {
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, (altura - 0.07) / 2, 0]}>
          <boxGeometry args={[largura, Math.max(0.1, altura - 0.07), profundidade]} />
          <meshStandardMaterial color={cor || "#513524"} roughness={0.55} metalness={0.05} {...propsOpacidade} />
        </mesh>
        <mesh castShadow position={[0, altura - 0.03, 0]}>
          <boxGeometry args={[largura + 0.08, 0.07, profundidade + 0.08]} />
          <meshStandardMaterial color="#2f2a25" roughness={0.3} metalness={0.12} {...propsOpacidade} />
        </mesh>
        {tipo === "bar" ? (
          <mesh position={[0, 0.2, profundidade / 2 + 0.07]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.025, 0.025, largura, 10]} />
            <meshStandardMaterial color="#B18A4A" metalness={0.8} roughness={0.28} {...propsOpacidade} />
          </mesh>
        ) : null}
      </group>
    );
  }

  if (tipo === "palco") {
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, altura / 2, 0]}>
          <boxGeometry args={[largura, Math.max(0.1, altura), profundidade]} />
          <meshStandardMaterial color={cor || "#2b2320"} roughness={0.6} metalness={0.08} {...propsOpacidade} />
        </mesh>
        <mesh position={[0, altura + 0.01, profundidade / 2 - 0.04]}>
          <boxGeometry args={[largura + 0.02, 0.04, 0.08]} />
          <meshStandardMaterial color="#B18A4A" metalness={0.75} roughness={0.3} {...propsOpacidade} />
        </mesh>
        {[-1, 1].map((lado) => (
          <mesh key={lado} castShadow position={[lado * largura * 0.32, altura + 0.28, -profundidade * 0.22]}>
            <boxGeometry args={[0.32, 0.56, 0.32]} />
            <meshStandardMaterial color="#1f1c19" roughness={0.7} {...propsOpacidade} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <mesh castShadow receiveShadow position={[0, altura / 2, 0]}>
      <boxGeometry args={[largura, altura, profundidade]} />
      <meshStandardMaterial color={cor || "#B18A4A"} roughness={0.7} {...propsOpacidade} />
    </mesh>
  );
}


