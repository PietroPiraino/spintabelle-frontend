import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ProssimoPassoComponent } from './prossimo-passo.component';

describe('ProssimoPassoComponent', () => {
  function monta(dentro: boolean) {
    const acceso = signal(dentro);
    TestBed.configureTestingModule({
      imports: [ProssimoPassoComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { isAuthenticated: computed(() => acceso()) },
        },
      ],
    });
    const fixture = TestBed.createComponent(ProssimoPassoComponent);
    fixture.componentRef.setInput('titolo', 'Titolo');
    fixture.componentRef.setInput('testo', 'Testo');
    fixture.componentRef.setInput('passi', [
      { etichetta: 'Allenati', percorso: '/allenamento', params: { stack: '10' } },
    ]);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('a')!;
  }

  it('chi non ha un account passa dalla registrazione, e la pagina resta scritta', () => {
    const a = monta(false);
    expect(a.getAttribute('href')).toBe(
      '/registrazione?redirect=%2Fallenamento%3Fstack%3D10',
    );
    expect(a.getAttribute('rel')).toBe('nofollow');
  });

  it('chi ha fatto l’accesso ci va diretto, con le stesse parole', () => {
    const a = monta(true);
    expect(a.getAttribute('href')).toBe('/allenamento?stack=10');
    expect(a.textContent!.trim()).toBe('Allenati');
  });
});
