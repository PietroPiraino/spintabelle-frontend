import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './http-error';

describe('apiErrorMessage', () => {
  const con = (status: number, error: unknown) =>
    apiErrorMessage(new HttpErrorResponse({ status, error }), 'Riprova fra poco.');

  it('un guasto del server non si legge mai in inglese', () => {
    expect(con(500, { message: 'Internal server error' })).toBe('Riprova fra poco.');
    expect(con(502, '<html>Bad Gateway</html>')).toBe('Riprova fra poco.');
  });

  it('una frase scritta per l’utente passa così com’è', () => {
    expect(con(409, { message: 'Questo nickname è già in uso.' })).toBe(
      'Questo nickname è già in uso.',
    );
  });
});
