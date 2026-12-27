import { Observable, forkJoin, map } from 'rxjs';
import type { AdminUsersService } from '../../core/services/admin-users.service';

/** Chi può condurre una live: admin e coach. */
export interface Conduttore {
  id: string;
  nome: string;
  ruolo: 'admin' | 'coach';
}

/**
 * Admin e coach, in ordine alfabetico.
 *
 * Due chiamate perché il filtro per ruolo ne accetta uno solo; sono una
 * manciata di persone, e il limite largo evita di perderne una a pagina 2.
 */
export function elencoConduttori(
  api: AdminUsersService,
): Observable<Conduttore[]> {
  return forkJoin([
    api.list({ role: 'ADMIN', limit: 100 }),
    api.list({ role: 'COACH', limit: 100 }),
  ]).pipe(
    map(([admin, coach]) =>
      [...admin.items, ...coach.items]
        .map(
          (u): Conduttore => ({
            id: u.id,
            nome: u.nickname || u.email,
            ruolo: u.role === 'ADMIN' ? 'admin' : 'coach',
          }),
        )
        .sort((a, b) => a.nome.localeCompare(b.nome, 'it')),
    ),
  );
}
