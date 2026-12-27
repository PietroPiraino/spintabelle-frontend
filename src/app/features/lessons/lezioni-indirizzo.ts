import type { ParamMap, Params } from '@angular/router';
import {
  LESSON_CATEGORIES,
  LessonCategory,
  LessonStakes,
} from '../../core/models/api.models';

/** Sezione stakes: tutte, solo Low o solo High. */
export type StakesFilter = 'all' | LessonStakes;

/** I filtri di /lezioni, come stanno nell'indirizzo. */
export interface FiltriLezioni {
  q: string;
  categoria: LessonCategory | null;
  stakes: StakesFilter;
  tags: string[];
}

const TAG_MAX = 20;

/** ⚠️ L'indirizzo lo scrive chiunque: un valore sconosciuto vale «nessun filtro». */
export function leggiFiltri(p: ParamMap): FiltriLezioni {
  const categoria = p.get('categoria');
  const stakes = p.get('stakes');
  return {
    q: (p.get('q') ?? '').trim().slice(0, 100),
    categoria: LESSON_CATEGORIES.find((c) => c === categoria) ?? null,
    stakes: stakes === 'low' ? 'LOW' : stakes === 'high' ? 'HIGH' : 'all',
    tags: (p.get('argomenti') ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t && t.length <= 40)
      .slice(0, TAG_MAX),
  };
}

/** L'inverso: `null` toglie il parametro, così l'indirizzo pulito resta pulito. */
export function scriviFiltri(f: FiltriLezioni): Params {
  return {
    q: f.q || null,
    categoria: f.categoria,
    stakes: f.stakes === 'all' ? null : f.stakes.toLowerCase(),
    argomenti: f.tags.length ? f.tags.join(',') : null,
  };
}

export const stessiFiltri = (a: FiltriLezioni, b: FiltriLezioni): boolean =>
  JSON.stringify(scriviFiltri(a)) === JSON.stringify(scriviFiltri(b));

/** Un id di lezione plausibile, o `null`: niente chiamate per un refuso. */
export function idLezione(p: ParamMap): string | null {
  const id = p.get('lezione') ?? '';
  return /^[a-f\d]{24}$/i.test(id) ? id : null;
}

/**
 * Il link del video che parte da un punto preciso.
 *
 * ⚠️ `rememberPosition=false`: il player ricorda da sé dove si era arrivati, ma
 * solo in quel browser, e quel ricordo vincerebbe sul punto chiesto.
 */
export function conMinuto(url: string, secondi: number): string {
  const u = new URL(url);
  u.searchParams.set('t', `${Math.floor(secondi)}s`);
  u.searchParams.set('rememberPosition', 'false');
  return u.toString();
}
