import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ScadenzaComponent } from './scadenza.component';

describe('ScadenzaComponent', () => {
  function testo(role: string, giorni: number | null): string {
    TestBed.resetTestingModule();
    const user = signal({
      role,
      subscriptionExpiresAt:
        giorni === null ? null : new Date(Date.now() + giorni * 864e5).toISOString(),
    });
    TestBed.configureTestingModule({
      imports: [ScadenzaComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: AuthService, useValue: { user } },
      ],
    });
    const f = TestBed.createComponent(ScadenzaComponent);
    f.detectChanges();
    return (f.nativeElement as HTMLElement).textContent!.trim();
  }

  it('compare negli ultimi 7 giorni, non prima e non dopo', () => {
    expect(testo('SQUALO', 5)).toContain('Il tuo abbonamento finisce');
    expect(testo('SQUALO', 6.9)).toContain('Rinnova');
    expect(testo('SQUALO', 8)).toBe('');
    expect(testo('SQUALO', -2)).toBe('');
    expect(testo('SQUALO', null)).toBe('');
  });

  it('⚠️ chi non ha un ruolo che scade non legge niente, anche con una data rimasta', () => {
    expect(testo('STAKATO', 3)).toBe('');
    expect(testo('USER', 3)).toBe('');
  });
});
