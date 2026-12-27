import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LiveSession } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { LiveComponent } from './live.component';

const API = environment.API_URL;
const ORA = 3_600_000;

const live = (id: string, ore: number, x: Partial<LiveSession> = {}): LiveSession => ({
  id,
  title: `Lezione ${id}`,
  stakes: 'HIGH',
  mode: 'LIVEKIT',
  locked: false,
  canJoinLive: true,
  startsAt: new Date(Date.now() + ore * ORA).toISOString(),
  ...x,
});

async function monta(sessioni: LiveSession[], ultime: LiveSession[] = []) {
  TestBed.configureTestingModule({
    imports: [LiveComponent],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(AuthService).user.set({
    id: 'u1',
    email: 'a@b.it',
    role: 'SQUALO',
    verified: true,
  });
  const fixture = TestBed.createComponent(LiveComponent);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(`${API}/live`).flush(sessioni);
  http.expectOne(`${API}/live/ultime`).flush(ultime);
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('LiveComponent', () => {
  it('una lezione chiusa non sta fra le prossime; la registrazione porta alla sua lezione', async () => {
    const { el } = await monta(
      [
        live('finita', -2, { ended: true, canJoinLive: false }),
        live('prossima', 48),
        live('dopo', 96, { description: 'Bui contro bui' }),
      ],
      [
        live('vecchia', -200, {
          recordingState: 'DONE',
          recordedLessonId: 'lez1',
        }),
        live('ieri', -26, { recordingState: 'READY' }),
      ],
    );
    const prossime = [...el.querySelectorAll('.live-riga:not(.live-riga--passata)')];
    expect(prossime.length).toBe(1);
    expect(prossime[0].textContent).toContain('Bui contro bui');

    const passate = [...el.querySelectorAll('.live-riga--passata')];
    expect(passate.length).toBe(2);
    expect(passate[0].querySelector('a')?.getAttribute('href')).toContain(
      'lezione=lez1',
    );
    expect(passate[1].textContent).toContain('registrazione in arrivo');
    expect(passate[1].querySelector('a')).toBeNull();
  });

  it('il calendario: tutte insieme, o una sola con Google', async () => {
    const { fixture, el } = await monta([live('a', 48), live('b', 96)]);
    const bottone = (nome: string) =>
      [...el.querySelectorAll('button')].find(
        (b) =>
          b.textContent?.includes(nome) ||
          b.getAttribute('aria-label')?.includes(nome),
      )!;
    bottone('tutte le lezioni').click();
    fixture.detectChanges();
    expect(el.querySelector('app-calendario-live')?.textContent).toContain('2 lezioni');
    expect(el.querySelector('app-calendario-live a')).toBeNull();
    el.querySelector<HTMLButtonElement>('.mo__chiudi, [aria-label="Chiudi"]')!.click();
    fixture.detectChanges();
    bottone('Lezione b').click();
    fixture.detectChanges();
    expect(
      el.querySelector('app-calendario-live a')?.getAttribute('href'),
    ).toContain('calendar.google.com');
  });

  it('chi non è abbonato non vede né la prenotazione né il calendario', async () => {
    const { el } = await monta([
      live('a', 48, { locked: true, canJoinLive: false }),
      live('b', 96, { locked: true, canJoinLive: false }),
    ]);
    expect(el.textContent).not.toContain('Prenota una review');
    expect(el.textContent).not.toContain('calendario');
  });
});
