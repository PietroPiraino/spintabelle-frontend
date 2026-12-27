import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Hero3dComponent } from './hero-3d/hero-3d.component';
import { LandingComponent } from './landing.component';

@Component({ selector: 'app-hero-3d', template: '' })
class HeroFinto {}

const PIANI = `${environment.API_URL}/subscriptions/plans`;

describe('LandingComponent — cosa è gratis e cosa no', () => {
  async function monta(piani: object | null) {
    TestBed.configureTestingModule({
      imports: [LandingComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    // La scena 3D non c'entra, e in Karma la GPU non c'è.
    TestBed.overrideComponent(LandingComponent, {
      remove: { imports: [Hero3dComponent] },
      add: { imports: [HeroFinto] },
    });
    const fixture = TestBed.createComponent(LandingComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const r = http.expectOne(PIANI);
    if (piani) r.flush(piani);
    else r.flush(null, { status: 503, statusText: 'giù' });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('prezzo, durata e numero di lezioni sono quelli del server', async () => {
    const el = await monta({
      tiers: [{ tier: 'SQUALO', label: 'Squalo', priceEur: 83 }],
      durationDays: 31,
      lezioni: 140,
    });
    const col = el.querySelector('.offerta__col--piena')!.textContent!;
    expect(col).toMatch(/83\s€/);
    expect(col).toContain('31 giorni');
    expect(col).toContain('oltre 140 lezioni');
  });

  it('⚠️ senza risposta la colonna resta vera: nessun prezzo inventato', async () => {
    const el = await monta(null);
    const col = el.querySelector('.offerta__col--piena')!.textContent!;
    expect(col).not.toContain('€');
    expect(col).toContain('senza rinnovo automatico');
    expect(col).toContain('Tutto l’archivio delle lezioni video');
  });

  it('ogni card dice come ci si accede', async () => {
    const el = await monta(null);
    const card = Array.from(el.querySelectorAll('.offer__card'));
    expect(card.length).toBeGreaterThan(5);
    for (const c of card) expect(c.querySelector('.badge')?.textContent?.trim()).toBeTruthy();
  });
});
