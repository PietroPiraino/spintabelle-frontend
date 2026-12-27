import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  it("dovrebbe creare l'app", () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('«Salta al contenuto» è il primo elemento e porta il fuoco in <main>', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await fixture.whenStable();
    const primo = el.querySelector<HTMLElement>('a, button, input, [tabindex]')!;
    expect(primo.textContent).toContain('Salta al contenuto');
    primo.click();
    expect(document.activeElement).toBe(el.querySelector('main'));
    el.remove();
    window.scrollTo(0, 0); // il fuoco scorre la pagina: non lasciarla così alle altre prove
  });
});
