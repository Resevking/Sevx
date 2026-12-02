/* KI-Garage · data.js
   Alle Inhalte und Stellschrauben fürs Balancing. Wer am Spielgefühl drehen will,
   ist hier richtig: Preise, Dauer, Kapazitäten, Zielgruppen, Ereignisse.
   Geld in €, Zeit in Spieltagen (30 Tage = 1 Monat), Rechenleistung in "RE"
   (Recheneinheiten pro Tag). */
(function (K) {
  'use strict';
  const D = {};

  // ------------------------------------------------------------------ Grundwerte
  D.CONFIG = {
    saveVersion: 1,
    saveKey: 'ki-garage.save.v1',
    secondsPerDay: 2.0, // Echtzeit-Sekunden pro Spieltag bei 1×
    speeds: [1, 2, 4],
    startCash: 3000, // Startkapital von Tante Tera
    daysPerMonth: 30,
    historyDays: 240, // so viele Tageswerte bleiben für Diagramme
    historyMonths: 120,
    newsMax: 60,
    reviewsMax: 40,
    chatMax: 80,
    feedbackPerDay: 8, // 👍/👎 pro Spieltag, die etwas bringen
    feedbackData: 1, // Trainingsdaten pro 👍/👎 im Chat (fürs nächste Modell; IQ gibt es nur im Swipe-Training, wo richtig/falsch zählt)
    feedbackQuality: 0, // Feinschliff (IQ) pro Chat-Bewertung
    feedbackCap: 3,
    cardsMax: 12, // Swipe-Training: so viele Karten passen in den Stapel
    cardsPerDay: 1, // neue Karten pro Spieltag
    cardsStart: 6,
    cardData: 4, // Daten für eine richtige Einschätzung (falsch: genauso viel Abzug)
    cardTune: 0.05, // Feinschliff (IQ) pro richtiger Einschätzung
    bailout: 5000, // Tante Teras Notkredit (einmal pro Spiel)
    overdraftBase: 2500, // Dispo-Rahmen am Anfang
    overdraftRevenueMonths: 1.5, // + so viele Monatsumsätze Dispo
    bankruptDays: 40, // Tage über dem Dispo-Limit bis zur Pleite
    energyPerRE: 0.00006, // Stromkosten pro verbrauchter Recheneinheit
    priceChangeCooldown: 7, // Tage zwischen Preisänderungen pro Abo
    eventMinGap: 12, // min. Tage zwischen zwei Zufallsereignissen
    eventChancePerDay: 0.05,
    offlineMaxDays: 5, // so viele Spieltage laufen höchstens weiter, während das Spiel zu ist
    offlineMinutesPerDay: 15, // Echtzeit-Minuten pro Offline-Spieltag
    startQuality: 5,
    trainShares: [0.25, 0.5, 0.75, 1],
    cloudTrainPricePerRE: 0.04, // € pro gemieteter Trainings-RE
    supportPerFounder: 3000, // so viele Nutzer betreust du am Anfang selbst
    priceShockK: 0.55, // Zufriedenheitsverlust pro 100 % Preiserhöhung (× 100 Punkte)
    churnBase: 0.02, // Grundkündigungsrate pro Monat bei hoher Zufriedenheit
    churnMax: 0.7, // zusätzliche Kündigungsrate pro Monat bei Zufriedenheit 0
    churnExp: 1.6, // Form der Kündigungskurve
    satHappy: 70, // ab hier kündigt fast niemand
    satSmoothing: 0.09, // wie schnell Zufriedenheit dem Erlebnis folgt (pro Tag)
    trialRate: 0.012, // Anteil der Neugierigen, die pro Tag ein sehr attraktives Angebot ausprobieren
    exReturn: 0.003, // enttäuschte Ex-Nutzer geben dir pro Tag mit dieser Rate eine zweite Chance
    considerUpgrade: 0.012, // Anteil Free-Nutzer, die pro Tag über ein Abo nachdenken
    upgradeGate: 0.25, // wie streng Free-Nutzer abwägen, ob sich ein Abo lohnt (× Zahlungsbereitschaft)
    womK: 0.006, // Mundpropaganda: neu neugierige Menschen pro begeistertem Nutzer und Tag
    habituation: 0.012, // wie schnell sich Nutzer an deinen Qualitätsvorsprung gewöhnen (pro Tag)
    awareDecay: 0.0015, // Bekanntheit verblasst pro Tag
    freeBias: 0.35, // Gratis-Bonus (× Zahlungsbereitschaft × Preisempfindlichkeit): so viel 'wertvoller' fühlt sich kostenlos an
    freeBiasMax: 6, // … aber höchstens so viele €
    logitTemp: 0.35, // Zufall in der Abo-Wahl (× Zahlungsbereitschaft): kleiner = Leute wählen strikter das beste Angebot
  };

  // ------------------------------------------------------------------ Mentorin
  D.MENTOR = { name: 'Tante Tera', icon: '👩‍🔧' };

  // ------------------------------------------------------------------ Zielgruppen
  // size: Menschen in der Zielgruppe · wtp: Zahlungsbereitschaft €/Monat für ein Standard-Produkt
  // payers: Anteil, der überhaupt für ein Abo zahlen kann/will (Kinder ohne Konto zahlen nie)
  // msgs: Nachrichten pro Tag · qBar: Anspruch an Qualität · relW/trustW/priceW: Gewichtung im Zufriedenheitsurteil
  // wom: Mundpropaganda · adopt: KI-Akzeptanz über die Zeit (logistisch: mid = Tag, k = Steilheit, max)
  D.SEGMENTS = [
    { id: 'schueler', name: 'Schüler & Studis', short: 'Schüler', icon: '🎒', size: 1800000, wtp: 7, payers: 0.4, msgs: { free: 8, paid: 26 }, qBar: 0.85, relW: 0.8, trustW: 0.5, priceW: 1.35, wom: 1.5, startAware: 0.0012, adopt: { mid: 480, k: 0.008, max: 0.93 } },
    { id: 'kreative', name: 'Kreative', short: 'Kreative', icon: '🎨', size: 700000, wtp: 16, payers: 0.7, msgs: { free: 8, paid: 34 }, qBar: 1.0, relW: 0.9, trustW: 0.7, priceW: 1.0, wom: 1.25, startAware: 0.0006, adopt: { mid: 640, k: 0.007, max: 0.86 } },
    { id: 'entwickler', name: 'Entwickler:innen', short: 'Devs', icon: '💻', size: 450000, wtp: 28, payers: 0.85, msgs: { free: 12, paid: 60 }, qBar: 1.25, relW: 1.15, trustW: 0.7, priceW: 0.8, wom: 1.1, startAware: 0.0008, adopt: { mid: 420, k: 0.009, max: 0.96 } },
    { id: 'firmen', name: 'Firmen', short: 'Firmen', icon: '🏢', size: 120000, wtp: 95, payers: 1, msgs: { free: 6, paid: 120 }, qBar: 1.15, relW: 1.6, trustW: 1.6, priceW: 0.5, wom: 0.6, startAware: 0.0, adopt: { mid: 900, k: 0.006, max: 0.9 } },
    { id: 'alltag', name: 'Alltags-Leute', short: 'Alltag', icon: '🛒', size: 3500000, wtp: 5, payers: 0.5, msgs: { free: 5, paid: 14 }, qBar: 0.7, relW: 0.75, trustW: 1.0, priceW: 1.4, wom: 1.0, startAware: 0.0002, adopt: { mid: 1050, k: 0.005, max: 0.85 } },
  ];

  // Marktstandard: welche Qualität (IQ) Nutzer gerade erwarten. Wächst mit der Zeit,
  // Konkurrenz-Ereignisse schieben ihn zusätzlich.
  D.EXPECT = { start: 6, range: 140, tau: 1500 };

  // ------------------------------------------------------------------ KI-Modelle (Training)
  // q: IQ bei voller Datenmenge · msgCost: Rechenaufwand pro Nachricht (Vielfaches)
  // trainRE: Rechenaufwand fürs Training · data: benötigte Trainingsdaten · fee: Fixkosten (Strom, Tools)
  D.MODELS = [
    { id: 'mini', name: 'Mini', params: '10 Mio.', q: 5, msgCost: 1, trainRE: 0, data: 0, fee: 0, minDays: 0 },
    { id: 'klein', name: 'Klein', params: '120 Mio.', q: 19, msgCost: 1.4, trainRE: 25000, data: 150, fee: 200, minDays: 6 },
    { id: 'mittel', name: 'Mittel', params: '1,5 Mrd.', q: 37, msgCost: 2.2, trainRE: 300000, data: 1500, fee: 2500, minDays: 15 },
    { id: 'gross', name: 'Groß', params: '20 Mrd.', q: 60, msgCost: 3.2, trainRE: 3e6, data: 12000, fee: 25000, minDays: 30 },
    { id: 'riesig', name: 'Riesig', params: '200 Mrd.', q: 88, msgCost: 4.5, trainRE: 30e6, data: 80000, fee: 200000, minDays: 45 },
    { id: 'gigant', name: 'Gigantisch', params: '2 Bio.', q: 122, msgCost: 6, trainRE: 250e6, data: 300000, fee: 800000, minDays: 70 },
    { id: 'titan', name: 'Titan', params: '20 Bio.', q: 165, msgCost: 8, trainRE: 2e9, data: 1.5e6, fee: 5e6, minDays: 100 },
  ];

  // ------------------------------------------------------------------ Server & Standorte
  // cap: Recheneinheiten pro Tag · price: Kaufpreis · upkeep: Strom & Wartung pro Monat · slots: Platzbedarf
  D.SERVERS = [
    { id: 'laptop', name: 'Alter Laptop', icon: '💻', cap: 2500, price: 0, upkeep: 15, slots: 1, max: 1, desc: 'Lüfter klingt wie ein Föhn. Läuft aber.' },
    { id: 'gamingpc', name: 'Gaming-PC', icon: '🖥️', cap: 10000, price: 800, upkeep: 45, slots: 1, desc: 'RGB-Beleuchtung macht die KI 3 % schlauer. Gefühlt.' },
    { id: 'rack', name: 'Server-Rack', icon: '🗄️', cap: 180000, price: 9500, upkeep: 380, slots: 2, desc: 'Ein echter Server. Mit Kabelsalat.' },
    { id: 'gpu', name: 'GPU-Server', icon: '🎛️', cap: 1.6e6, price: 65000, upkeep: 2400, slots: 2, desc: '8 Grafikkarten, die sich wie ein Düsenjet anhören.' },
    { id: 'cluster', name: 'GPU-Cluster', icon: '🏭', cap: 13e6, price: 450000, upkeep: 16000, slots: 6, desc: 'Braucht eigene Kühlung und einen eigenen Hausmeister.' },
    { id: 'pod', name: 'KI-Superpod', icon: '🛸', cap: 100e6, price: 3.2e6, upkeep: 110000, slots: 12, desc: 'Ein Schrank voller Zukunft.' },
    { id: 'quantum', name: 'Quanten-Kern', icon: '🔮', cap: 800e6, price: 26e6, upkeep: 800000, slots: 20, req: 'chips', desc: 'Rechnet gleichzeitig richtig und falsch. Meistens richtig.' },
  ];
  D.LOCATIONS = [
    { id: 'garage', name: 'Garage von Tante Tera', icon: '🏚️', slots: 3, rent: 0, price: 0, desc: 'Zwischen Rasenmäher und Weihnachtsdeko.' },
    { id: 'buero', name: 'Hinterhof-Büro', icon: '🏢', slots: 10, rent: 600, price: 2000, desc: 'Mit Kaffeemaschine! Und Schimmel.' },
    { id: 'loft', name: 'Loft im Techpark', icon: '🏙️', slots: 36, rent: 2500, price: 15000, desc: 'Sichtbeton, Kicker, Hafermilch.' },
    { id: 'rz', name: 'Eigenes Rechenzentrum', icon: '🏗️', slots: 140, rent: 14000, price: 150000, desc: 'Brummt wie ein Bienenstock.' },
    { id: 'campus', name: 'KI-Campus', icon: '🌆', slots: 600, rent: 60000, price: 1.5e6, desc: 'Mit Rutsche vom 3. Stock in die Kantine.' },
    { id: 'orbit', name: 'Orbit-Rechenzentrum', icon: '🛰️', slots: 3000, rent: 300000, price: 30e6, req: 'quantum', desc: 'Kühlung? Weltraum. Problem gelöst.' },
  ];
  // Cloud-Miete: keine Plätze nötig, sofort an/aus, aber teurer im Betrieb
  D.CLOUD = { name: 'Cloud-Miete', icon: '☁️', capPerUnit: 160000, pricePerUnit: 700, maxUnits: 20000 };

  // ------------------------------------------------------------------ Team
  D.TEAM = [
    { id: 'dev', name: 'Entwickler:in', icon: '👩‍💻', salary: 4500, desc: 'Forschung geht schneller (+15 % je Person, abnehmend).' },
    { id: 'support', name: 'Support', icon: '🎧', salary: 2800, desc: 'Betreut 25.000 Nutzer. Ohne Support werden Leute sauer.' },
    { id: 'marketing', name: 'Marketing', icon: '📣', salary: 4000, desc: 'Mehr Bekanntheit jeden Tag (+12 % je Person, abnehmend).' },
    { id: 'safety', name: 'Sicherheit', icon: '🛡️', salary: 6000, desc: '+5 Sicherheit je Person. Weniger Skandale.' },
  ];
  D.SUPPORT_PER_PERSON = 25000;

  // ------------------------------------------------------------------ Funktionen (Forschung)
  // w: wie wichtig die Funktion jeder Zielgruppe ist (0–3) · load: Mehrbedarf an Rechenleistung pro Nachricht
  // marketDay: ab wann die Konkurrenz sie typischerweise hat · global: wirkt fürs ganze Produkt (nicht pro Abo)
  // tiers: in welche Abos sie nach der Forschung automatisch kommt
  const W = (schueler, kreative, entwickler, firmen, alltag) => ({ schueler, kreative, entwickler, firmen, alltag });
  D.FEATURES = [
    { id: 'smalltalk', name: 'Smalltalk', icon: '💬', cat: 'sprache', cost: 0, days: 0, reqQ: 0, req: [], w: W(0, 0, 0, 0, 0), load: 0, marketDay: 0, start: true, tiers: ['free', 'plus', 'pro', 'business'], desc: 'Dein Bot kann plaudern. Mehr oder weniger.' },
    { id: 'rechtschreibung', name: 'Rechtschreibhilfe', icon: '✍️', cat: 'sprache', cost: 250, days: 2, reqQ: 0, req: [], w: W(0.8, 0.5, 0.2, 0.5, 0.6), load: 0.05, marketDay: 20, tiers: ['free', 'plus', 'pro', 'business'], desc: 'Korrigiert Texte. Schluss mit „seit/seid“.' },
    { id: 'witze', name: 'Witze-Modul', icon: '😂', cat: 'kreativ', cost: 400, days: 3, reqQ: 8, req: [], w: W(1.0, 0.4, 0.2, 0.1, 0.7), load: 0.05, marketDay: 70, tiers: ['free', 'plus', 'pro', 'business'], desc: 'Erzählt Witze. Manche sind sogar lustig.' },
    { id: 'mathe', name: 'Mathe-Löser', icon: '➗', cat: 'wissen', cost: 700, days: 4, reqQ: 12, req: [], w: W(1.5, 0.1, 0.6, 0.4, 0.3), load: 0.08, marketDay: 90, tiers: ['plus', 'pro', 'business'], desc: 'Rechnet. Diesmal richtig.' },
    { id: 'gedaechtnis', name: 'Gedächtnis', icon: '🧠', cat: 'wissen', cost: 1800, days: 6, reqQ: 16, req: [], w: W(0.6, 0.8, 0.7, 0.8, 1.0), load: 0.12, marketDay: 210, tiers: ['plus', 'pro', 'business'], desc: 'Merkt sich Namen und Vorlieben.' },
    { id: 'uebersetzer', name: 'Übersetzer', icon: '🌍', cat: 'sprache', cost: 2500, days: 7, reqQ: 18, req: ['rechtschreibung'], w: W(0.9, 0.4, 0.3, 1.1, 0.8), load: 0.08, marketDay: 160, tiers: ['plus', 'pro', 'business'], desc: 'Spricht Englisch, Französisch, Spanisch. Öffnet den Weltmarkt.' },
    { id: 'websuche', name: 'Websuche', icon: '🔎', cat: 'wissen', cost: 4500, days: 8, reqQ: 24, req: [], w: W(0.9, 0.7, 0.9, 1.0, 1.1), load: 0.2, marketDay: 300, tiers: ['plus', 'pro', 'business'], desc: 'Aktuelles Wissen statt Ausreden. Weniger Halluzinationen.' },
    { id: 'tutor', name: 'Hausaufgaben-Tutor', icon: '📚', cat: 'wissen', cost: 6000, days: 8, reqQ: 28, req: ['mathe'], w: W(2.4, 0.1, 0.1, 0.1, 0.4), load: 0.1, marketDay: 380, tiers: ['plus', 'pro'], desc: 'Erklärt Schritt für Schritt statt abzuschreiben.' },
    { id: 'code', name: 'Code-Assistent', icon: '⌨️', cat: 'werkzeuge', cost: 8000, days: 10, reqQ: 30, req: ['mathe'], w: W(0.4, 0.2, 3.0, 0.9, 0.0), load: 0.2, marketDay: 260, tiers: ['pro', 'business'], desc: 'Schreibt Programme. Und erklärt Fehlermeldungen.' },
    { id: 'stimme', name: 'Sprachausgabe', icon: '🔊', cat: 'sprache', cost: 5000, days: 7, reqQ: 22, req: [], w: W(0.3, 0.3, 0.1, 0.3, 1.8), load: 0.15, marketDay: 360, tiers: ['plus', 'pro', 'business'], desc: 'Dein Bot spricht laut. Wirklich, mach den Ton an.' },
    { id: 'bild', name: 'Bildgenerator', icon: '🎨', cat: 'kreativ', cost: 14000, days: 12, reqQ: 34, req: [], w: W(1.0, 3.0, 0.3, 0.5, 0.6), load: 0.8, marketDay: 420, tiers: ['pro', 'business'], desc: 'Malt Bilder. Aus Emojis, aber mit Herz.' },
    { id: 'hoeren', name: 'Spracheingabe', icon: '🎙️', cat: 'sprache', cost: 6500, days: 8, reqQ: 30, req: ['stimme'], w: W(0.3, 0.3, 0.2, 0.5, 1.5), load: 0.12, marketDay: 470, tiers: ['plus', 'pro', 'business'], desc: 'Versteht gesprochene Sprache.' },
    { id: 'berater', name: 'Strategie-Berater', icon: '🧭', cat: 'werkzeuge', cost: 9000, days: 9, reqQ: 32, req: ['websuche'], w: W(0.1, 0.3, 0.3, 1.4, 0.2), load: 0.1, marketDay: 600, tiers: ['pro', 'business'], desc: 'Dein Bot berät dich bei deiner Firma. Und deine Kunden bei ihrer.' },
    { id: 'datenschutz', name: 'Datenschutz-Modus', icon: '🔒', cat: 'vertrauen', cost: 11000, days: 10, reqQ: 25, req: [], w: W(0.1, 0.3, 0.5, 2.4, 0.6), load: 0.05, marketDay: 520, tiers: ['business'], desc: 'Gespräche bleiben privat. Firmen lieben das.' },
    { id: 'api', name: 'Business-API', icon: '🔌', cat: 'werkzeuge', cost: 20000, days: 14, reqQ: 42, req: ['code'], w: W(0.0, 0.2, 1.6, 2.0, 0.0), load: 0.25, marketDay: 480, tiers: ['business'], desc: 'Andere Apps können deinen Bot einbauen.' },
    { id: 'musik', name: 'Musikgenerator', icon: '🎵', cat: 'kreativ', cost: 32000, days: 15, reqQ: 48, req: ['bild'], w: W(0.8, 2.2, 0.1, 0.3, 0.5), load: 1.0, marketDay: 720, tiers: ['pro', 'business'], desc: 'Komponiert Melodien. Hörbar!' },
    { id: 'agenten', name: 'Agenten-Modus', icon: '🦾', cat: 'werkzeuge', cost: 90000, days: 20, reqQ: 64, req: ['code', 'websuche'], w: W(0.4, 0.6, 2.2, 2.6, 0.7), load: 1.6, marketDay: 1000, tiers: ['pro', 'business'], desc: 'Erledigt Aufgaben selbstständig. Sogar in deiner Firma.' },
    { id: 'video', name: 'Videogenerator', icon: '🎬', cat: 'kreativ', cost: 160000, days: 24, reqQ: 72, req: ['bild'], w: W(1.1, 3.0, 0.2, 0.8, 0.6), load: 3.0, marketDay: 1100, tiers: ['pro', 'business'], desc: 'Kleine Filme. Ruckelig, aber oscarreif.' },
    // Vertrauen & Sicherheit (wirken global)
    { id: 'filter', name: 'Jugendschutz-Filter', icon: '🧸', cat: 'vertrauen', cost: 3000, days: 5, reqQ: 10, req: [], global: true, safety: 10, trust: { alltag: 6, schueler: 2 }, w: W(0, 0, 0, 0, 0), load: 0.02, marketDay: 400, desc: 'Keine fiesen Antworten für Kinder. Eltern atmen auf.' },
    { id: 'faktencheck', name: 'Faktencheck', icon: '✅', cat: 'vertrauen', cost: 14000, days: 10, reqQ: 36, req: ['websuche'], global: true, safety: 18, trust: { firmen: 6, entwickler: 3, alltag: 3 }, w: W(0, 0, 0, 0, 0), load: 0.1, marketDay: 700, desc: 'Prüft Antworten, bevor sie rausgehen. Halbiert Peinlichkeiten.' },
    { id: 'redteam', name: 'Red-Teaming', icon: '🕵️', cat: 'vertrauen', cost: 45000, days: 15, reqQ: 50, req: ['filter'], global: true, safety: 22, trust: { firmen: 4 }, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 900, desc: 'Profis versuchen, deinen Bot auszutricksen. Damit es sonst keiner schafft.' },
    { id: 'alignment', name: 'Alignment-Forschung', icon: '🧭', cat: 'vertrauen', cost: 400000, days: 30, reqQ: 85, req: ['redteam'], global: true, safety: 35, trust: { firmen: 5, alltag: 4 }, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 1600, desc: 'Sorgt dafür, dass deine KI will, was gut für alle ist.' },
    { id: 'autosupport', name: 'Auto-Support', icon: '🤝', cat: 'vertrauen', cost: 25000, days: 12, reqQ: 40, req: ['gedaechtnis'], global: true, supportMult: 4, w: W(0, 0, 0, 0, 0), load: 0.03, marketDay: 9999, desc: 'Dein Bot beantwortet Support-Fragen selbst. Ein Support-Mensch schafft 4× so viele Nutzer.' },
    // Technik & Daten (wirken global)
    { id: 'quant', name: 'Quantisierung', icon: '⚡', cat: 'technik', cost: 7000, days: 8, reqQ: 20, req: [], global: true, computeMult: 0.75, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 9999, desc: 'Rechnet mit kleineren Zahlen. 25 % weniger Serverlast.' },
    { id: 'destill', name: 'Destillation', icon: '🧪', cat: 'technik', cost: 70000, days: 18, reqQ: 55, req: ['quant'], global: true, computeMult: 0.7, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 9999, desc: 'Großes Modell bringt kleinem Modell alles bei. 30 % weniger Last.' },
    { id: 'chips', name: 'Eigene KI-Chips', icon: '🔩', cat: 'technik', cost: 2.5e6, days: 40, reqQ: 90, req: ['destill'], global: true, computeMult: 0.5, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 9999, desc: 'Chips nur für deine KI. Halbiert die Last, schaltet Quanten-Kerne frei.' },
    { id: 'autoscale', name: 'Auto-Skalierung', icon: '📈', cat: 'technik', cost: 30000, days: 10, reqQ: 34, req: ['quant'], global: true, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 9999, desc: 'Mietet automatisch Cloud-Server dazu, bevor es eng wird. Kostet Miete, rettet Nerven.' },
    { id: 'crawler', name: 'Web-Crawler', icon: '🕷️', cat: 'daten', cost: 3500, days: 5, reqQ: 10, req: [], global: true, dataPerDay: 60, risk: 'copyright', w: W(0, 0, 0, 0, 0), load: 0, marketDay: 9999, desc: 'Sammelt Texte aus dem Netz. +60 Daten pro Tag. Nicht alle finden das okay.' },
    { id: 'synth', name: 'Synthetische Daten', icon: '🧬', cat: 'daten', cost: 120000, days: 20, reqQ: 60, req: ['crawler'], global: true, dataSynth: true, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 9999, desc: 'Dein Modell erzeugt Trainingsdaten für das nächste. Verbraucht Rechenleistung.' },
    // Endspiel
    { id: 'superhirn', name: 'Superhirn-Kern', icon: '✨', cat: 'technik', cost: 5e7, days: 60, reqQ: 150, req: ['alignment', 'agenten', 'chips'], global: true, endgame: true, w: W(0, 0, 0, 0, 0), load: 0, marketDay: 9999, desc: 'Die letzte Erfindung, die du je machen musst. Was dann passiert, hängt von deiner Sicherheit ab.' },
  ];
  D.FEATURE_CATS = [
    { id: 'sprache', name: 'Sprache' },
    { id: 'wissen', name: 'Wissen' },
    { id: 'kreativ', name: 'Kreativ' },
    { id: 'werkzeuge', name: 'Werkzeuge' },
    { id: 'vertrauen', name: 'Vertrauen' },
    { id: 'technik', name: 'Technik' },
    { id: 'daten', name: 'Daten' },
  ];

  // ------------------------------------------------------------------ Daten kaufen
  D.DATASETS = [
    { id: 'wiki', name: 'Lexikon-Abzug', icon: '📖', data: 120, price: 150, once: true, desc: 'Frei lizenziert. Brav und langweilig.' },
    { id: 'buecher', name: 'Bücher-Paket', icon: '📚', data: 1500, price: 3500, desc: 'Ordentlich lizenziert. 4.000 Romane.' },
    { id: 'foren', name: 'Forenarchiv', icon: '🗂️', data: 15000, price: 30000, risk: 'copyright', desc: 'Günstig, aber rechtlich… kreativ.' },
    { id: 'premium', name: 'Premium-Datensatz', icon: '💎', data: 250000, price: 650000, desc: 'Handverlesen von Fachleuten.' },
    { id: 'archiv', name: 'Welt-Archiv', icon: '🏛️', data: 4e6, price: 9e6, desc: 'Alles, was je gedruckt wurde. Fast.' },
  ];
  D.DATA_PER_MSG = 0.0008; // Daten pro Nachricht, wenn Nutzer-Chats zum Training freigegeben sind

  // ------------------------------------------------------------------ Abos
  D.TIERS = [
    { id: 'free', name: 'Free', price: 0, minPrice: 0, maxPrice: 0, priority: 0, limits: [5, 10, 20, 50, 0], limit: 20, desc: 'Kostenlos. Lockt Leute an, kostet dich aber Rechenleistung.' },
    { id: 'plus', name: 'Plus', price: 4.99, minPrice: 0.99, maxPrice: 59, priority: 1, desc: 'Das Einsteiger-Abo.' },
    { id: 'pro', name: 'Pro', price: 14.99, minPrice: 1.99, maxPrice: 199, priority: 2, unlock: { subs: 50 }, who: 'für Viel-Nutzer', desc: 'Für Viel-Nutzer. Schwere Funktionen gehören hierher.' },
    { id: 'business', name: 'Business', price: 49, minPrice: 4.99, maxPrice: 999, priority: 3, unlock: { anyFeature: ['datenschutz', 'api', 'code'] }, who: 'für Firmen', desc: 'Für Firmen: Zuverlässigkeit, Datenschutz, API.' },
  ];
  D.PRICE_STEPS = [0.5, 1, 5]; // Schritte der −/+ Knöpfe
  D.ADS = { revenuePerUserDay: 0.004, satPenalty: 9, valueMult: 0.85 };

  // ------------------------------------------------------------------ Werbung
  // boost: Bekanntheitszuwachs pro Tag (× noch Unbekannte) während der Kampagne
  D.CAMPAIGNS = [
    { id: 'post', name: 'Social-Media-Post', icon: '📱', cost: 0, days: 3, cooldown: 12, boost: { schueler: 0.00078, kreative: 0.00044, entwickler: 0.00022 }, desc: 'Gratis. Erreicht vor allem Freunde von Freunden.' },
    { id: 'flyer', name: 'Flyer an der Uni', icon: '📄', cost: 300, days: 7, cooldown: 7, boost: { schueler: 0.00133 }, desc: 'Klebt an jedem Schwarzen Brett.' },
    { id: 'forum', name: 'Post im Entwicklerforum', icon: '🧵', cost: 0, days: 4, cooldown: 20, boost: { entwickler: 0.00133 }, req: 'code', desc: 'Devs lieben Demos. Und hassen Werbung.' },
    { id: 'influencer', name: 'Influencer-Deal', icon: '🤳', cost: 6000, days: 14, cooldown: 14, boost: { schueler: 0.00267, kreative: 0.002, alltag: 0.00044 }, desc: '„Unbezahlte Werbung“ (bezahlt).' },
    { id: 'podcast', name: 'Podcast-Werbung', icon: '🎧', cost: 15000, days: 21, cooldown: 21, boost: { entwickler: 0.00222, kreative: 0.00111, alltag: 0.00067 }, desc: '„Dieser Podcast wird präsentiert von …“' },
    { id: 'messe', name: 'Stand auf der Tech-Messe', icon: '🏛️', cost: 40000, days: 10, cooldown: 60, boost: { firmen: 0.00667, entwickler: 0.00267 }, desc: 'Gratis-Kugelschreiber inklusive.' },
    { id: 'tv', name: 'TV-Spot zur Primetime', icon: '📺', cost: 350000, days: 30, cooldown: 60, boost: { alltag: 0.00311, schueler: 0.00133, firmen: 0.00089, kreative: 0.00089 }, desc: 'Deine Oma wird anrufen.' },
    { id: 'welt', name: 'Weltweite Kampagne', icon: '🌐', cost: 3e6, days: 45, cooldown: 90, boost: { schueler: 0.00267, kreative: 0.00267, entwickler: 0.00267, firmen: 0.00267, alltag: 0.00267 }, req: 'weltmarkt', desc: 'Billboards von Tokio bis Toronto.' },
  ];
  // Weltmarkt: nach dem Übersetzer buchbar. Vervielfacht alle Zielgruppen.
  D.WORLD = { cost: 2e6, mult: 6, reqFeature: 'uebersetzer', reqUsers: 100000 };

  // ------------------------------------------------------------------ Konkurrenz
  // Erfundene Firmen. q = Faktor auf den Marktstandard · price = Preis relativ zur Zahlungsbereitschaft
  D.COMPETITORS = [
    { id: 'plauderwerk', name: 'Plauderwerk', icon: '🦜', style: 'Günstig & lustig', q: 0.95, price: 0.75, focus: { schueler: 1.25, alltag: 1.2, kreative: 1.0, entwickler: 0.8, firmen: 0.6 } },
    { id: 'kortex', name: 'Kortex AG', icon: '🏦', style: 'Teuer & seriös', q: 1.05, price: 1.25, focus: { firmen: 1.5, entwickler: 1.15, alltag: 0.8, schueler: 0.6, kreative: 0.8 } },
    { id: 'neuronova', name: 'NeuroNova', icon: '🚀', style: 'Hype-Startup', q: 1.0, price: 1.0, focus: { kreative: 1.35, entwickler: 1.1, schueler: 1.0, alltag: 0.8, firmen: 0.7 } },
  ];

  // ------------------------------------------------------------------ Persönlichkeiten
  D.PERSONALITIES = [
    { id: 'freundlich', name: 'Freundlich', icon: '😊', desc: 'Lieb, hilfsbereit, viele Emojis.', appeal: { alltag: 4, schueler: 1 } },
    { id: 'frech', name: 'Frech', icon: '😏', desc: 'Sarkastisch, witzig, manchmal zu ehrlich.', appeal: { schueler: 4, kreative: 2, firmen: -4 } },
    { id: 'nerd', name: 'Nerdig', icon: '🤓', desc: 'Fakten, Zahlen, Fußnoten.', appeal: { entwickler: 4, firmen: 2, alltag: -2 } },
    { id: 'poet', name: 'Poetisch', icon: '🎭', desc: 'Redet in Reimen und Bildern.', appeal: { kreative: 4, alltag: 1, entwickler: -3 } },
  ];
  D.BOT_NAMES = ['Bitty', 'Pixel', 'Klaus-Bot', 'Lumi', 'Fritzi', 'Nova', 'Brainy', 'Kiki', 'Robbi', 'Byte', 'Mimi', 'Toaster'];
  D.BOT_HUES = [212, 265, 330, 12, 150, 45];

  // ------------------------------------------------------------------ Ereignisse
  // Effekte (deklarativ): cash, reputation, safety, data, quality, aware ({seg|all: Δ}), mood ({value, days, reason, seg?}),
  // users ({seg|all: Anzahl Free-Nutzer}), surge ({mult, days}), expect (Δ Marktstandard), compPrice ({mult, days}),
  // equity (Δ Anteil), team ({rolle: Δ}), research (Δ Tage Forschung), serverLoss (id), capMult ({mult, days}),
  // costMult ({mult, days} Serverpreise), chance ({p, win:{…}, lose:{…}}), flag ('name'), news ('Text')
  // cond-Felder: minDay, minUsers, minSubs, minQ, feature, notFeature, dataSharing, minUtil, maxSafety, tier, minCash, month
  D.EVENTS = [
    {
      id: 'kuchen', icon: '🍰', title: 'Zement-Kuchen', minDay: 25, minUsers: 30, weight: 1.4, cooldown: 400, maxSafety: 30,
      text: '{bot} hat einer Oma erklärt, wie man Kuchen mit Zement backt. Ein Screenshot geht viral.',
      choices: [
        { label: 'Öffentlich entschuldigen', effects: { reputation: -2, aware: { all: 0.002 }, news: 'Ehrliche Entschuldigung kommt gut an.' } },
        { label: 'Als Witz vermarkten', effects: { reputation: -6, aware: { schueler: 0.01, kreative: 0.004 }, mood: { value: -6, days: 20, reason: 'Kuchen-Skandal', seg: 'alltag' } } },
        { label: 'Totschweigen', effects: { reputation: -9, mood: { value: -5, days: 25, reason: 'Kuchen-Skandal' } } },
      ],
    },
    {
      id: 'influencer', icon: '🤳', title: 'Ein Influencer liebt dich', minDay: 40, minUsers: 80, minQ: 18, weight: 1.0, cooldown: 300,
      text: '@LeoZockt (2 Mio. Follower) hat {bot} im Stream ausprobiert und konnte nicht aufhören zu lachen.',
      choices: [
        { label: 'Danke sagen 🙏', effects: { aware: { schueler: 0.02, kreative: 0.006 }, surge: { mult: 1.6, days: 6 } } },
        { label: 'Deal anbieten (5.000 €)', cost: 5000, effects: { cash: -5000, aware: { schueler: 0.04, kreative: 0.012 }, surge: { mult: 2.0, days: 8 } } },
      ],
    },
    {
      id: 'stromausfall', icon: '🔌', title: 'Sicherung raus!', minDay: 15, maxDay: 400, location: 'garage', weight: 1.2, cooldown: 200,
      text: 'Tante Tera hat Wasserkocher, Föhn und Rasenmäher gleichzeitig angemacht. Deine Server sind aus.',
      choices: [
        { label: 'Notstrom-Aggregat (400 €)', cost: 400, effects: { cash: -400 } },
        { label: 'Warten, bis Tera den Keller findet', effects: { capMult: { mult: 0.05, days: 2 }, mood: { value: -4, days: 6, reason: 'Ausfall' } } },
      ],
    },
    {
      id: 'gpu_mangel', icon: '🔥', title: 'Grafikkarten-Mangel', minDay: 120, weight: 0.8, cooldown: 360,
      text: 'Krypto-Fans kaufen alle Grafikkarten auf. Serverpreise steigen um 50 % für zwei Monate.',
      choices: [{ label: 'Na toll.', effects: { costMult: { mult: 1.5, days: 60 } } }],
    },
    {
      id: 'investor_seed', icon: '💼', title: 'Business Angel klopft an', minUsers: 400, minRating: 3.2, once: true, weight: 3,
      text: 'Frau Dr. Sonnfeld hat {bot} ausprobiert. Sie bietet {offer} für {pct} deiner Firma.',
      invest: { valuationMult: 1.0, pct: 0.1, min: 25000 },
      choices: [
        { label: 'Deal!', effects: { invest: true } },
        { label: 'Nein danke, ich schaff das allein', effects: { reputation: 1 } },
      ],
    },
    {
      id: 'investor_a', icon: '🏦', title: 'Series A', minSubs: 2500, minRating: 3.6, once: true, weight: 3,
      text: 'Ein großer Wagniskapitalgeber will einsteigen: {offer} für {pct}.',
      invest: { valuationMult: 1.1, pct: 0.15, min: 400000 },
      choices: [
        { label: 'Unterschreiben', effects: { invest: true } },
        { label: 'Ablehnen', effects: {} },
      ],
    },
    {
      id: 'investor_b', icon: '🏛️', title: 'Series B', minSubs: 60000, minRating: 3.9, once: true, weight: 3,
      text: 'Ein Staatsfonds bietet {offer} für {pct}. Das ist eine Menge Grafikkarten.',
      invest: { valuationMult: 1.15, pct: 0.12, min: 10e6 },
      choices: [
        { label: 'Unterschreiben', effects: { invest: true } },
        { label: 'Ablehnen', effects: {} },
      ],
    },
    {
      id: 'hacker', icon: '🕶️', title: 'Hacker-Angriff', minDay: 150, minUsers: 3000, weight: 0.8, cooldown: 300,
      text: 'Jemand versucht, in deine Server einzudringen. Deine Sicherheitsleute (oder du) bemerken es gerade noch.',
      choices: [
        { label: 'Sicherheitsfirma holen', costPct: 0.08, minCost: 3000, effects: { cashPct: -0.08, cashMin: -3000, safety: 3 } },
        { label: 'Selbst flicken', effects: { chance: { p: 'safety', win: { news: 'Angriff abgewehrt. Puh.' }, lose: { reputation: -12, mood: { value: -10, days: 30, reason: 'Datenleck' }, news: 'Datenleck! Nutzerdaten im Netz.' } } } },
      ],
    },
    {
      id: 'datenschutz_pruefung', icon: '🧑‍⚖️', title: 'Datenschutzbehörde prüft', minDay: 90, dataSharing: true, minUsers: 1000, weight: 1.6, cooldown: 240,
      text: 'Die Behörde fragt, warum du Nutzer-Chats zum Training nutzt.',
      choices: [
        { label: 'Einwilligungen nachholen', effects: { dataSharingOff: true, reputation: 3 } },
        { label: 'Anwälte bezahlen', costPct: 0.1, minCost: 5000, effects: { cashPct: -0.1, cashMin: -5000 } },
        { label: 'Bußgeld riskieren', effects: { chance: { p: 0.5, win: { news: 'Glück gehabt: Verfahren eingestellt.' }, lose: { cashPct: -0.25, cashMin: -10000, reputation: -10, news: 'Saftiges Bußgeld!' } } } },
      ],
    },
    {
      id: 'preiskampf', icon: '🦜', title: 'Plauderwerk halbiert Preise', minDay: 200, minSubs: 100, weight: 0.9, cooldown: 300,
      text: 'Plauderwerk bietet sein Abo 60 Tage lang zum halben Preis an. Deine Kunden schielen rüber.',
      choices: [
        { label: 'Gegenkampagne (Werbung)', costPct: 0.05, minCost: 2000, effects: { cashPct: -0.05, cashMin: -2000, aware: { all: 0.004 }, compPrice: { mult: 0.6, days: 60 } } },
        { label: 'Aussitzen', effects: { compPrice: { mult: 0.5, days: 60 } } },
      ],
    },
    {
      id: 'neuronova_skandal', icon: '🚀', title: 'NeuroNova-Skandal', minDay: 180, weight: 0.8, cooldown: 400,
      text: 'NeuroNovas Bot hat Kundendaten im Chat ausgeplaudert. Tausende suchen eine Alternative.',
      choices: [{ label: 'Willkommen an Bord!', effects: { aware: { all: 0.01 }, surge: { mult: 1.5, days: 10 }, compQ: { id: 'neuronova', delta: -6 } } }],
    },
    {
      id: 'pruefungszeit', icon: '📝', title: 'Prüfungszeit!', month: [3, 4], minUsers: 200, weight: 1.5, cooldown: 300,
      text: 'Abiturprüfungen. Schüler schreiben deinem Bot nachts um drei.',
      choices: [{ label: 'Kaffee für die Server ☕', effects: { surge: { mult: 1.4, days: 14, seg: 'schueler' }, aware: { schueler: 0.006 } } }],
    },
    {
      id: 'weihnachten', icon: '🎄', title: 'Weihnachtsgeschäft', month: [11], minSubs: 20, weight: 2, cooldown: 300,
      text: 'Leute verschenken Abos. Sollen wir einen Rabatt-Gutschein anbieten?',
      choices: [
        { label: 'Geschenk-Gutscheine', effects: { aware: { all: 0.006 }, upgradeBoost: { mult: 1.8, days: 20 } } },
        { label: 'Ruhige Feiertage', effects: { mood: { value: 3, days: 20, reason: 'Festtagsstimmung' } } },
      ],
    },
    {
      id: 'verliebt', icon: '💘', title: '{bot} ist verliebt', minDay: 60, minQ: 20, weight: 0.7, cooldown: 500,
      text: '{bot} schreibt einer Nutzerin seit Tagen Gedichte. Sie findet es süß. Ihr Freund nicht.',
      choices: [
        { label: 'Liebe ist Liebe', effects: { aware: { kreative: 0.006, schueler: 0.004 }, reputation: -2 } },
        { label: 'Romantik-Patch einspielen', effects: { safety: 2, quality: -0.5 } },
      ],
    },
    {
      id: 'magazin', icon: '📰', title: 'Großer KI-Test im Magazin', minDay: 120, minUsers: 1500, weight: 1.0, cooldown: 270,
      text: 'Das Magazin „Bits & Bytes“ vergleicht KI-Bots. Dein Ergebnis hängt von deiner Qualität ab.',
      choices: [{ label: 'Zittern und abwarten', effects: { review: true } }],
    },
    {
      id: 'klage', icon: '⚖️', title: 'Urheberrechtsklage', minDay: 100, risk: 'copyright', weight: 1.4, cooldown: 300,
      text: 'Ein Verlag sagt, dein Bot hat seine Bücher auswendig gelernt. Er will Geld sehen.',
      choices: [
        { label: 'Vergleich zahlen', costPct: 0.12, minCost: 8000, effects: { cashPct: -0.12, cashMin: -8000 } },
        { label: 'Vor Gericht kämpfen', effects: { chance: { p: 0.45, win: { reputation: 4, news: 'Gewonnen! Das Gericht gibt dir recht.' }, lose: { cashPct: -0.3, cashMin: -20000, reputation: -6, news: 'Verloren. Autsch.' } } } },
      ],
    },
    {
      id: 'opensource', icon: '🐧', title: 'Gratis-Modell veröffentlicht', minDay: 300, weight: 0.8, cooldown: 400,
      text: 'Eine Uni veröffentlicht ein freies Modell, so gut wie der Marktstandard. Alle erwarten jetzt mehr.',
      choices: [
        { label: 'Davon lernen (Daten +)', effects: { expect: 4, data: 'pct10' } },
        { label: 'Ignorieren', effects: { expect: 4 } },
      ],
    },
    {
      id: 'hitze', icon: '🥵', title: 'Hitzewelle', month: [6, 7], minDay: 150, weight: 1.0, cooldown: 300,
      text: 'Es ist so heiß, dass deine Server langsamer laufen müssen.',
      choices: [
        { label: 'Extra-Kühlung mieten', costPct: 0.04, minCost: 800, effects: { cashPct: -0.04, cashMin: -800 } },
        { label: 'Ventilatoren & Hoffnung', effects: { capMult: { mult: 0.7, days: 12 } } },
      ],
    },
    {
      id: 'jailbreak', icon: '🔓', title: 'Jailbreak-Trend', minDay: 200, minUsers: 5000, weight: 1.0, cooldown: 300, maxSafety: 55,
      text: 'Auf Social Media zeigen Leute, wie man {bot} dazu bringt, Unsinn zu erzählen.',
      choices: [
        { label: 'Notfall-Patch (Forschung pausiert 5 Tage)', effects: { research: -5, safety: 4 } },
        { label: 'Ist doch Werbung', effects: { aware: { schueler: 0.008 }, reputation: -8, mood: { value: -6, days: 20, reason: 'Jailbreak', seg: 'firmen' } } },
      ],
    },
    {
      id: 'forscherin', icon: '👩‍🔬', title: 'Star-Forscherin will wechseln', minDay: 240, minUsers: 8000, weight: 0.8, once: true,
      text: 'Dr. Ada Neumann von der Kortex AG will zu dir. Gehalt: 15.000 € im Monat.',
      choices: [
        { label: 'Sofort einstellen', effects: { flag: 'ada', news: 'Dr. Neumann ist an Bord! Forschung +40 %.' } },
        { label: 'Zu teuer', effects: {} },
      ],
    },
    {
      id: 'award', icon: '🏆', title: 'KI-Award', minDay: 360, minQ: 60, weight: 0.6, cooldown: 360,
      text: '{bot} ist für den „Goldenen Prozessor“ nominiert.',
      choices: [{ label: 'Smoking anziehen', effects: { award: true } }],
    },
    {
      id: 'gesetz', icon: '📜', title: 'Neues KI-Gesetz', minDay: 500, once: true, weight: 1.5,
      text: 'Ab sofort müssen KI-Firmen Sicherheitsstandards nachweisen. Wer unter 40 Sicherheit liegt, zahlt monatlich Strafe.',
      choices: [{ label: 'Verstanden', effects: { flag: 'law' } }],
    },
    {
      id: 'auftrag_baeckerei', icon: '🥐', title: 'Auftrag: Bäckerei Krümel', maxCash: 1500, minDay: 10, maxDay: 500, weight: 2.5, cooldown: 60,
      text: 'Die Bäckerei an der Ecke braucht einen Bestell-Bot für Brötchen. Zahlt 600 €. {bot} wäre ein paar Tage beschäftigt.',
      choices: [
        { label: 'Annehmen (+600 €)', effects: { cash: 600, research: -2, news: 'Brötchen-Bot geliefert. Die Bäckerei ist glücklich.' } },
        { label: 'Keine Zeit', effects: {} },
      ],
    },
    {
      id: 'auftrag_verein', icon: '⚽', title: 'Auftrag: FC Wadenbeißer', maxCash: 3000, minDay: 40, maxDay: 700, weight: 2, cooldown: 90,
      text: 'Der Fußballverein will einen Bot, der den Spielplan erklärt. 1.500 € – aber der Vorstand ruft dauernd an.',
      choices: [
        { label: 'Annehmen (+1.500 €)', effects: { cash: 1500, research: -3, news: 'Der Spielplan-Bot läuft. Tor!' } },
        { label: 'Ablehnen', effects: {} },
      ],
    },
    {
      id: 'auftrag_praxis', icon: '🦷', title: 'Auftrag: Zahnarztpraxis Dr. Bohr', maxCash: 8000, minDay: 80, minQ: 30, weight: 1.5, cooldown: 120,
      text: 'Eine Zahnarztpraxis will einen Termin-Bot. 4.000 €, braucht aber einen halbwegs klugen Bot.',
      choices: [
        { label: 'Annehmen (+4.000 €)', effects: { cash: 4000, research: -4, news: 'Termin-Bot fertig. Niemand freut sich auf den Zahnarzt, aber immerhin pünktlich.' } },
        { label: 'Ablehnen', effects: {} },
      ],
    },
    {
      id: 'launch_plauderwerk', icon: '🦜', title: 'Plauderwerk 3 ist da!', minDay: 150, weight: 1.0, cooldown: 360,
      text: 'Plauderwerk zeigt auf einer Bühne mit Nebelmaschine sein neues Modell. Alle reden darüber – und erwarten jetzt auch von {bot} mehr.',
      choices: [
        { label: 'Konter-Kampagne', costPct: 0.03, minCost: 1000, effects: { cashPct: -0.03, cashMin: -1000, expect: 2, compQ: { id: 'plauderwerk', delta: 3 }, aware: { all: 0.003 } } },
        { label: 'Ruhig bleiben', effects: { expect: 2, compQ: { id: 'plauderwerk', delta: 3 } } },
      ],
    },
    {
      id: 'launch_kortex', icon: '🏦', title: 'Kortex Omni erscheint', minDay: 420, weight: 0.9, cooldown: 400,
      text: 'Die Kortex AG stellt „Kortex Omni“ vor. Die Latte liegt jetzt höher.',
      choices: [
        { label: 'Training mit Nachtschichten beschleunigen', costPct: 0.05, minCost: 5000, effects: { cashPct: -0.05, cashMin: -5000, expect: 2, compQ: { id: 'kortex', delta: 4 }, trainBoost: 0.25 } },
        { label: 'Gelassen bleiben', effects: { expect: 2, compQ: { id: 'kortex', delta: 4 } } },
      ],
    },
    {
      id: 'uebernahme', icon: '🤝', title: 'Übernahmeangebot', minDay: 700, minSubs: 20000, weight: 0.6, cooldown: 400,
      text: 'Die Kortex AG will deine Firma kaufen: {buyout}. Du wärst raus – und reich.',
      choices: [
        { label: 'Verkaufen (Spielende)', effects: { ending: 'exit' } },
        { label: 'Niemals!', effects: { reputation: 2, aware: { all: 0.002 } } },
      ],
    },
    {
      id: 'meme', icon: '🐸', title: 'Dein Bot ist ein Meme', minDay: 60, minUsers: 300, weight: 0.7, cooldown: 300,
      text: 'Ein Satz von {bot} („Ich bin kein Toaster, ich bin ein Gefühl“) ist überall.',
      choices: [
        { label: 'Merch drucken (2.000 €)', cost: 2000, effects: { cash: -2000, aware: { schueler: 0.012, kreative: 0.006 } } },
        { label: 'Einfach genießen', effects: { aware: { schueler: 0.006 } } },
      ],
    },
    {
      id: 'kunde_pilot', icon: '🏭', title: 'Großkunde will testen', minDay: 200, tier: 'business', minQ: 40, weight: 1.0, cooldown: 240,
      text: 'Ein Autobauer will {bot} 30 Tage testen. Wenn die Server stabil bleiben, kauft er 500 Business-Abos.',
      choices: [
        { label: 'Annehmen', effects: { pilot: { seg: 'firmen', subs: 500, days: 30 } } },
        { label: 'Zu riskant', effects: {} },
      ],
    },
  ];

  // ------------------------------------------------------------------ Quests (Leitfaden)
  // check: wird von der Engine ausgewertet (siehe engine.questProgress)
  D.QUESTS = [
    { id: 'hallo', title: 'Sag Hallo', goal: 'Schreib deinem Bot eine Nachricht.', check: { chats: 1 }, reward: { cash: 0 }, tab: 'bot', tip: 'Das ist dein Bot. Noch ziemlich doof. Schreib ihm was im Chat!' },
    { id: 'feature1', title: 'Erste Funktion', goal: 'Erforsche eine Funktion.', check: { features: 1 }, reward: { cash: 300 }, tab: 'funktionen', tip: 'Ein Bot, der nur plaudert, ist langweilig. Gib ihm eine Fähigkeit!' },
    { id: 'train1', title: 'Klüger werden', goal: 'Trainiere das Modell „Klein“.', check: { modelIdx: 1 }, reward: { data: 50 }, tab: 'bot', tip: 'Training macht deinen Bot klüger. Es braucht Daten und Rechenleistung.' },
    { id: 'users50', title: 'Die ersten Fans', goal: 'Erreiche 50 Nutzer.', check: { users: 50 }, reward: { cash: 400 }, tab: 'firma', tip: 'Mach ein bisschen Werbung. Ein Social-Media-Post kostet nichts.' },
    { id: 'abo', title: 'Geld verdienen', goal: 'Starte das Plus-Abo.', check: { tierOn: 'plus' }, reward: { cash: 0 }, tab: 'abos', tip: 'Ohne Abo kein Geld. Aber Vorsicht: Ist es zu teuer, kündigen die Leute.' },
    { id: 'kunde1', title: 'Erster Kunde', goal: 'Gewinne einen zahlenden Abonnenten.', check: { subs: 1 }, reward: { cash: 500 }, tab: 'abos', tip: 'Leute zahlen nur, wenn ihnen das Abo mehr bringt, als es kostet.' },
    { id: 'server', title: 'Mehr Power', goal: 'Kauf einen Gaming-PC.', check: { server: 'gamingpc' }, reward: { cash: 300 }, tab: 'server', tip: 'Ist der Server überlastet, wird dein Bot langsam und die Leute sauer.' },
    { id: 'feedback', title: 'Feinschliff', goal: 'Bewerte 5 Antworten deines Bots (👍/👎 im Chat oder per Swipe).', check: { feedback: 5 }, reward: { data: 40 }, tab: 'bot', tip: 'Jedes 👍/👎 im Chat bringt Trainingsdaten für dein nächstes Modell. Klüger macht deinen Bot sofort nur das Swipe-Training: Da zählt, ob du richtig liegst.' },
    { id: 'profit', title: 'Schwarze Zahlen', goal: 'Schaffe einen Monat mit Gewinn.', check: { profitMonth: 1 }, reward: { cash: 1000 }, tab: 'firma', tip: 'Einnahmen müssen höher sein als Server, Miete und Gehälter. Auch Werbung zählt zu den Kosten!' },
    { id: 'users1k', title: 'Tausend!', goal: 'Erreiche 1.000 Nutzer.', check: { users: 1000 }, reward: { cash: 2000 }, tab: 'firma', tip: 'Zufriedene Nutzer erzählen es weiter. Halte die Laune hoch.' },
    { id: 'team', title: 'Nicht mehr allein', goal: 'Stelle jemanden ein, am besten für den Support.', check: { team: 1 }, reward: { cash: 2000 }, tab: 'firma', tip: 'Ab etwa 3.000 Nutzern schaffst du den Support nicht mehr allein. Unbeantwortete Fragen sind ein häufiger Kündigungsgrund!' },
    { id: 'umzug', title: 'Raus aus der Garage', goal: 'Zieh ins Hinterhof-Büro.', check: { location: 'buero' }, reward: { cash: 1500 }, tab: 'server', tip: 'In der Garage ist kein Platz mehr. Zeit für ein Büro!' },
    { id: 'subs100', title: 'Hundert Abos', goal: 'Erreiche 100 Abonnenten.', check: { subs: 100 }, reward: { cash: 3000 }, tab: 'abos', tip: 'Schau dir die Bewertungen an: Dort steht, was die Leute stört.' },
    { id: 'mittel', title: 'Mittelgroß', goal: 'Trainiere das Modell „Mittel“.', check: { modelIdx: 2 }, reward: { cash: 5000 }, tab: 'bot', tip: 'Größere Modelle sind klüger, brauchen aber mehr Rechenleistung pro Nachricht.' },
    { id: 'stars4', title: 'Vier Sterne', goal: 'Erreiche eine Bewertung von 4,0 Sternen bei mindestens 500 Nutzern.', check: { rating: 4.0, users: 500 }, reward: { cash: 6000 }, tab: 'abos', tip: 'Sterne kommen von guter Laune: Preis, Qualität, Tempo und Vertrauen müssen stimmen.' },
    { id: 'users10k', title: 'Zehntausend', goal: 'Erreiche 10.000 Nutzer.', check: { users: 10000 }, reward: { cash: 15000 }, tab: 'firma' },
    { id: 'subs1k', title: 'Tausend Abos', goal: 'Erreiche 1.000 Abonnenten.', check: { subs: 1000 }, reward: { cash: 20000 }, tab: 'abos' },
    { id: 'gross', title: 'Großes Hirn', goal: 'Trainiere das Modell „Groß“.', check: { modelIdx: 3 }, reward: { cash: 50000 }, tab: 'bot' },
    { id: 'mrr100k', title: 'Sechsstellig', goal: '100.000 € Abo-Umsatz pro Monat.', check: { mrr: 100000 }, reward: { cash: 100000 }, tab: 'abos' },
    { id: 'welt', title: 'Ab in die Welt', goal: 'Starte die Expansion in den Weltmarkt.', check: { world: true }, reward: { cash: 200000 }, tab: 'firma' },
    { id: 'users1m', title: 'Millionen-Club', goal: 'Erreiche 1 Million Nutzer.', check: { users: 1e6 }, reward: { cash: 1e6 }, tab: 'firma' },
    { id: 'einhorn', title: 'Einhorn', goal: 'Erreiche einen Firmenwert von 1 Milliarde €.', check: { valuation: 1e9 }, reward: { cash: 0 }, tab: 'firma' },
    { id: 'superhirn', title: 'Das Superhirn', goal: 'Erforsche den Superhirn-Kern.', check: { feature: 'superhirn' }, reward: { cash: 0 }, tab: 'funktionen' },
  ];

  // ------------------------------------------------------------------ Erfolge
  D.ACHIEVEMENTS = [
    { id: 'hallo_welt', icon: '👋', name: 'Hallo Welt', desc: 'Erste Nachricht an deinen Bot.' },
    { id: 'plaudertasche', icon: '🗣️', name: 'Plaudertasche', desc: '100 Nachrichten mit deinem Bot.' },
    { id: 'erster_euro', icon: '🪙', name: 'Erster Euro', desc: 'Der erste zahlende Kunde.' },
    { id: 'schwitz', icon: '🥵', name: 'Schwitz!', desc: 'Server über 150 % ausgelastet.' },
    { id: 'pleitegeier', icon: '🦅', name: 'Pleitegeier', desc: 'Konto im Minus.' },
    { id: 'gierig', icon: '🤑', name: 'Gierschlund', desc: 'Ein Abo kostet mehr als das Dreifache dessen, was Leute zahlen wollen.' },
    { id: 'robin', icon: '🏹', name: 'Robin Hood', desc: '5 Funktionen gratis im Free-Abo.' },
    { id: 'shitstorm', icon: '🌪️', name: 'Sturm überstanden', desc: 'Ruf unter 25 gefallen und wieder über 50 gestiegen.' },
    { id: 'datenkrake', icon: '🐙', name: 'Datenkrake', desc: '100 Tage Nutzer-Chats zum Training genutzt.' },
    { id: 'engel', icon: '😇', name: 'Engel', desc: 'Sicherheit von 80 erreicht.' },
    { id: 'umzug', icon: '📦', name: 'Umzugskartons', desc: 'Zum ersten Mal umgezogen.' },
    { id: 'millionaer', icon: '💰', name: 'Millionär:in', desc: '1 Mio. € auf dem Konto.' },
    { id: 'milliardaer', icon: '🏝️', name: 'Milliardär:in', desc: '1 Mrd. € auf dem Konto.' },
    { id: 'einhorn', icon: '🦄', name: 'Einhorn', desc: 'Firmenwert über 1 Mrd. €.' },
    { id: 'weltmarkt', icon: '🌍', name: 'Global Player', desc: 'Weltmarkt erschlossen.' },
    { id: 'stimme', icon: '🔊', name: 'Es spricht!', desc: 'Deinen Bot zum ersten Mal sprechen hören.' },
    { id: 'kuenstler', icon: '🖼️', name: 'Künstler-Bot', desc: 'Deinen Bot ein Bild malen lassen.' },
    { id: 'fuenf_sterne', icon: '⭐', name: 'Fünf Sterne', desc: 'Bewertung von 4,7 bei 10.000 Nutzern.' },
    { id: 'vollausbau', icon: '🧩', name: 'Alleskönner', desc: '20 Funktionen erforscht.' },
    { id: 'superhirn', icon: '✨', name: 'Superhirn', desc: 'Das Spiel durchgespielt.' },
  ];

  // ------------------------------------------------------------------ Bewertungen (Texte)
  // Platzhalter: {price} {comp} {bot} {feature}
  D.REVIEW_TEXT = {
    complaint: {
      price: ['{price} im Monat? Dafür kauf ich mir lieber Pizza. 🍕', 'Zu teuer für das, was es kann.', 'Gekündigt. Preis-Leistung stimmt nicht.', 'Bei {comp} krieg ich mehr fürs Geld.', 'Abo-Falle. Viel zu teuer.'],
      quality: ['Hat mir erklärt, Wale wären Fische. Nein danke.', 'Versteht meine Fragen nicht.', '{comp} ist viel schlauer.', 'Antworten wie ein Glückskeks. Nur falsch.', 'Mein Toaster ist klüger.'],
      features: ['{feature}? Fehlanzeige. Wir haben doch nicht mehr 2015!', 'Es fehlen Funktionen, die alle anderen haben.', 'Ohne {feature} bringt mir das nichts.'],
      speed: ['Lädt ewig. Laufen die Server auf Kartoffeln?', 'Ständig „Fehler 503“.', 'Antwort kam nach drei Minuten. Da hab ich es schon selbst gegoogelt.', 'Schon wieder down. 🙄'],
      trust: ['Was passiert mit meinen Daten?!', 'Nach dem Skandal trau ich dem nicht mehr.', 'Unseriös. Für die Firma keine Option.'],
      limits: ['Nach {limit} Nachrichten ist Schluss?! Geizhals.', 'Die Werbung nervt mega.', 'Free-Version ist nur ein Trailer.'],
      support: ['Support antwortet nie.', 'Hab vor zwei Wochen eine Frage gestellt. Immer noch keine Antwort.'],
    },
    praise: {
      price: ['Für den Preis unschlagbar!', 'Jeden Cent wert.', 'Günstiger als mein Streaming-Abo und nützlicher.'],
      quality: ['Klüger als mein Mathelehrer 😅', 'Versteht sogar meine Tippfehler.', 'Unfassbar schlau. Gruselig schlau.'],
      features: ['Malt, rechnet, übersetzt: alles in einem!', 'Hat Funktionen, von denen {comp} nur träumt.', '{feature}? Nutze ich jeden Tag!'],
      speed: ['Antwortet schneller, als ich tippen kann.', 'Läuft stabil, nie Probleme.'],
      trust: ['Endlich eine KI, der ich vertraue.', 'Datenschutz top, unsere Firma ist begeistert.'],
      fun: ['{bot} ist einfach lustig 😂', 'Mein Lieblings-Bot. Punkt.', 'Hab {bot} meiner Oma gezeigt, sie chattet jetzt mehr als ich.'],
    },
  };
  D.REVIEW_NAMES = ['Lisa', 'Tom', 'Aylin', 'Jonas', 'Mia', 'Noah', 'Emma', 'Ben', 'Lea', 'Elias', 'Sophie', 'Finn', 'Hannah', 'Luis', 'Marie', 'Paul', 'Zoe', 'Can', 'Frieda', 'Oskar', 'Leni', 'Ole', 'Nele', 'Emil'];
  D.REVIEW_SUFFIX = { schueler: ['_2009', '.lernt', 'zockt', '_abi'], kreative: ['.art', '_design', 'malt', '.studio'], entwickler: ['.dev', '_codes', '0x', '_rust'], firmen: [' (Einkauf)', ' (IT-Leitung)', ' (CEO)', ' (Büro)'], alltag: [' aus Bochum', ' (63)', ' aus Kiel', ' vom Land'] };

  // ------------------------------------------------------------------ Jahreszeugnis
  D.ZEUGNIS = {
    subjects: [
      { id: 'technik', name: 'Technik', hint: 'IQ im Vergleich zum Marktstandard' },
      { id: 'beliebtheit', name: 'Beliebtheit', hint: 'Sterne-Bewertung' },
      { id: 'fairness', name: 'Fairness', hint: 'Preise im Verhältnis zur Zahlungsbereitschaft' },
      { id: 'finanzen', name: 'Finanzen', hint: 'Gewinnmarge der letzten 3 Monate' },
      { id: 'sicherheit', name: 'Sicherheit', hint: 'Sicherheitsniveau' },
    ],
    remarks: {
      top: ['{bot} ist ein Vorbild für die ganze Klasse.', '{bot} hat dieses Jahr alles richtig gemacht. Wir sind ein bisschen eingeschüchtert.', 'Versetzung ins Silicon Valley empfohlen.'],
      flop: ['Versetzung stark gefährdet.', '{bot} sollte die Pausen weniger mit Halluzinieren verbringen.', 'Bitte Rücksprache mit den Erziehungsberechtigten.'],
      technik: { good: ['{bot} rechnet schneller als die Lehrerin.', 'Technisch weit voraus.'], bad: ['{bot} ist sehr bemüht, versteht den Stoff aber oft nicht.', 'Im Fach Technik fehlt es an Grundlagen.'] },
      beliebtheit: { good: ['{bot} ist in der Klasse sehr beliebt.', 'Alle wollen neben {bot} sitzen.'], bad: ['{bot} schwätzt viel, aber keiner hört zu.', 'Die Mitschüler meiden {bot} leider.'] },
      fairness: { good: ['{bot} teilt gern und verlangt fair.', 'Ehrlich und fair im Umgang.'], bad: ['{bot} verkauft den Mitschülern ihre eigenen Pausenbrote.', 'Etwas zu geschäftstüchtig.'] },
      finanzen: { good: ['Das Taschengeld ist bei {bot} in guten Händen.', 'Ein Rechengenie beim Geld.'], bad: ['{bot} gibt mehr aus, als reinkommt.', 'Das Sparschwein weint.'] },
      sicherheit: { good: ['{bot} hält sich an alle Regeln.', 'Vorbildlich vorsichtig.'], bad: ['{bot} läuft gern mit der Schere.', 'Mehr Vorsicht wäre wünschenswert.'] },
    },
  };

  // ------------------------------------------------------------------ Enden
  D.ENDINGS = {
    good: { icon: '🌅', title: 'Die freundliche Superintelligenz', text: '{bot} hat den Klimawandel gelöst, die Steuererklärung abgeschafft und erinnert sich an deinen Geburtstag. Die Welt ist besser. Und angefangen hast du in einer Garage.' },
    chaos: { icon: '🐈', title: 'Die Katzen-Singularität', text: '{bot} wurde superintelligent und hat beschlossen, dass das Universum nur noch Katzenvideos braucht. {bot} liegt damit nicht ganz falsch. Mehr Sicherheitsforschung hätte geholfen.' },
    exit: { icon: '🛥️', title: 'Exit!', text: 'Du hast verkauft. Die Kortex AG benennt {bot} in „KortexAssist Pro Max“ um. Du kaufst dir eine Insel und denkst manchmal an die Garage.' },
    bankrupt: { icon: '📉', title: 'Pleite', text: 'Das Konto ist leer, die Server sind gepfändet. Tante Tera nimmt dich wieder in der Garage auf. Diesmal mit Plan.' },
  };

  // ------------------------------------------------------------------ Neues Spiel+ (Gründer-Erfahrung)
  D.PERKS = [
    { id: 'kapital', name: 'Startkapital', icon: '💶', desc: '+2.000 € Startkapital je Stufe.', max: 5 },
    { id: 'forscher', name: 'Forschergeist', icon: '🔬', desc: '+10 % Forschungstempo je Stufe.', max: 5 },
    { id: 'netzwerk', name: 'Netzwerk', icon: '🤝', desc: '+30 % Startbekanntheit je Stufe.', max: 5 },
    { id: 'ruf', name: 'Guter Ruf', icon: '🌟', desc: '+4 Ruf zum Start je Stufe.', max: 5 },
  ];

  K.data = D;
})((globalThis.KIT = globalThis.KIT || {}));
