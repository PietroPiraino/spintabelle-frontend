import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { LiveSession, ProssimaLivePubblica } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { LiveService } from '../../../core/services/live.service';
import { ProssimaLiveComponent } from './prossima-live.component';
import { ProssimaLiveService } from './prossima-live';

describe('ProssimaLiveComponent', () => {
  const user = signal<{ id: string } | null>(null);
  const ready = signal(true);
  let api: { prossima: jasmine.Spy; getSessions: jasmine.Spy };
  let fixture: ComponentFixture<ProssimaLiveComponent>;

  const fra = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
  const pubblica = (min: number): { prossima: ProssimaLivePubblica } => ({
    prossima: { inizio: fra(min), durataMin: 75, inCorso: min <= 0 },
  });
  const sessione = (min: number, over: Partial<LiveSession> = {}): LiveSession =>
    ({
      id: 's1',
      title: 'FishKiller • Review',
      stakes: 'HIGH',
      startsAt: fra(min),
      durationMin: 75,
      mode: 'LIVEKIT',
      locked: false,
      canJoinLive: true,
      ...over,
    }) as LiveSession;

  async function monta() {
    fixture = TestBed.createComponent(ProssimaLiveComponent);
    await fixture.whenStable();
  }
  const riga = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a.pl');
  const testo = () => riga()?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  beforeEach(() => {
    user.set(null);
    ready.set(true);
    api = {
      prossima: jasmine.createSpy('prossima').and.returnValue(of(pubblica(3000))),
      getSessions: jasmine.createSpy('getSessions').and.returnValue(of([])),
    };
    TestBed.configureTestingModule({
      imports: [ProssimaLiveComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: AuthService, useValue: { user, ready } },
        { provide: LiveService, useValue: api },
      ],
    });
  });

  it('senza account: data e link a /live, dalla rotta pubblica', async () => {
    await monta();
    expect(testo()).toContain('Prossima lezione dal vivo');
    expect(riga()!.getAttribute('href')).toBe('/live');
    expect(api.getSessions).not.toHaveBeenCalled();
  });

  it('senza account, lezione in corso: invita, non fa entrare', async () => {
    api.prossima.and.returnValue(of(pubblica(-10)));
    await monta();
    expect(testo()).toContain('Lezione in corso adesso');
    expect(testo()).toContain('Scopri come partecipare');
    expect(riga()!.getAttribute('href')).toBe('/live');
  });

  it('⚠️ account gratuito: niente titolo (spesso è il nickname di uno studente)', async () => {
    user.set({ id: 'u1' });
    api.getSessions.and.returnValue(
      of([sessione(-10, { locked: true, canJoinLive: false })]),
    );
    await monta();
    expect(testo()).toContain('Abbonati per entrare');
    expect(testo()).not.toContain('FishKiller');
    expect(riga()!.getAttribute('href')).toBe('/abbonati');
    expect(TestBed.inject(ProssimaLiveService).salaAperta()).toBeNull();
  });

  it('abbonato: titolo e data; da un’ora prima «Entra»; in corso la sala', async () => {
    user.set({ id: 'u1' });
    api.getSessions.and.returnValue(of([sessione(3000)]));
    await monta();
    expect(testo()).toContain('FishKiller • Review');
    expect(riga()!.getAttribute('href')).toBe('/live');
    expect(testo()).not.toContain('Entra');

    user.set({ id: 'u2' });
    api.getSessions.and.returnValue(of([sessione(40)]));
    await fixture.whenStable();
    expect(testo()).toMatch(/Comincia fra (40|39) minuti/);
    expect(riga()!.getAttribute('href')).toBe('/live/s1/stanza');

    user.set({ id: 'u3' });
    api.getSessions.and.returnValue(of([sessione(-90)]));
    await fixture.whenStable();
    expect(testo()).toContain('In diretta ora');
    expect(TestBed.inject(ProssimaLiveService).salaAperta()).toEqual([
      '/live',
      's1',
      'stanza',
    ]);
  });

  it('⚠️ a sessione non ancora pronta non chiede e non mostra niente', async () => {
    ready.set(false);
    await monta();
    expect(api.prossima).not.toHaveBeenCalled();
    user.set({ id: 'u1' });
    ready.set(true);
    await fixture.whenStable();
    expect(api.prossima).not.toHaveBeenCalled();
    expect(api.getSessions).toHaveBeenCalledTimes(1);
  });

  it('nessuna lezione, o il server non risponde: la riga non c’è', async () => {
    api.prossima.and.returnValue(of({ prossima: null }));
    await monta();
    expect(riga()).toBeNull();
    user.set({ id: 'u1' });
    api.getSessions.and.returnValue(throwError(() => new Error('giù')));
    await fixture.whenStable();
    expect(riga()).toBeNull();
  });

  it('⚠️ una risposta lenta di prima non finisce sotto un altro utente', async () => {
    const lenta = new Subject<LiveSession[]>();
    user.set({ id: 'u1' });
    api.getSessions.and.returnValue(lenta);
    await monta();
    user.set(null);
    await fixture.whenStable();
    lenta.next([sessione(-10)]);
    await fixture.whenStable();
    expect(testo()).toContain('Prossima lezione dal vivo');
  });

  it('rientrando nella pagina entro un minuto non richiama il server', async () => {
    await monta();
    fixture.destroy();
    await monta();
    expect(api.prossima).toHaveBeenCalledTimes(1);
  });
});
