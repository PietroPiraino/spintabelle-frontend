import { fileCalendario, linkGoogleCalendar } from './calendario';

const sessione = {
  id: 'abc',
  title: 'Bastogne87 • Review delle partite di PérezRosso; bui, bottone e big blind',
  description: 'Prima riga\nseconda, con virgola',
  startsAt: '2027-01-07T20:45:00.000Z',
  durationMin: 75,
  mode: 'LIVEKIT' as const,
};

describe('calendario delle live', () => {
  const file = fileCalendario([sessione], Date.UTC(2027, 0, 1, 10));
  /** Il file come lo ricompone un calendario: le righe piegate si riuniscono. */
  const righe = file.replace(/\r\n /g, '').split('\r\n');

  it('inizio, fine e avviso, in ora universale', () => {
    expect(righe).toContain('DTSTART:20270107T204500Z');
    expect(righe).toContain('DTEND:20270107T220000Z');
    expect(righe).toContain('TRIGGER:-PT30M');
    expect(righe).toContain('UID:live-abc@bestfishforever.it');
  });

  it('⚠️ virgole, punti e virgola e a capo sono protetti, o il titolo si tronca', () => {
    expect(righe).toContain(
      'SUMMARY:Bastogne87 • Review delle partite di PérezRosso\\; bui\\, bottone e big blind',
    );
    expect(righe.find((r) => r.startsWith('DESCRIPTION:Prima'))).toContain(
      'Prima riga\\nseconda\\, con virgola',
    );
  });

  it('⚠️ nessuna riga supera i 75 byte, e nessun carattere si spezza', () => {
    for (const r of file.split('\r\n'))
      expect(new TextEncoder().encode(r).length).toBeLessThanOrEqual(75);
    expect(file).not.toContain('\uFFFD');
    expect(file.endsWith('END:VCALENDAR\r\n')).toBeTrue();
  });

  it('Google Calendar: un link già compilato', () => {
    const u = new URL(linkGoogleCalendar(sessione));
    expect(u.host).toBe('calendar.google.com');
    expect(u.searchParams.get('dates')).toBe('20270107T204500Z/20270107T220000Z');
    expect(u.searchParams.get('details')).toContain('/live/abc/stanza');
  });
});
