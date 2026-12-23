/* Bigfoot-Jagd – läuft nur in der Android-App, nachdem die Seite geladen ist. Verbindet das Spiel mit dem Handy. */
(() => {
  /* Einladen öffnet das Teilen-Menü von Android (die eingebaute Webansicht kann das nicht selbst) */
  navigator.share = d => { BigfootApp.teilen([d.text, d.url].filter(Boolean).join('\n')); return Promise.resolve(); };
  /* Zurück-Taste: true heißt erledigt, sonst geht die App in den Hintergrund */
  window.zurueckTaste = () => {
    try {
      if (!$('#blatt').hidden) { const k = $('#blatt [data-tu=zu]') || $('#blatt [data-tu=fortsetzen]') || $('#blatt [data-tu=lobby]') || $('#blatt [data-tu=menu]'); if (k) k.click(); return true; }
      if (zustand === 'jagd') { if (!$('#zurufe').hidden) $('#zurufe').hidden = true; else pausieren(); return true; }
      if (zustand === 'menu' && menuBild === 'figur') { bildWechseln(figurZurueck); return true; }
      if (zustand === 'menu' && menuBild === 'lobby' && !mit) { $('#pLobby [data-l=zu]').click(); return true; }
    } catch { /* Seite noch nicht fertig */ }
    return false;
  };
  window.imMenue = () => { try { return zustand === 'menu' && menuBild === 'revier' && $('#blatt').hidden; } catch { return true; } };
})();
