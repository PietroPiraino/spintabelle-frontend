import type { ThreeModule } from '../../../shared/three/diorama.types';
import type { SceneResources } from '../../../shared/three/disposable-scene';
import {
  CARTA,
  disegnaDorso,
  disegnaFronte,
  disegnaOmbra,
  type TeleCarta,
} from './carte-disegno';

interface Carta {
  mesh: import('three').Mesh;
  x: number;
  y: number;
  z: number;
  rot: number;
  passo: number;
  fase: number;
}

export interface Mano {
  gruppo: import('three').Group;
  /** Muove le carte all'istante `t` (secondi dall'ingresso). */
  muovi(t: number): void;
  /** Schermo stretto: restano le due carte della mano. */
  soloMano(si: boolean): void;
  tema(scuro: boolean): void;
}

const VERTICE = /* glsl */ `
  uniform vec2 uMisura;
  varying vec2 vPunto;
  varying vec3 vNormale;
  varying float vBordo;
  void main() {
    vPunto = position.xy / uMisura + 0.5;
    vNormale = normalize(normalMatrix * normal);
    vBordo = 1.0 - step(0.5, abs(normal.z));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Un materiale solo per disegno, lamina e taglio dorato. La lamina e il riflesso
// seguono l'inclinazione della carta: è lì che si capisce che è un oggetto.
const FRAMMENTO = /* glsl */ `
  uniform sampler2D uDisegno;
  uniform sampler2D uOro;
  uniform float uLuce;
  varying vec2 vPunto;
  varying vec3 vNormale;
  varying float vBordo;
  void main() {
    vec3 n = normalize(vNormale);
    float corsa = vPunto.x * 0.55 + vPunto.y * 0.45 + n.x * 1.7 - n.y * 1.1;
    vec3 lamina = mix(vec3(0.70, 0.40, 0.13), vec3(1.0, 0.87, 0.58), 0.5 + 0.5 * sin(corsa * 8.0));
    float oro = max(texture2D(uOro, vPunto).r, vBordo);
    vec3 colore = mix(texture2D(uDisegno, vPunto).rgb, lamina, oro);
    float luce = clamp(dot(n, normalize(vec3(0.30, 0.45, 0.85))), 0.0, 1.0);
    colore *= mix(0.80, 1.05, luce);
    float lama = exp(-pow((corsa - 0.62) * 5.0, 2.0));
    colore += lama * mix(0.07, 0.28, oro);
    gl_FragColor = vec4(min(colore, 1.0) * uLuce, 1.0);
  }
`;

const morbido = (t: number) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);

// Un tavolo a tre: la tua mano davanti, quelle dei due avversari dietro, coperte.
const Y_MANO = -1.15;
const SCALA_MANO = 1.3;

export function creaMano(
  THREE: ThreeModule,
  res: SceneResources,
  pesce: HTMLImageElement | null,
  anisotropia: number,
): Mano {
  const { larga, alta, raggio, spessa } = CARTA;
  const forma = new THREE.Shape();
  const x0 = -larga / 2;
  const y0 = -alta / 2;
  forma.moveTo(x0 + raggio, y0);
  forma.lineTo(-x0 - raggio, y0);
  forma.absarc(-x0 - raggio, y0 + raggio, raggio, -Math.PI / 2, 0, false);
  forma.lineTo(-x0, -y0 - raggio);
  forma.absarc(-x0 - raggio, -y0 - raggio, raggio, 0, Math.PI / 2, false);
  forma.lineTo(x0 + raggio, -y0);
  forma.absarc(x0 + raggio, -y0 - raggio, raggio, Math.PI / 2, Math.PI, false);
  forma.lineTo(x0, y0 + raggio);
  forma.absarc(x0 + raggio, y0 + raggio, raggio, Math.PI, Math.PI * 1.5, false);
  const geometria = res.track(
    new THREE.ExtrudeGeometry(forma, {
      depth: spessa,
      bevelEnabled: false,
      curveSegments: 10,
    }),
  );
  geometria.translate(0, 0, -spessa / 2);

  const uLuce = { value: 1 };
  const uOmbra = { value: 0.3 };
  const texture = (tela: HTMLCanvasElement) => {
    const t = res.track(new THREE.CanvasTexture(tela));
    t.anisotropy = anisotropia;
    return t;
  };
  const materiale = (tele: TeleCarta) =>
    res.track(
      new THREE.ShaderMaterial({
        uniforms: {
          uMisura: { value: new THREE.Vector2(larga, alta) },
          uDisegno: { value: texture(tele.disegno) },
          uOro: { value: texture(tele.oro) },
          uLuce,
        },
        vertexShader: VERTICE,
        fragmentShader: FRAMMENTO,
      }),
    );
  const dorso = materiale(disegnaDorso(pesce));

  const pianoOmbra = res.track(new THREE.PlaneGeometry(larga * 2, (alta * 240) / 140));
  const ombra = res.track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTela: { value: texture(disegnaOmbra()) }, uOmbra },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'uniform sampler2D uTela; uniform float uOmbra; varying vec2 vUv; void main() { gl_FragColor = vec4(0.05, 0.08, 0.16, texture2D(uTela, vUv).a * uOmbra); }',
    }),
  );

  const gruppo = new THREE.Group();
  const tua = new THREE.Group();
  tua.position.y = Y_MANO;
  tua.scale.setScalar(SCALA_MANO);
  const avversari = new THREE.Group();
  gruppo.add(avversari, tua);
  const carta = (
    dove: import('three').Group,
    m: import('three').ShaderMaterial,
    dati: Omit<Carta, 'mesh'>,
  ): Carta => {
    const mesh = new THREE.Mesh(geometria, m);
    const sotto = new THREE.Mesh(pianoOmbra, ombra);
    sotto.position.set(0.12, -0.2, -0.3);
    mesh.add(sotto);
    dove.add(mesh);
    return { mesh, ...dati };
  };

  // Come in una mano vera: la carta di destra copre quella di sinistra, e di
  // tutte e due si legge l'indice in alto a sinistra.
  const carte: Carta[] = [
    carta(avversari, dorso, { x: -2.35, y: 2.15, z: -2.1, rot: 0.36, passo: 0.45, fase: 2.6 }),
    carta(avversari, dorso, { x: -1.5, y: 2.35, z: -1.5, rot: 0.12, passo: 0.45, fase: 3.1 }),
    carta(avversari, dorso, { x: 1.5, y: 2.4, z: -2.1, rot: -0.1, passo: 0.5, fase: 4.6 }),
    carta(avversari, dorso, { x: 2.35, y: 2.15, z: -1.5, rot: -0.34, passo: 0.5, fase: 5.1 }),
    carta(tua, materiale(disegnaFronte('7', pesce)), { x: -0.83, y: 0.08, z: 0.1, rot: 0.15, passo: 0.55, fase: 0 }),
    carta(tua, materiale(disegnaFronte('4', pesce)), { x: 0.83, y: -0.06, z: 0.7, rot: -0.12, passo: 0.55, fase: 0.7 }),
  ];

  return {
    gruppo,
    muovi(t) {
      carte.forEach((c, i) => {
        // ingresso: distribuite una dopo l'altra da destra
        const e = 1 - morbido((t - i * 0.1) / 0.95);
        c.mesh.position.set(
          c.x + e * 5,
          c.y + Math.sin(t * c.passo + c.fase) * 0.14 - e * 2.5,
          c.z,
        );
        c.mesh.rotation.set(
          Math.cos(t * c.passo * 0.7 + c.fase) * 0.07,
          Math.sin(t * c.passo * 0.8 + c.fase) * 0.17,
          c.rot + Math.sin(t * 0.3 + c.fase) * 0.025 - e * 1.1,
        );
      });
    },
    soloMano(si) {
      avversari.visible = !si;
      tua.position.y = si ? 0 : Y_MANO;
    },
    tema(scuro) {
      uLuce.value = scuro ? 0.95 : 1;
      uOmbra.value = scuro ? 0.6 : 0.32;
    },
  };
}
