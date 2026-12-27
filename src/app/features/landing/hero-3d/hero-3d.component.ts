import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { SceneResources } from '../../../shared/three/disposable-scene';
import { seededRandom } from '../../../shared/three/seeded-random';
import { temaScuro } from '../../../core/tema-scuro';
import {
  bindSuitPalette,
  createSuitPoints,
  drawSnowAtlas,
} from '../../../shared/three/suit-points';
import { creaMano } from './carte-scena';
import { disponi, visibilitaPolvere, type Rettangolo } from './disposizione';

type ThreeModule = typeof import('three');

/** Camera: distanza e mezza apertura verticale. Le carte stanno sul piano z = 0. */
const CAMERA_Z = 14;
const CAMERA_FOV = 38;
const MEZZA_APERTURA = Math.tan((CAMERA_FOV * Math.PI) / 360);

/**
 * Hero 3D: la mano del "fish" (sette e quattro di fiori, come nel logo) davanti
 * a quelle coperte dei due avversari. Three.js è importato dinamicamente (chunk lazy) solo se
 * il contesto lo consente; sotto il canvas c'è sempre un fallback CSS.
 *
 * ⚠️ Le carte non passano MAI dietro al testo: il posto lo calcola `disponi()`
 * dalla posizione vera della colonna, a ogni cambio di misura.
 */
@Component({
  selector: 'app-hero-3d',
  imports: [],
  template: `
    <div class="hero3d__fallback" aria-hidden="true"></div>
    <canvas #canvas class="hero3d__canvas" aria-hidden="true"></canvas>
  `,
  styleUrl: './hero-3d.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Hero3dComponent implements OnDestroy {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly canvasRef =
    viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private cleanupFns: (() => void)[] = [];
  private rafId = 0;
  private disposed = false;

  constructor() {
    afterNextRender(() => {
      if (!this.hasWebGL()) return; // resta il fallback CSS
      // chi ha chiesto meno movimento vede le stesse carte, ferme
      void this.initScene(matchMedia('(prefers-reduced-motion: reduce)').matches);
    });
  }

  ngOnDestroy(): void {
    this.disposed = true;
    // guardia SSR/prerender: rafId è 0 se afterNextRender non è mai girato
    // (server) e cancelAnimationFrame come global non esiste su Node.
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.cleanupFns.forEach((fn) => fn());
    this.cleanupFns = [];
  }

  private hasWebGL(): boolean {
    try {
      const probe = document.createElement('canvas');
      return !!(probe.getContext('webgl2') ?? probe.getContext('webgl'));
    } catch {
      return false;
    }
  }

  /** Il pesce sul dorso. Se non arriva, al suo posto c'è un fiori. */
  private async caricaPesce(): Promise<HTMLImageElement | null> {
    const img = new Image();
    img.src = '/home/pesce-carta.webp';
    try {
      await img.decode();
      return img;
    } catch {
      return null;
    }
  }

  private async initScene(fermo: boolean): Promise<void> {
    // il font degli indici va caricato PRIMA: il canvas non aspetta nessuno
    const [THREE, pesce] = await Promise.all([
      import('three') as Promise<ThreeModule>,
      this.caricaPesce(),
      document.fonts.load('800 40px "Bricolage Grotesque"', '74').catch(() => []),
    ]);
    if (this.disposed) return;

    const canvas = this.canvasRef().nativeElement;
    const hostEl = this.host.nativeElement as HTMLElement;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
    // Sotto 1,5 i bordi inclinati delle carte escono seghettati.
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
    camera.position.set(0, 0, CAMERA_Z);

    const res = new SceneResources();
    this.cleanupFns.push(() => res.disposeAll());

    const mano = creaMano(
      THREE,
      res,
      pesce,
      Math.min(renderer.capabilities.getMaxAnisotropy(), 8),
    );
    scene.add(mano.gruppo);

    // ---- polvere di semi + scia dal cursore (stesso canvas, factory condivisa) ----
    // Un unico SuitPoints: indici [0..DUST) = pulviscolo in controluce dietro
    // le carte, indici [DUST..DUST+TRAIL) = pool della scia davanti alle carte.
    const finePointer = matchMedia('(pointer: fine)').matches;
    const DUST = innerWidth < 600 ? 110 : 340;
    const TRAIL = 24;
    const TOTAL = DUST + TRAIL;

    const sp = createSuitPoints(THREE, res, {
      count: TOTAL,
      seed: 0xb1f ^ 0x70e5,
      perspective: true,
      attenRef: 10,
      sizeFactor: 6.6, // i semi devono leggersi come FORME, non come punti
      sizeMin: 2.4, // sprite più grossi: il seme si riconosce a colpo d'occhio
      sizeSpan: 3.4, // taglia 2.4..5.8 (default 1.7..4.3 era troppo minuto)
      redShare: 0.32,
    });
    sp.points.name = 'hero-dust';
    sp.points.renderOrder = -1; // dietro le carte nel sort trasparente
    scene.add(sp.points);
    this.cleanupFns.push(bindSuitPalette(sp.material));

    const { positions, angles, alphas, seeds } = sp;

    // Natale: gli stessi semi, che invece di salire SCENDONO, con i fiocchi al
    // posto di picche e fiori. Cambiano texture e verso, non il numero di
    // particelle: nessun peso in più. L'atlante si disegna solo se serve.
    const uAtlas = sp.material.uniforms['uAtlas'];
    const atlanteSemi = uAtlas.value;
    let atlanteNeve: import('three').CanvasTexture | null = null;
    let nevica = false;
    const aggiornaNeve = () => {
      const natale = document.documentElement.dataset['theme'] === 'natale';
      mano.tema(temaScuro());
      if (natale === nevica) return;
      nevica = natale;
      if (natale && !atlanteNeve) {
        atlanteNeve = res.track(new THREE.CanvasTexture(drawSnowAtlas()));
        atlanteNeve.flipY = false;
      }
      uAtlas.value = natale ? atlanteNeve : atlanteSemi;
    };

    // Stato della polvere: home y (per il wrap), fase d'ondeggio, ampiezze.
    const rand = seededRandom(0xb1f);
    const dustBaseX = new Float32Array(DUST);
    const dustY = new Float32Array(DUST);
    const dustZ = new Float32Array(DUST);
    const dustPhase = new Float32Array(DUST);
    const dustSwayAmp = new Float32Array(DUST);
    const dustRiseSpeed = new Float32Array(DUST);
    const dustAngAmp = new Float32Array(DUST);
    // Dietro a tutte le carte, su TUTTA l'inquadratura: `dustBaseX` va da -1 a 1
    // e si allarga col formato dello schermo; in verticale nasce e sparisce
    // oltre il bordo, dove la comparsa non si vede.
    const DUST_Y = 6.8;
    const DUST_Z0 = -5.2;
    const DUST_Z1 = -3;
    const dustVede = new Float32Array(DUST);
    for (let i = 0; i < DUST; i++) {
      dustBaseX[i] = rand() * 2 - 1;
      dustY[i] = (rand() * 2 - 1) * DUST_Y;
      dustZ[i] = DUST_Z0 + rand() * (DUST_Z1 - DUST_Z0);
      dustPhase[i] = rand() * Math.PI * 2;
      dustSwayAmp[i] = 0.25 + rand() * 0.45; // ondeggio orizzontale leggero
      dustRiseSpeed[i] = 0.06 + rand() * 0.08; // deriva 0.06..0.14 verso l'alto
      dustAngAmp[i] = 0.25 + rand() * 0.1; // rotazione ±0.35
      dustVede[i] = 0.42 + rand() * 0.3; // si vede, ma non ruba la scena alle carte
    }

    // Pool della scia: vita, posizione e velocità per particella.
    const trailLife = new Float32Array(TRAIL); // tempo (s) di morte; <=t = spenta
    const trailBornAt = new Float32Array(TRAIL);
    const trailX = new Float32Array(TRAIL);
    const trailY = new Float32Array(TRAIL);
    const trailZ = new Float32Array(TRAIL).fill(2); // piano davanti alle carte
    const trailVX = new Float32Array(TRAIL);
    const trailVY = new Float32Array(TRAIL);
    const TRAIL_DURATION = 0.85;
    for (let i = 0; i < TRAIL; i++) {
      const g = DUST + i;
      positions[g * 3] = trailX[i];
      positions[g * 3 + 1] = trailY[i];
      positions[g * 3 + 2] = trailZ[i];
      alphas[g] = 0; // a riposo nel pool: invisibili
    }
    sp.markDirty();

    // ---- interazione e ciclo di render ----
    const pointer = { x: 0, y: 0 };
    // posizione cursore in pixel CSS relativi al canvas (per l'unproject).
    // La velocità si misura PER FRAME nel loop (cursor.x vs frameX): robusto
    // anche con più pointermove fra due rAF.
    const cursor = { x: 0, y: 0, has: false };
    let frameX = 0; // posizione del cursore all'inizio del frame precedente
    let frameY = 0;
    // ray riusabile per l'unproject — nessuna allocazione nel loop
    const ndc = new THREE.Vector3();
    const rayDir = new THREE.Vector3();
    let lastSpawnAt = -1;
    let nextTrail = 0;
    const onPointerMove = (event: PointerEvent) => {
      pointer.x = (event.clientX / innerWidth) * 2 - 1;
      pointer.y = (event.clientY / innerHeight) * 2 - 1;
      if (finePointer) {
        const rect = hostEl.getBoundingClientRect();
        cursor.x = event.clientX - rect.left;
        cursor.y = event.clientY - rect.top;
        if (!cursor.has) {
          // primo evento: niente delta spurio al frame successivo
          frameX = cursor.x;
          frameY = cursor.y;
        }
        cursor.has = true;
      }
    };
    addEventListener('pointermove', onPointerMove, { passive: true });
    this.cleanupFns.push(() => removeEventListener('pointermove', onPointerMove));

    let running = true;
    let visible = true;
    // Aggiornati da `resize`: la colonna del testo in pixel dell'hero.
    let testo: Rettangolo = { left: 0, top: 0, right: 0, bottom: 0 };
    let larghezza = 1;
    let altezza = 1;

    // niente THREE.Clock (deprecato): basta il tempo trascorso
    const start = performance.now();
    let lastT = 0;
    const loop = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      if (!running || !visible) return;
      disegna((performance.now() - start) / 1000);
    };

    const disegna = (t: number) => {
      const dt = Math.min(Math.max(t - lastT, 0), 0.066);
      lastT = t;

      mano.muovi(t);
      // parallasse leggera del puntatore: la camera scorre, la mano si inclina
      camera.position.x += (pointer.x * 0.7 - camera.position.x) * 0.04;
      camera.position.y += (-pointer.y * 0.45 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);
      const g = mano.gruppo.rotation;
      g.y += (pointer.x * 0.2 - g.y) * 0.05;
      g.x += (pointer.y * 0.12 - g.x) * 0.05;

      // ---- polvere: deriva verso l'alto + ondeggio + rotazione, tutto lento ----
      aggiornaNeve();
      for (let i = 0; i < DUST; i++) {
        // deriva verticale lentissima con wrap quando esce dal bordo; a Natale
        // scende, e un po' più svelta: così si legge come neve
        if (nevica) {
          dustY[i] -= dustRiseSpeed[i] * 5 * dt;
          if (dustY[i] < -DUST_Y) dustY[i] = DUST_Y;
        } else {
          dustY[i] += dustRiseSpeed[i] * dt;
          if (dustY[i] > DUST_Y) dustY[i] = -DUST_Y;
        }
        const sway = Math.sin(t * 0.18 + dustPhase[i]) * dustSwayAmp[i];
        const mezza = MEZZA_APERTURA * (CAMERA_Z - dustZ[i]); // mezza altezza a quella z
        const mezzaX = mezza * camera.aspect;
        const x = dustBaseX[i] * mezzaX * 1.05 + sway;
        positions[i * 3] = x;
        positions[i * 3 + 1] = dustY[i];
        positions[i * 3 + 2] = dustZ[i];
        alphas[i] =
          dustVede[i] *
          visibilitaPolvere(
            ((x / mezzaX + 1) / 2) * larghezza,
            ((1 - dustY[i] / mezza) / 2) * altezza,
            testo,
          );
        angles[i] = Math.sin(t * 0.22 + dustPhase[i]) * dustAngAmp[i];
      }

      // ---- scia dal cursore: spawn su movimento veloce, poi vita 0.85s ----
      if (finePointer && cursor.has) {
        const mx = cursor.x - frameX;
        const my = cursor.y - frameY;
        frameX = cursor.x;
        frameY = cursor.y;
        const moved = Math.hypot(mx, my);
        // velocità > ~25px per frame e rate-limit ~1 spawn / 30ms
        if (moved > 25 && t - lastSpawnAt > 0.03) {
          lastSpawnAt = t;
          // unproject del cursore sul piano z=+2 (davanti alle carte)
          const rect = hostEl.getBoundingClientRect();
          const nx = rect.width > 0 ? (cursor.x / rect.width) * 2 - 1 : 0;
          const ny = rect.height > 0 ? -(cursor.y / rect.height) * 2 + 1 : 0;
          ndc.set(nx, ny, 0.5).unproject(camera);
          rayDir.copy(ndc).sub(camera.position).normalize();
          const tHit = (2 - camera.position.z) / rayDir.z;
          const sx = camera.position.x + rayDir.x * tHit;
          const sy = camera.position.y + rayDir.y * tHit;
          const slot = nextTrail;
          nextTrail = (nextTrail + 1) % TRAIL;
          trailBornAt[slot] = t;
          trailLife[slot] = t + TRAIL_DURATION;
          trailX[slot] = sx;
          trailY[slot] = sy;
          // direzione del movimento (px → scena, y invertita) * piccolo + deriva giù
          const inv = 1 / (moved || 1);
          trailVX[slot] = mx * inv * 1.4;
          trailVY[slot] = -my * inv * 1.4 - 0.6;
        }
      }
      // integrazione + alpha della pool della scia
      for (let i = 0; i < TRAIL; i++) {
        const g = DUST + i;
        if (trailLife[i] > t) {
          trailX[i] += trailVX[i] * dt;
          trailY[i] += trailVY[i] * dt;
          trailVY[i] -= 1.2 * dt; // deriva verso il basso che accelera piano
          const prog = (t - trailBornAt[i]) / TRAIL_DURATION;
          alphas[g] = Math.sin(Math.PI * prog) * 0.95;
          positions[g * 3] = trailX[i];
          positions[g * 3 + 1] = trailY[i];
          positions[g * 3 + 2] = 2;
          angles[g] = Math.atan2(trailVY[i], trailVX[i]) * 0.3;
        } else if (alphas[g] !== 0) {
          alphas[g] = 0; // rientro nel pool: invisibile
        }
      }

      sp.markDirty();
      sp.material.uniforms['uTime'].value = t;
      // fade-in globale del pulviscolo; boost per-tema (il teal su navy e il
      // navy su crema si perdono entrambi, in misura diversa)
      const opTarget = temaScuro() ? 1.5 : 1.35;
      const op = sp.material.uniforms['uOpacity'];
      op.value = fermo ? opTarget : Math.min(opTarget, op.value + dt / 1.4);

      renderer.render(scene, camera);
    };

    const hero = hostEl.closest('.hero');
    const colonna = hero?.querySelector('.hero__copy');
    const occhiello = colonna?.querySelector('.eyebrow') ?? colonna;
    const pagina = hero?.querySelector('.hero__inner');
    const resize = () => {
      const { clientWidth, clientHeight } = hostEl;
      if (clientWidth === 0 || clientHeight === 0) return;
      larghezza = clientWidth;
      altezza = clientHeight;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      // la polvere/scia usano l'attenuazione prospettica in pixel: tieni il
      // uPixelRatio allineato al renderer dopo ogni resize
      sp.material.uniforms['uPixelRatio'].value = renderer.getPixelRatio();

      const base = hostEl.getBoundingClientRect();
      const inHero = (el: Element | null | undefined): Rettangolo => {
        const q = el?.getBoundingClientRect() ?? base;
        return {
          left: q.left - base.left,
          top: q.top - base.top,
          right: q.right - base.left,
          bottom: q.bottom - base.top,
        };
      };
      testo = inHero(colonna);
      const posto = disponi({
        larghezza,
        altezza,
        testo,
        occhiello: inHero(occhiello),
        fineContenuto: inHero(pagina).right,
      });
      const unita = (2 * CAMERA_Z * MEZZA_APERTURA) / altezza; // scena per pixel, a z = 0
      mano.gruppo.position.set(
        (posto.cx - larghezza / 2) * unita,
        (altezza / 2 - posto.cy) * unita,
        0,
      );
      mano.gruppo.scale.setScalar(posto.scala * unita);
      mano.soloMano(posto.modo === 'stretto');
      if (fermo) disegna(60);
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(hostEl);
    if (colonna) resizeObserver.observe(colonna);
    this.cleanupFns.push(() => resizeObserver.disconnect());

    // pausa quando fuori viewport o scheda nascosta
    const intersection = new IntersectionObserver(
      ([entry]) => (visible = entry.isIntersecting),
    );
    intersection.observe(hostEl);
    this.cleanupFns.push(() => intersection.disconnect());

    const onVisibility = () => (running = !document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    this.cleanupFns.push(() =>
      document.removeEventListener('visibilitychange', onVisibility),
    );

    this.cleanupFns.push(() => {
      renderer.dispose();
      renderer.forceContextLoss();
    });

    canvas.classList.add('is-on');
    hostEl.classList.add('is-on');
    if (fermo) {
      // niente ciclo: si ridisegna solo se cambia il tema
      const temi = new MutationObserver(() => disegna(60));
      temi.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
      this.cleanupFns.push(() => temi.disconnect());
    } else {
      loop();
    }
  }
}
