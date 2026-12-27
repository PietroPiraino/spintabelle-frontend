/** Durata di un video a parole: «43 min», «1 h 12 min». Vuota se non si sa. */
export function durataVideo(secondi: number | undefined): string {
  if (!secondi || secondi <= 0) return '';
  const min = Math.max(1, Math.round(secondi / 60));
  if (min < 60) return `${min} min`;
  const resto = min % 60;
  return `${Math.floor(min / 60)} h${resto ? ` ${resto} min` : ''}`;
}

/** Un punto del video, come lo scrive il player: «43:10», «1:02:03». */
export function minutaggio(secondi: number): string {
  const s = Math.max(0, Math.floor(secondi));
  const due = (n: number) => String(n).padStart(2, '0');
  const ore = Math.floor(s / 3600);
  const min = Math.floor((s % 3600) / 60);
  return ore ? `${ore}:${due(min)}:${due(s % 60)}` : `${min}:${due(s % 60)}`;
}
