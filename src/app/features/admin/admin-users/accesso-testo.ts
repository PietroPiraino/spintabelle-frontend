import type { AccessoView, MotivoAccesso } from '../../../core/models/api.models';

const DATA = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const DATA_ORA = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Un motivo di «Cosa vede adesso», in una frase.
 *
 * ⚠️ `switch` ESAUSTIVO senza `default`: un motivo nuovo nel backend qui non
 * compila finché non ha la sua frase.
 */
export function motivoTesto(m: MotivoAccesso): string {
  switch (m.tipo) {
    case 'EMAIL':
      return 'Email non confermata: non può accedere finché non la conferma.';
    case 'GRATUITO':
      return 'Nessun abbonamento: vede solo le lezioni gratuite.';
    case 'SCADUTO':
      return `Abbonamento scaduto il ${DATA.format(new Date(m.dal))}: vede solo le lezioni gratuite.`;
    case 'SOSPESO':
      return `Accesso ai contenuti sospeso dal ${DATA.format(new Date(m.dal))}.`;
    case 'CONDIZIONI':
      return 'Condizioni d’uso da accettare: il sito gliele chiede alla prima lezione, al primo documento o alla prima live.';
    case 'LIMITE':
      return `Limite di ${m.contenuto === 'LEZIONE' ? 'lezioni nuove' : 'documenti'} raggiunto: si sblocca il ${DATA_ORA.format(new Date(m.finoAl))}.`;
    case 'LEZIONI_EXTRA':
      return `${m.restanti === 1 ? 'Ha ancora 1 lezione' : `Ha ancora ${m.restanti} lezioni`} in più, fino al ${DATA_ORA.format(new Date(m.finoAl))}.`;
  }
}

/** La riga che risponde sì o no. */
export function accessoTesto(a: AccessoView): string {
  if (!a.vede) return 'Adesso non vede i contenuti per abbonati.';
  return a.scadeIl
    ? `Vede lezioni, documenti e live fino al ${DATA.format(new Date(a.scadeIl))}.`
    : 'Vede lezioni, documenti e live, senza scadenza.';
}
