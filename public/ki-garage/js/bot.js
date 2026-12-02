/* KI-Garage · bot.js
   Das Gehirn deines Chatbots: regelbasiert, offline, deutsch, familienfreundlich.
   Die Antworten werden mit dem IQ (d.quality) und jeder erforschten Funktion sichtbar besser:
   Level 0 vertippt sich und sagt „Banane.“, Level 5 ist brillant und ein bisschen kosmisch.
   API (KIT.bot): level, levelName, reply, greeting, thought, makeCard, buildAiTurns.
   Alles hier ist rein: Der Spielstand wird nie verändert (nur Math.random für Abwechslung).
   Agenten-Aktionen werden nur vorgeschlagen – ausführen tut die UI nach Bestätigung. */
(function (K) {
  'use strict';
  const U = K.util;
  const D = K.data;
  const B = {};
  const FEAT = U.byId(D.FEATURES);
  const ENG = () => K.engine || null;

  // =================================================================== Kleine Helfer
  const rnd = () => Math.random();
  const chance = (p) => Math.random() < p;
  const pick = (arr) => (arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '');
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  };
  const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '');
  /** Satzende: Punkt nur anhängen, wenn der Text nicht schon mit . ! ? … endet ("1,2 Mio." bleibt "1,2 Mio."). */
  const dot = (s) => {
    s = String(s == null ? '' : s).replace(/\s+$/, '');
    return /[.!?…]$/.test(s) ? s : s + '.';
  };
  /** In deutsche Anführungszeichen setzen; Anführungszeichen im Inneren werden zu ‚…‘ (keine „„…““). */
  const quote = (s) => {
    let inside = false;
    const inner = String(s == null ? '' : s)
      .replace(/„/g, '‚')
      .replace(/[“”]/g, '‘')
      .replace(/"/g, () => ((inside = !inside) ? '‚' : '‘'));
    return '„' + inner + '“';
  };
  /** ['a', 'b', 'c'] → "a, b und c" (oder mit „oder“) */
  const joinList = (arr, last) => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' ' + (last || 'und') + ' ' + arr[arr.length - 1]);
  const L = (s) => s.split('|');
  const featName = (id) => (FEAT[id] ? FEAT[id].name : id);
  const featIcon = (id) => (FEAT[id] ? FEAT[id].icon : '✨');

  const LEVEL_NAMES = ['Kartoffel-Hirn', 'Grundschul-Bot', 'Schlaumeier', 'Profi', 'Genie', 'Superhirn'];
  /** IQ → Level 0–5 (0: <12 · 1: <25 · 2: <45 · 3: <70 · 4: <110 · 5: ab 110) */
  B.level = function (quality) {
    const q = U.safe(Number(quality), 0);
    return q < 12 ? 0 : q < 25 ? 1 : q < 45 ? 2 : q < 70 ? 3 : q < 110 ? 4 : 5;
  };
  B.levelName = (lvl) => LEVEL_NAMES[U.clamp(Math.floor(U.safe(Number(lvl), 0)), 0, 5)];

  let EMOJI_RE;
  try {
    EMOJI_RE = new RegExp('\\p{Extended_Pictographic}', 'u');
  } catch (e) {
    EMOJI_RE = /[☀-➿]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/;
  }
  const hasEmoji = (s) => EMOJI_RE.test(s) || /\uD83C[\uDDE6-\uDDFF]/.test(s); // inkl. Flaggen

  // Wörter, die der Bot nie nachplappert (Namen, Themen, Übersetzungen). '^' = nur am Wortanfang.
  const BLOCK = L('^arsch|scheis|kacke|fick|^hure|hurens|wichs|fotze|bastard|missgeburt|spast|behindert|nazi|hitler|nutte|porno|^sex|nackt|titte|pimmel|penis|vagina|^drogen|koks|kiffen|saufen|umbring|^toete|^mord|^waffen|bombe|terror|schlampe|idiot|depp|trottel|dumm|doof|bloed|verpiss|fresse|^opfer|neger|kanake|penner|vollpfosten|kotz|^pisse');
  function isBad(s) {
    const words = U.norm(s).split(/[^a-z0-9]+/);
    return words.some((w) => w && BLOCK.some((b) => (b[0] === '^' ? w.indexOf(b.slice(1)) === 0 : w.indexOf(b) >= 0)));
  }
  /** Sicheres Echo von Nutzertext (kurz, ohne Schimpfwörter) – sonst ''. */
  function echo(s, max) {
    s = String(s || '')
      .replace(/[<>{}[\]\\|`"„“”]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[,.;:!?\- ]+|[,.;:!?\- ]+$/g, '');
    if (!s || isBad(s)) return '';
    return s.length > (max || 30) ? s.slice(0, max || 30).trim() + '…' : s;
  }
  // Ernste Themen: immer klar, freundlich und ohne Blödsinn antworten.
  const SERIOUS = L('selbstmord|suizid|mich umbringen|umbringen will|will nicht mehr leben|will sterben|ritze mich|ritzen|mich verletzen|werde gemobbt|gemobbt|mobben mich|mobbing|schlaegt mich|schlagen mich|missbrauch|misshandelt|angst nach hause');

  // Tippfehler für dumme Bots: Buchstaben tauschen, weglassen oder verdoppeln.
  function typo(s, rate) {
    if (!rate) return s;
    return s.replace(/[A-Za-zÄÖÜäöüß]{3,}/g, (w) => {
      if (!chance(rate)) return w;
      const i = 1 + Math.floor(rnd() * (w.length - 2));
      const r = rnd();
      if (r < 0.4) return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
      if (r < 0.7) return w.slice(0, i) + w.slice(i + 1);
      return w.slice(0, i + 1) + w.slice(i);
    });
  }
  /** Letzte Schutzschicht: nie "undefined", "NaN" oder "[object …]" ausgeben. */
  const san = (s) =>
    String(s == null ? '' : s)
      .replace(/undefined/g, '…')
      .replace(/NaN/g, '?')
      .replace(/\[object [A-Za-z]+\]/g, '…');
  /** Letzte Politur für Fließtext: kein „1,2 Mio..“ und kein „….“ am Satzende. */
  const tidy = (s) => san(s).replace(/(Tsd|Mio|Mrd|Bio)\.\.(?!\.)/g, '$1.').replace(/…\.(?!\.)/g, '…');

  // =================================================================== Kontext
  function mk(ctx) {
    ctx = ctx && typeof ctx === 'object' ? ctx : {};
    const st = ctx.st && typeof ctx.st === 'object' ? ctx.st : null;
    let d = ctx.d && typeof ctx.d === 'object' ? ctx.d : null;
    if (!d && st && ENG()) {
      try {
        d = ENG().derive(st);
      } catch (e) {
        d = null;
      }
    }
    d = d || {};
    const model = (st && st.model) || { idx: 0, quality: 5, tune: 0, gen: 1 };
    const q = U.safe(d.quality, U.safe(model.quality, 5) + U.safe(model.tune, 0));
    const feat = (st && st.feat) || { smalltalk: true };
    const chat = (st && st.chat) || {};
    const mem = chat.memory || {};
    const C = {
      st,
      d,
      q,
      lvl: B.level(q),
      pers: (st && st.bot && st.bot.personality) || 'freundlich',
      bot: (st && st.bot && st.bot.name) || 'Bitty',
      hue: st && st.bot && typeof st.bot.hue === 'number' ? st.bot.hue : 212,
      feat,
      has: (id) => !!feat[id],
      mem: {
        name: typeof mem.name === 'string' && mem.name ? mem.name : null,
        likes: Array.isArray(mem.likes) ? mem.likes.filter((x) => typeof x === 'string' && x).map(nounCase) : [], // alte Spielstände: „pferde“ → „Pferde“
        facts: mem.facts && typeof mem.facts === 'object' ? mem.facts : {},
      },
      log: Array.isArray(chat.log) ? chat.log : [],
      modelIdx: U.clamp(Math.floor(U.safe(model.idx, 0)), 0, D.MODELS.length - 1),
      gen: U.safe(model.gen, 1),
      ctx,
    };
    C.userName = C.has('gedaechtnis') && C.mem.name ? C.mem.name : null;
    return C;
  }

  const hueSquare = (h) => (h < 20 || h >= 345 ? '🟥' : h < 50 ? '🟧' : h < 75 ? '🟨' : h < 170 ? '🟩' : h < 250 ? '🟦' : '🟪');
  const hueWord = (h) => (h < 20 || h >= 345 ? 'Rot' : h < 50 ? 'Orange' : h < 75 ? 'Gelb' : h < 170 ? 'Grün' : h < 250 ? 'Blau' : 'Lila');

  /** Platzhalter füllen: {bot} {nm} {name} {iq} {users} {cash} … – Unbekanntes wird leer.
   *  Endet ein Wert schon mit einem Punkt ("6,6 Mio.") und folgt im Text ein Punkt, bleibt es bei einem. */
  function fill(s, C, x) {
    return String(s).replace(/\{(\w+)\}(\.?)/g, (m, k, after) => {
      let v = x && x[k] !== undefined && x[k] !== null ? x[k] : V(C, k);
      if (v === undefined || v === null || (typeof v === 'number' && !isFinite(v))) v = '';
      v = String(v);
      return after && /[.…]$/.test(v) ? v : v + after;
    });
  }
  const VARS = {
    bot: (C) => C.bot,
    nm: (C) => (C.userName && C.lvl >= 2 ? ', ' + C.userName : ''),
    name: (C) => C.userName || 'Boss',
    iq: (C) => U.fmtDec(C.q, 0),
    expect: (C, d) => U.fmtDec(U.safe(d.expect, 6), 0),
    users: (C, d) => U.fmtNum(U.safe(d.users, 0)),
    subs: (C, d) => U.fmtNum(U.safe(d.subs, 0)),
    cash: (C, d, st) => U.fmtMoney(U.safe(st.cash, 0)),
    mrr: (C, d) => U.fmtMoney(U.safe(d.mrr, 0)),
    sat: (C, d) => U.fmtDec(U.safe(d.sat, 60), 0) + ' %',
    rating: (C, d) => U.fmtDec(U.safe(d.rating, 3.4), 1),
    util: (C, d) => U.fmtPct(U.safe(d.util, 0)),
    lat: (C, d) => U.fmtDec(U.safe(d.latency, 0.6), 1),
    day: (C, d, st) => U.safe(st.day, 0) + 1,
    date: (C, d, st) => U.fmtDate(U.safe(st.day, 0)),
    model: (C) => (D.MODELS[C.modelIdx] || D.MODELS[0]).name,
    params: (C) => (D.MODELS[C.modelIdx] || D.MODELS[0]).params,
    gen: (C) => C.gen,
    comp: () => pick(D.COMPETITORS).name,
    tera: () => D.MENTOR.name,
    nfeat: (C) => Object.keys(C.feat).length,
    data: (C, d, st) => U.fmtNum(U.safe(st.data, 0)),
    chats: (C, d, st) => U.fmtNum(st.totals ? U.safe(st.totals.chats, 0) : 0),
    msgs: (C, d) => U.fmtNum(U.safe(d.msgsPerDay, 0)),
    like: (C) => (C.mem.likes.length ? pick(C.mem.likes) : 'Kekse'),
    color: (C) => hueWord(C.hue),
    loc: (C, d, st) => (D.LOCATIONS.find((x) => x.id === st.location) || D.LOCATIONS[0]).name,
  };
  const V = (C, k) => (VARS[k] ? VARS[k](C, C.d, C.st || {}) : '');

  // =================================================================== Inhalte: Witze (sauber, viele über KI & Schule)
  // [Thema, Frage, Pointe] · Themen: k = KI/Computer, s = Schule, a = allgemein
  const JOKES = [
    ['k', 'Warum war der Computer so müde?', 'Er hatte zu viele Tabs offen.'],
    ['k', 'Was essen Computer am liebsten?', 'Chips. Am liebsten Mikrochips.'],
    ['k', 'Warum sitzen Programmierer gern im Dunkeln?', 'Weil Licht Bugs anzieht.'],
    ['k', 'Wo machen Computer am liebsten Urlaub?', 'Auf der Datenbank.'],
    ['k', 'Warum hatte der Computer Schluckauf?', 'Er hat zu viele Cookies gegessen.'],
    ['k', 'Was macht ein Computer, wenn er Hunger hat?', 'Er knabbert ein paar Bytes.'],
    ['k', 'Was sagt ein Roboter zu seinem Lieblingsmenschen?', '„Du bist mein Ein und Null.“'],
    ['k', 'Woran erkennt man einen verliebten Roboter?', 'Er hat Schmetterlinge im Prozessor.'],
    ['k', 'Warum ging die KI zum Arzt?', 'Sie hatte einen Virus. Zum Glück nur einen kleinen.'],
    ['k', 'Warum hat die KI ihre Hausaufgaben nicht dabei?', 'Der Hund hat ihre Festplatte gefressen.'],
    ['k', 'Was ist das Lieblingstier von Programmierern?', 'Die Python. Gleich nach der Maus.'],
    ['k', 'Welche Musik hören Roboter am liebsten?', 'Heavy Metal.'],
    ['k', 'Was sagt eine KI, wenn sie müde ist?', '„Ich geh mal kurz offline.“'],
    ['k', 'Ich wollte dir einen Witz über Server erzählen …', '… aber der war gerade überlastet.'],
    ['k', 'Es gibt 10 Arten von Menschen:', 'die, die Binärzahlen verstehen, und die anderen.'],
    ['k', 'Wie viele Programmierer braucht man, um eine Glühbirne zu wechseln?', 'Keinen. Das ist ein Hardware-Problem.'],
    ['k', 'Was macht ein Pirat am Computer?', 'Er drückt die Enter-Taste.'],
    ['k', 'Warum hat der Roboter nie Angst?', 'Er hat Nerven aus Stahl.'],
    ['k', 'Was sagt das WLAN zur dicken Wand?', '„Du hältst mich echt auf.“'],
    ['k', 'Was ist ein Roboter ohne Akku?', 'Eine Statue mit Kabel.'],
    ['s', 'Lehrerin: „Nenne mir fünf Tiere aus Afrika!“', 'Schüler: „Vier Elefanten und ein Löwe!“'],
    ['s', 'Lehrer: „Ich habe sechs Äpfel, du nimmst mir drei weg. Was hast du dann?“', '„Ärger!“'],
    ['s', 'Warum hat das Mathebuch so schlechte Laune?', 'Es hat einfach zu viele Probleme.'],
    ['s', 'Warum können Bienen so gut rechnen?', 'Weil sie den ganzen Tag mit Summen zu tun haben.'],
    ['s', 'Sagt die Null zur Acht:', '„Schicker Gürtel!“'],
    ['s', 'Was ist ein Cowboy ohne Pferd?', 'Ein Sitzenbleiber.'],
    ['s', 'Was sagt der große Stift zum kleinen Stift?', '„Wachs, mal Stift!“'],
    ['s', 'Warum nimmt die Schülerin eine Leiter mit in die Schule?', 'Sie will auf eine höhere Schule.'],
    ['a', 'Was ist orange und läuft durch den Wald?', 'Eine Wanderine.'],
    ['a', 'Was liegt am Strand und spricht undeutlich?', 'Eine Nuschel.'],
    ['a', 'Was ist braun, klebrig und läuft durch die Wüste?', 'Ein Karamel.'],
    ['a', 'Was ist gelb und kann nicht schwimmen?', 'Ein Bagger. Warum? Er hat nur einen Arm.'],
    ['a', 'Wie nennt man einen Keks unter einem Baum?', 'Ein schattiges Plätzchen.'],
    ['a', 'Warum ging der Keks zum Arzt?', 'Er fühlte sich krümelig.'],
    ['a', 'Was ist grün und klopft an die Tür?', 'Ein Klopfsalat.'],
    ['a', 'Was ist rot und schlecht für die Zähne?', 'Ein Ziegelstein.'],
    ['a', 'Treffen sich zwei Magnete. Sagt der eine:', '„Was soll ich heute bloß anziehen?“'],
    ['a', 'Treffen sich zwei Kerzen. Fragt die eine: „Ist Wasser gefährlich?“', '„Davon kannst du ausgehen.“'],
    ['a', 'Was macht ein Clown im Büro?', 'Faxen.'],
    ['a', 'Was macht eine Wolke, wenn es sie juckt?', 'Sie fliegt zum Wolkenkratzer.'],
    ['a', 'Wie nennt man einen Bumerang, der nicht zurückkommt?', 'Stock.'],
    ['a', 'Was ist klein, grün und dreieckig?', 'Ein kleines grünes Dreieck.'],
    ['a', 'Wie nennt man ein Kaninchen im Fitnessstudio?', 'Pumpernickel.'],
    ['a', 'Warum können Geister so schlecht lügen?', 'Weil man durch sie hindurchsieht.'],
    ['a', 'Was ist weiß und stört beim Essen?', 'Eine Lawine.'],
  ];

  // =================================================================== Inhalte: Wissen & Quiz
  // [Stichwörter (Gruppen mit |, Wörter einer Gruppe müssen alle vorkommen), Frage, Antworten (erste = Anzeige),
  //  Satz ({a} = Antwort), falsche Antworten (erste plausibel; '=' davor = ganzer Satz)]
  const FACTS = [
    ['hauptstadt frankreich', 'Was ist die Hauptstadt von Frankreich?', 'Paris', 'Die Hauptstadt von Frankreich ist {a}.', 'Marseille|Baguettebrück|Croissantien'],
    ['hauptstadt italien', 'Was ist die Hauptstadt von Italien?', 'Rom', 'Die Hauptstadt von Italien ist {a}.', 'Mailand|Pizzahausen|Spaghettino'],
    ['hauptstadt spanien', 'Was ist die Hauptstadt von Spanien?', 'Madrid', 'Die Hauptstadt von Spanien ist {a}.', 'Barcelona|Paella-Dorf|Olé-City'],
    ['hauptstadt deutschland', 'Was ist die Hauptstadt von Deutschland?', 'Berlin', 'Die Hauptstadt von Deutschland ist {a}.', 'Bonn|Wursthausen|Brezelburg'],
    ['hauptstadt oesterreich', 'Was ist die Hauptstadt von Österreich?', 'Wien', 'Die Hauptstadt von Österreich ist {a}.', 'Salzburg|Schnitzelstadt|Mozartkugelheim'],
    ['hauptstadt schweiz', 'Was ist die Hauptstadt der Schweiz?', 'Bern', 'Die Hauptstadt der Schweiz ist {a}.', 'Zürich|Käsehausen|Schokoladingen'],
    ['hauptstadt england|hauptstadt grossbritannien', 'Was ist die Hauptstadt von Großbritannien?', 'London', 'Die Hauptstadt von Großbritannien ist {a}.', 'Manchester|Teetassen-Town|Big Ben'],
    ['hauptstadt japan', 'Was ist die Hauptstadt von Japan?', 'Tokio|tokyo', 'Die Hauptstadt von Japan ist {a}.', 'Osaka|Sushi-Stadt|Kyoto, ganz sicher'],
    ['hauptstadt usa|hauptstadt amerika|hauptstadt vereinigte', 'Was ist die Hauptstadt der USA?', 'Washington|washington d.c.', 'Die Hauptstadt der USA ist {a}.', 'New York|Hollywood|Burgerburg'],
    ['hauptstadt polen', 'Was ist die Hauptstadt von Polen?', 'Warschau', 'Die Hauptstadt von Polen ist {a}.', 'Krakau|Pierogi-Platz|Danzig'],
    ['hauptstadt tuerkei', 'Was ist die Hauptstadt der Türkei?', 'Ankara', 'Die Hauptstadt der Türkei ist {a}.', 'Istanbul|Antalya|Baklava-Burg'],
    ['hauptstadt griechenland', 'Was ist die Hauptstadt von Griechenland?', 'Athen', 'Die Hauptstadt von Griechenland ist {a}.', 'Sparta|Olympia|Gyros-Stadt'],
    ['hauptstadt niederlande|hauptstadt holland', 'Was ist die Hauptstadt der Niederlande?', 'Amsterdam', 'Die Hauptstadt der Niederlande ist {a}.', 'Rotterdam|Tulpenhausen|Goudahausen'],
    ['hauptstadt kanada', 'Was ist die Hauptstadt von Kanada?', 'Ottawa', 'Die Hauptstadt von Kanada ist {a}.', 'Toronto|Ahornsirup-City|Vancouver'],
    ['hauptstadt australien', 'Was ist die Hauptstadt von Australien?', 'Canberra', 'Die Hauptstadt von Australien ist {a}.', 'Sydney|Känguru-Hausen|Melbourne'],
    ['hauptstadt aegypten', 'Was ist die Hauptstadt von Ägypten?', 'Kairo', 'Die Hauptstadt von Ägypten ist {a}.', 'Alexandria|Pyramidia|Luxor'],
    ['hauptstadt china', 'Was ist die Hauptstadt von China?', 'Peking|beijing', 'Die Hauptstadt von China ist {a}.', 'Shanghai|Nudelhausen|Hongkong'],
    ['hauptstadt portugal', 'Was ist die Hauptstadt von Portugal?', 'Lissabon', 'Die Hauptstadt von Portugal ist {a}.', 'Porto|Sardinenstadt|Faro'],
    ['wie viele planeten|anzahl planeten|planeten hat', 'Wie viele Planeten hat unser Sonnensystem?', '8|acht', 'Unser Sonnensystem hat {a} Planeten.', '9|12|ungefähr 3.000'],
    ['groesste planet|groesster planet', 'Welcher ist der größte Planet?', 'Jupiter', 'Der größte Planet ist {a}.', 'Saturn|der Mond|Pluto'],
    ['planet sonne naechsten|planet naechste sonne|sonne am naechsten', 'Welcher Planet ist der Sonne am nächsten?', 'Merkur', 'Der Sonne am nächsten ist {a}.', 'Venus|der Toaster|Neptun'],
    ['rote planet|roter planet|roten planet', 'Welcher Planet heißt „Roter Planet“?', 'der Mars|mars', 'Der Rote Planet ist {a}.', 'der Jupiter|der Erdbeerplanet|die Venus'],
    ['planet ringe|ringe planet', 'Welcher Planet hat die berühmtesten Ringe?', 'der Saturn|saturn', 'Die berühmtesten Ringe hat {a}.', 'der Uranus|der Juwelier-Planet|der Merkur'],
    ['heisseste planet|heissester planet', 'Welcher Planet ist am heißesten?', 'Venus', 'Der heißeste Planet ist {a}.', 'Merkur|die Sonne|Mars'],
    ['was ist die sonne|sonne ein stern|sonne stern', 'Was ist die Sonne?', 'ein Stern|stern', 'Die Sonne ist {a}.', 'ein Planet|eine riesige Lampe|Tante Teras Schreibtischlampe'],
    ['weit mond|mond entfernt|entfernung mond', 'Wie weit ist der Mond von der Erde entfernt?', 'etwa 384.000 km|384|384000', 'Der Mond ist {a} von der Erde entfernt.', 'etwa 3 Millionen km|ungefähr 12 km|einen Spaziergang'],
    ['mensch mond|mondlandung|mond betreten', 'Wer war der erste Mensch auf dem Mond?', 'Neil Armstrong|armstrong', 'Der erste Mensch auf dem Mond war {a} (1969).', 'Juri Gagarin|ein Hamster|Tante Tera'],
    ['ist pluto|pluto planet|zwergplanet', 'Was ist Pluto?', 'ein Zwergplanet|zwergplanet', 'Pluto ist {a}.', 'der größte Planet|ein Stern|=Pluto ist ein Hund. Ein Planetenhund.'],
    ['monde erde|mond hat die erde|wie viele monde', 'Wie viele Monde hat die Erde?', 'einen Mond|einen|1|eins|ein', 'Die Erde hat genau {a}.', 'zwei Monde|sieben Monde|=Die Erde hat keinen Mond. Das da oben ist eine Lampe.'],
    ['beine spinne', 'Wie viele Beine hat eine Spinne?', '8|acht', 'Eine Spinne hat {a} Beine.', '6|100|12'],
    ['beine insekt|beine kaefer|beine ameise', 'Wie viele Beine hat ein Insekt?', '6|sechs', 'Insekten haben {a} Beine.', '8|4|ganz viele'],
    ['wal fisch|ist ein wal|sind wale', 'Ist ein Wal ein Fisch?', 'ein Säugetier|saeugetier|nein', 'Ein Wal ist {a}, kein Fisch.', '=Ja, ein Wal ist ein Fisch. Ein sehr großer.|=Ein Wal ist ein U-Boot mit Gefühlen.'],
    ['schnellste landtier|schnellstes landtier|schnellste tier|schnellstes tier', 'Welches Landtier ist am schnellsten?', 'der Gepard|gepard', 'Das schnellste Landtier ist {a} – über 100 km/h!', 'der Löwe|die Schnecke|das Nilpferd'],
    ['groesste tier|groesstes tier', 'Welches Tier ist das größte der Welt?', 'der Blauwal|blauwal', 'Das größte Tier der Welt ist {a}.', 'der Elefant|die Giraffe|ein sehr großer Hamster'],
    ['herzen oktopus|herzen krake|oktopus herz', 'Wie viele Herzen hat ein Oktopus?', '3|drei', 'Ein Oktopus hat {a} Herzen.', '=Ein Oktopus hat ein Herz, wie fast alle Tiere.|8|=Ein Oktopus hat kein Herz, nur Gefühle.'],
    ['pinguin fliegen|pinguine fliegen', 'Können Pinguine fliegen?', 'nein|nicht', 'Nein, Pinguine können nicht fliegen – aber super schwimmen.', '=Klar können Pinguine fliegen! Nachts. Heimlich.|=Ja, aber nur in der ersten Klasse.'],
    ['fledermaus vogel|fledermaeuse voegel', 'Ist eine Fledermaus ein Vogel?', 'nein|saeugetier', 'Nein, Fledermäuse sind Säugetiere.', '=Ja, ein Vogel mit Umhang.|=Ja, eine Maus mit Flugschein.'],
    ['halswirbel giraffe|giraffe halswirbel', 'Wie viele Halswirbel hat eine Giraffe?', '7|sieben', 'Eine Giraffe hat {a} Halswirbel – genau wie du.', '70|700|=Eine Giraffe hat einen einzigen, sehr langen Halswirbel.'],
    ['elefant springen|elefanten springen', 'Können Elefanten springen?', 'nein|nicht', 'Nein, Elefanten können nicht springen.', '=Ja! Elefanten sind Weltmeister im Trampolinspringen.|=Ja, aber nur über sehr kleine Mäuse.'],
    ['delfin schlafen|delfine schlafen|delphin schlafen', 'Wie schlafen Delfine?', 'mit halbem Gehirn|halb|haelfte', 'Delfine schlafen {a} – die andere Hälfte passt auf.', '=Delfine schlafen nie. Sie trinken Kaffee.|=Delfine schlafen im Stehen.'],
    ['schnecke zaehne', 'Wie viele Zähne hat eine Schnecke?', 'Tausende|tausend|viele', 'Eine Schnecke hat {a} winziger Zähne!', '=Schnecken haben gar keine Zähne. Sie lutschen.|=Genau zwei. Vorne.'],
    ['honig macht|macht honig|wer macht honig', 'Wer macht Honig?', 'Bienen|biene', 'Honig machen {a} aus Blütennektar.', 'Hummeln|Bären|Honigmelonen'],
    ['leben katze|katze leben|katzen leben', 'Wie viele Leben hat eine Katze?', 'eins|1|eines|ein', 'Eine Katze hat ein Leben – die „neun Leben“ sind nur ein Sprichwort.', '=Neun. Steht so im Katzen-Handbuch.|=Drei – plus Bonusleben im Karton.'],
    ['wasser kocht|siedet wasser|siedepunkt|kocht wasser', 'Bei wie viel Grad kocht Wasser?', '100 °C|100|hundert', 'Wasser kocht bei {a} (auf Meereshöhe).', '80 °C|37 °C|1.000 °C'],
    ['wasser gefriert|gefrierpunkt|gefriert wasser', 'Bei wie viel Grad gefriert Wasser?', '0 °C|0|null', 'Wasser gefriert bei {a}.', '−10 °C|50 °C|−200 °C'],
    ['lichtgeschwindigkeit|schnell ist licht|licht schnell', 'Wie schnell ist Licht?', 'etwa 300.000 km pro Sekunde|300000|300.000', 'Licht schafft {a}.', 'etwa 300 km pro Stunde|=Licht ist so schnell wie Tante Teras Fahrrad. Also eher gemütlich.|etwa 50 km/h'],
    ['knochen mensch|knochen hat|wie viele knochen', 'Wie viele Knochen hat ein erwachsener Mensch?', '206', 'Ein erwachsener Mensch hat {a} Knochen.', '106|1.000|ungefähr drei'],
    ['formel wasser|wasser formel|h2o', 'Wie lautet die chemische Formel von Wasser?', 'H2O|h2o', 'Die Formel von Wasser ist {a}.', 'CO2|H2Oh-oh|NaCl'],
    ['alt ist die erde|alter der erde|erde alt', 'Wie alt ist die Erde?', 'etwa 4,6 Milliarden Jahre|milliarden|4,6', 'Die Erde ist {a} alt.', 'etwa 6.000 Jahre|etwa 2.026 Jahre|ein paar Wochen'],
    ['hoechste berg|hoechster berg|mount everest', 'Wie heißt der höchste Berg der Welt?', 'der Mount Everest|mount everest|everest', 'Der höchste Berg der Welt ist {a} (8.849 m).', 'der Kilimandscharo|der Brocken|ein Maulwurfshügel'],
    ['laengste fluss|laengster fluss', 'Wie heißt der längste Fluss der Welt?', 'der Nil|nil|amazonas', 'Der längste Fluss ist {a} – dicht gefolgt vom Amazonas.', 'der Rhein|die Donau|ein Gartenschlauch'],
    ['groesste ozean|groesster ozean|groesste meer', 'Welcher Ozean ist der größte?', 'der Pazifik|pazifik|pazifischer', 'Der größte Ozean ist {a}.', 'der Atlantik|der Badesee|ein Ententeich'],
    ['wie viele kontinente|kontinente gibt|erdteile', 'Wie viele Kontinente gibt es?', '7|sieben', 'Es gibt {a} Kontinente.', '5|3|42'],
    ['tage hat ein jahr|tage im jahr|jahr tage', 'Wie viele Tage hat ein Jahr?', '365|366', 'Ein Jahr hat {a} Tage (im Schaltjahr 366).', '=Ein Jahr hat 360 Tage. Zumindest in diesem Spiel.|100|1.000'],
    ['minuten tag|minuten hat ein tag', 'Wie viele Minuten hat ein Tag?', '1.440|1440', 'Ein Tag hat {a} Minuten.', '1.000|60|24'],
    ['pflanzen brauchen|brauchen pflanzen', 'Was brauchen Pflanzen zum Wachsen?', 'Licht, Wasser und CO₂|licht|wasser|sonne', 'Pflanzen brauchen {a}.', 'Pommes|WLAN|laute Musik'],
    ['newton apfel|schwerkraft entdeckt|gravitation entdeckt', 'Wer erklärte die Schwerkraft – angeblich wegen eines Apfels?', 'Isaac Newton|newton', 'Das war {a}.', 'Albert Einstein|Schneewittchen|ein Apfelbauer'],
    ['zum atmen|atmen wir|gas atmen', 'Welches Gas brauchen wir zum Atmen?', 'Sauerstoff|o2', 'Wir brauchen {a} zum Atmen.', 'Stickstoff|=Helium. Deshalb die Quietschstimme.|Glitzer'],
    ['buchdruck|gutenberg', 'Wer erfand den Buchdruck mit beweglichen Lettern?', 'Johannes Gutenberg|gutenberg', 'Das war {a}, um 1450.', 'Leonardo da Vinci|Tante Tera|ein fleißiger Drucker namens Bernd'],
    ['gluehbirne', 'Wer hat die Glühbirne berühmt gemacht?', 'Thomas Edison|edison', 'Berühmt gemacht hat sie {a}.', 'Albert Einstein|ein Glühwürmchen|Tante Teras Opa'],
    ['telefon erfunden|erfinder telefon|erfand das telefon', 'Wer gilt als Erfinder des Telefons?', 'Alexander Graham Bell|bell', 'Als Erfinder des Telefons gilt {a}.', 'Thomas Edison|Gutenberg|ein Handy aus der Zukunft'],
    ['erster computer|ersten computer|zuse', 'Wer baute 1941 den ersten funktionierenden Computer?', 'Konrad Zuse|zuse', 'Den Z3 baute {a} 1941 in Berlin.', 'Bill Gates|Tante Tera|ein Taschenrechner mit großen Träumen'],
    ['kolumbus|amerika entdeckt', 'In welchem Jahr kam Kolumbus in Amerika an?', '1492', 'Kolumbus kam {a} in Amerika an.', '1066|1789|vorgestern'],
    ['mauerfall|berliner mauer|mauer gefallen', 'Wann fiel die Berliner Mauer?', '1989', 'Die Berliner Mauer fiel {a}.', '1990|1066|letzten Dienstag'],
    ['relativitaetstheorie|einstein', 'Wer entwickelte die Relativitätstheorie?', 'Albert Einstein|einstein', 'Die Relativitätstheorie stammt von {a}.', 'Isaac Newton|Pythagoras|=Die hat ein Relativ-Bot erfunden. Relativ sicher.'],
    ['world wide web|www erfunden|internet erfunden|erfand das internet', 'Wer erfand das World Wide Web?', 'Tim Berners-Lee|berners', 'Das Web erfand {a} im Jahr 1989.', 'Bill Gates|eine Spinne|Tante Tera'],
    ['erste programmiererin|ada lovelace|erstes programm', 'Wer gilt als erste Programmiererin der Welt?', 'Ada Lovelace|lovelace|ada', 'Das war {a} – schon im 19. Jahrhundert.', 'Marie Curie|eine sehr kluge Katze|ein Rechenschieber namens Rudi'],
    ['turing', 'Wer erfand den Turing-Test?', 'Alan Turing|turing', 'Den Test erfand {a} im Jahr 1950.', 'Konrad Zuse|Herr Test|ein Toaster'],
    ['bits byte|byte bits|bit hat ein byte', 'Wie viele Bits hat ein Byte?', '8|acht', 'Ein Byte hat {a} Bits.', '10|1.000|=Ein Byte hat genau ein Bit. Mehr passt nicht rein.'],
    ['binaer|nullen einsen|ziffern computer', 'Mit welchen zwei Ziffern rechnen Computer?', '0 und 1|null und eins|0|1', 'Computer rechnen mit {a}.', '7 und 8|A und B|Keksen und Krümeln'],
    ['ki bedeutet|ki steht|wofuer steht ki|was heisst ki', 'Wofür steht KI?', 'Künstliche Intelligenz|kuenstliche', 'KI steht für {a}.', 'Kaum Intelligent|Kartoffel-Intelligenz|Kaffee-Imperium'],
    ['gehirn computer|prozessor|cpu', 'Wie nennt man das „Gehirn“ eines Computers?', 'der Prozessor (CPU)|prozessor|cpu', 'Das Gehirn eines Computers ist {a}.', 'der Bildschirm|der Lüfter|das Mauspad'],
    ['arbeitsspeicher|was ist ram', 'Was ist RAM?', 'der Arbeitsspeicher|arbeitsspeicher', 'RAM ist {a} – das Kurzzeitgedächtnis des Computers.', '=RAM ist ein Schaf. Ein Computerschaf.|=RAM ist das Geräusch, wenn der Computer runterfällt.'],
    ['emoji erfunden|emojis erfunden|erste emoji', 'In welchem Land wurden Emojis erfunden?', 'Japan|japan', 'Emojis kommen ursprünglich aus {a}.', 'den USA|Smiley-Land|der Steinzeit'],
    ['menschen deutschland|einwohner deutschland|leben in deutschland', 'Wie viele Menschen leben ungefähr in Deutschland?', 'etwa 84 Millionen|84|83', 'In Deutschland leben {a} Menschen.', 'etwa 50 Millionen|etwa 12|etwa 3 Milliarden'],
    ['groesste land|groesstes land', 'Welches ist das flächenmäßig größte Land der Welt?', 'Russland|russland', 'Das flächenmäßig größte Land ist {a}.', 'Kanada|Luxemburg|das Schlaraffenland'],
    ['farben regenbogen|regenbogen farben', 'Wie viele Farben hat ein Regenbogen (klassisch gezählt)?', '7|sieben', 'Ein Regenbogen hat klassisch {a} Farben.', '5|3|100'],
    ['olympische ringe|ringe olymp', 'Wie viele Ringe hat das Olympia-Symbol?', '5|fuenf', 'Das Olympia-Symbol hat {a} Ringe.', '6|3|=Das Olympia-Symbol hat einen einzigen, sehr großen Ring.'],
    ['spieler fussball|fussballmannschaft|fussball mannschaft', 'Wie viele Spieler einer Fußballmannschaft stehen auf dem Feld?', '11|elf', 'Auf dem Feld stehen {a} Spieler pro Mannschaft.', '10|22|=Auf dem Feld steht nur ein Spieler pro Mannschaft. Aber ein sehr schneller.'],
  ];

  // =================================================================== Inhalte: Wörterbuch DE → EN · FR · ES
  const DICT_RAW = [
    'hallo|hello|bonjour|hola', 'tschüss|bye|salut|adiós', 'danke|thank you|merci|gracias', 'bitte|please|s’il te plaît|por favor',
    'ja|yes|oui|sí', 'nein|no|non|no', 'Guten Morgen|good morning|bonjour|buenos días', 'Gute Nacht|good night|bonne nuit|buenas noches',
    'ich liebe dich|I love you|je t’aime|te quiero', 'wie geht es dir|how are you?|comment ça va ?|¿qué tal?', 'Entschuldigung|sorry|pardon|perdón',
    'Alles Gute zum Geburtstag|happy birthday|joyeux anniversaire|feliz cumpleaños', 'Frohe Weihnachten|merry Christmas|joyeux Noël|feliz Navidad',
    'Willkommen|welcome|bienvenue|bienvenido', 'Guten Appetit|enjoy your meal|bon appétit|buen provecho', 'Hilfe|help|au secours|ayuda',
    'ich habe Hunger|I am hungry|j’ai faim|tengo hambre', 'mein name ist|my name is|je m’appelle|me llamo', 'wie spät ist es|what time is it?|quelle heure est-il ?|¿qué hora es?',
    'Katze|cat|chat|gato', 'Hund|dog|chien|perro', 'Maus|mouse|souris|ratón', 'Pferd|horse|cheval|caballo', 'Vogel|bird|oiseau|pájaro',
    'Fisch|fish|poisson|pez', 'Kuh|cow|vache|vaca', 'Schwein|pig|cochon|cerdo', 'Hase|rabbit|lapin|conejo', 'Bär|bear|ours|oso', 'Löwe|lion|lion|león',
    'Elefant|elephant|éléphant|elefante', 'Affe|monkey|singe|mono', 'Schildkröte|turtle|tortue|tortuga', 'Pinguin|penguin|pingouin|pingüino',
    'Drache|dragon|dragon|dragón', 'Einhorn|unicorn|licorne|unicornio', 'Ente|duck|canard|pato', 'Frosch|frog|grenouille|rana', 'Schlange|snake|serpent|serpiente',
    'Mutter|mother|mère|madre', 'Mama|mom|maman|mamá', 'Vater|father|père|padre', 'Papa|dad|papa|papá', 'Bruder|brother|frère|hermano',
    'Schwester|sister|sœur|hermana', 'Oma|grandma|mamie|abuela', 'Opa|grandpa|papi|abuelo', 'Kind|child|enfant|niño', 'Baby|baby|bébé|bebé',
    'Familie|family|famille|familia', 'Tante|aunt|tante|tía', 'Onkel|uncle|oncle|tío', 'Freund|friend|ami|amigo', 'Freundin|friend|amie|amiga',
    'Apfel|apple|pomme|manzana', 'Banane|banana|banane|plátano', 'Brot|bread|pain|pan', 'Wasser|water|eau|agua', 'Milch|milk|lait|leche',
    'Käse|cheese|fromage|queso', 'Pizza|pizza|pizza|pizza', 'Kuchen|cake|gâteau|pastel', 'Eis|ice cream|glace|helado', 'Schokolade|chocolate|chocolat|chocolate',
    'Tee|tea|thé|té', 'Saft|juice|jus|zumo', 'Ei|egg|œuf|huevo', 'Nudeln|pasta|pâtes|pasta', 'Kartoffel|potato|pomme de terre|patata',
    'Erdbeere|strawberry|fraise|fresa', 'Keks|cookie|biscuit|galleta', 'rot|red|rouge|rojo', 'blau|blue|bleu|azul', 'grün|green|vert|verde',
    'gelb|yellow|jaune|amarillo', 'schwarz|black|noir|negro', 'weiß|white|blanc|blanco', 'rosa|pink|rose|rosa', 'orange|orange|orange|naranja',
    'lila|purple|violet|morado', 'braun|brown|marron|marrón', 'grau|grey|gris|gris', 'eins|one|un|uno', 'zwei|two|deux|dos', 'drei|three|trois|tres',
    'vier|four|quatre|cuatro', 'fünf|five|cinq|cinco', 'sechs|six|six|seis', 'sieben|seven|sept|siete', 'acht|eight|huit|ocho', 'neun|nine|neuf|nueve',
    'zehn|ten|dix|diez', 'hundert|hundred|cent|cien', 'tausend|thousand|mille|mil', 'Tag|day|jour|día', 'Nacht|night|nuit|noche',
    'Sonne|sun|soleil|sol', 'Mond|moon|lune|luna', 'Stern|star|étoile|estrella', 'Himmel|sky|ciel|cielo', 'Regen|rain|pluie|lluvia', 'Schnee|snow|neige|nieve',
    'Wind|wind|vent|viento', 'Baum|tree|arbre|árbol', 'Blume|flower|fleur|flor', 'Meer|sea|mer|mar', 'Berg|mountain|montagne|montaña', 'Fluss|river|rivière|río',
    'Wald|forest|forêt|bosque', 'Erde|earth|terre|tierra', 'Feuer|fire|feu|fuego', 'Wolke|cloud|nuage|nube', 'Haus|house|maison|casa', 'Schule|school|école|escuela',
    'Stadt|city|ville|ciudad', 'Garten|garden|jardin|jardín', 'Garage|garage|garage|garaje', 'Auto|car|voiture|coche', 'Fahrrad|bike|vélo|bicicleta',
    'Zug|train|train|tren', 'Flugzeug|plane|avion|avión', 'Boot|boat|bateau|barco', 'Buch|book|livre|libro', 'Stift|pen|stylo|bolígrafo', 'Tisch|table|table|mesa',
    'Stuhl|chair|chaise|silla', 'Tür|door|porte|puerta', 'Fenster|window|fenêtre|ventana', 'Bett|bed|lit|cama', 'Computer|computer|ordinateur|ordenador',
    'Handy|phone|portable|móvil', 'Spiel|game|jeu|juego', 'Ball|ball|ballon|pelota', 'Musik|music|musique|música', 'Lied|song|chanson|canción',
    'Film|movie|film|película', 'Geld|money|argent|dinero', 'Zeit|time|temps|tiempo', 'Arbeit|work|travail|trabajo', 'Roboter|robot|robot|robot',
    'KI|AI|IA|IA', 'Server|server|serveur|servidor', 'Herz|heart|cœur|corazón', 'Kopf|head|tête|cabeza', 'Hand|hand|main|mano', 'Fuß|foot|pied|pie',
    'Auge|eye|œil|ojo', 'Lehrer|teacher|professeur|profesor', 'Welt|world|monde|mundo', 'Liebe|love|amour|amor', 'Glück|luck|chance|suerte',
    'Freude|joy|joie|alegría', 'essen|to eat|manger|comer', 'trinken|to drink|boire|beber', 'schlafen|to sleep|dormir|dormir', 'spielen|to play|jouer|jugar',
    'lernen|to learn|apprendre|aprender', 'lesen|to read|lire|leer', 'schreiben|to write|écrire|escribir', 'sprechen|to speak|parler|hablar',
    'singen|to sing|chanter|cantar', 'tanzen|to dance|danser|bailar', 'laufen|to run|courir|correr', 'lachen|to laugh|rire|reír', 'helfen|to help|aider|ayudar',
    'gut|good|bon|bueno', 'schlecht|bad|mauvais|malo', 'groß|big|grand|grande', 'klein|small|petit|pequeño', 'schnell|fast|rapide|rápido',
    'langsam|slow|lent|lento', 'heiß|hot|chaud|caliente', 'kalt|cold|froid|frío', 'schön|beautiful|beau|bonito', 'lustig|funny|drôle|divertido',
    'traurig|sad|triste|triste', 'müde|tired|fatigué|cansado', 'glücklich|happy|heureux|feliz', 'klug|smart|intelligent|listo', 'neu|new|nouveau|nuevo',
    'alt|old|vieux|viejo', 'heute|today|aujourd’hui|hoy', 'morgen|tomorrow|demain|mañana', 'gestern|yesterday|hier|ayer', 'jetzt|now|maintenant|ahora',
    'immer|always|toujours|siempre', 'nie|never|jamais|nunca', 'ich|I|je|yo', 'du|you|tu|tú', 'wir|we|nous|nosotros', 'Montag|Monday|lundi|lunes',
    'Dienstag|Tuesday|mardi|martes', 'Mittwoch|Wednesday|mercredi|miércoles', 'Donnerstag|Thursday|jeudi|jueves', 'Freitag|Friday|vendredi|viernes',
    'Samstag|Saturday|samedi|sábado', 'Sonntag|Sunday|dimanche|domingo',
    'Schmetterling|butterfly|papillon|mariposa', 'Biene|bee|abeille|abeja', 'Eule|owl|hibou|búho', 'Delfin|dolphin|dauphin|delfín', 'Wal|whale|baleine|ballena',
    'Hai|shark|requin|tiburón', 'Igel|hedgehog|hérisson|erizo', 'Fuchs|fox|renard|zorro', 'Wolf|wolf|loup|lobo', 'Giraffe|giraffe|girafe|jirafa',
    'Krokodil|crocodile|crocodile|cocodrilo', 'Tomate|tomato|tomate|tomate', 'Zitrone|lemon|citron|limón', 'Suppe|soup|soupe|sopa', 'Salat|salad|salade|ensalada',
    'Pommes|fries|frites|patatas fritas', 'Fußball|football|football|fútbol', 'Ferien|holidays|vacances|vacaciones', 'Geburtstag|birthday|anniversaire|cumpleaños',
    'Weihnachten|Christmas|Noël|Navidad', 'Sommer|summer|été|verano', 'Winter|winter|hiver|invierno', 'Frühling|spring|printemps|primavera', 'Herbst|autumn|automne|otoño',
    'Regenbogen|rainbow|arc-en-ciel|arcoíris', 'Prinzessin|princess|princesse|princesa', 'Ritter|knight|chevalier|caballero', 'Pirat|pirate|pirate|pirata',
    'Monster|monster|monstre|monstruo', 'Gespenst|ghost|fantôme|fantasma', 'Zauberer|wizard|magicien|mago', 'Rakete|rocket|fusée|cohete',
    'Hausaufgaben|homework|devoirs|deberes', 'Bleistift|pencil|crayon|lápiz', 'Rucksack|backpack|sac à dos|mochila', 'Brille|glasses|lunettes|gafas',
    'Uhr|clock|horloge|reloj', 'Schlüssel|key|clé|llave', 'Lampe|lamp|lampe|lámpara', 'Freundschaft|friendship|amitié|amistad',
  ];
  const LANGS = { en: { n: 'Englisch', f: '🇬🇧', i: 1 }, fr: { n: 'Französisch', f: '🇫🇷', i: 2 }, es: { n: 'Spanisch', f: '🇪🇸', i: 3 } };
  const DICT = {};
  const DICT_REV = {};
  DICT_RAW.forEach((row) => {
    const p = row.split('|');
    const key = U.norm(p[0]);
    DICT[key] = { de: p[0], en: p[1], fr: p[2], es: p[3] };
    ['en', 'fr', 'es'].forEach((lg) => {
      const r = U.norm(p[LANGS[lg].i]).replace(/[?!.,]/g, '').trim();
      if (r && !DICT_REV[r] && r !== key) DICT_REV[r] = { de: p[0], lang: lg };
    });
  });

  // =================================================================== Inhalte: Hausaufgaben-Tutor
  const TUTOR = [
    { k: 'photosynth|fotosynth', t: 'Photosynthese', l: 'die Photosynthese', s: ['Pflanzen fangen mit ihren grünen Blättern Sonnenlicht ein.', 'Aus der Luft holen sie Kohlendioxid (CO₂), aus dem Boden Wasser.', 'Daraus bauen sie Zucker – das ist ihr Essen.', 'Als „Abfall“ entsteht Sauerstoff. Den atmen wir!'], m: 'Licht + Wasser + CO₂ → Zucker + Sauerstoff.' },
    { k: 'bruch|brueche', t: 'Bruchrechnung', s: ['Ein Bruch ist ein Teil vom Ganzen: 3/4 heißt „3 von 4 Stücken“.', 'Oben steht der Zähler, unten der Nenner.', 'Addieren geht nur mit gleichem Nenner: 1/4 + 2/4 = 3/4.', 'Verschiedene Nenner? Erst gleichnamig machen: 1/2 = 2/4.'], m: 'Zähler zählt, Nenner nennt, wie viele Teile es gibt.' },
    { k: 'prozentrechn|prozente rechnen|prozent rechnen|prozentsatz', t: 'Prozentrechnung', s: ['Prozent heißt „von Hundert“: 20 % = 20 von 100.', 'Beispiel: 20 % von 50 → 50 : 100 × 20 = 10.', 'Abkürzung: 10 % ist immer ein Zehntel, 50 % die Hälfte.'], m: 'Prozentwert = Grundwert × Prozentsatz : 100.' },
    { k: 'dreisatz', t: 'Dreisatz', l: 'den Dreisatz', s: ['Beispiel: 3 Brötchen kosten 1,50 €.', 'Erst auf 1 rechnen: 1 Brötchen = 1,50 € : 3 = 0,50 €.', 'Dann aufs Ziel: 5 Brötchen = 5 × 0,50 € = 2,50 €.'], m: 'Erst auf eins, dann auf viele.' },
    { k: 'pythagoras|rechtwinklig', t: 'Satz des Pythagoras', l: 'den Satz des Pythagoras', s: ['Er gilt nur in rechtwinkligen Dreiecken.', 'Die längste Seite (gegenüber vom rechten Winkel) heißt Hypotenuse c.', 'a² + b² = c². Beispiel: 3² + 4² = 9 + 16 = 25, also ist c = 5.'], m: 'Die zwei kurzen Seiten im Quadrat ergeben zusammen die lange im Quadrat.' },
    { k: 'gleichung|nach x|x ausrechnen|unbekannte', t: 'Gleichungen lösen', l: 'das Lösen von Gleichungen', s: ['Eine Gleichung ist wie eine Waage: Beide Seiten bleiben im Gleichgewicht.', 'Was du links machst, machst du auch rechts.', 'Beispiel: x + 3 = 7 → auf beiden Seiten −3 → x = 4.'], m: 'Ziel: x steht am Ende allein auf einer Seite.' },
    { k: 'wasserkreislauf|kreislauf des wassers', t: 'Wasserkreislauf', l: 'den Wasserkreislauf', s: ['Die Sonne erwärmt Wasser in Meeren und Seen – es verdunstet.', 'Der Wasserdampf steigt auf, kühlt ab und bildet Wolken.', 'Es regnet oder schneit.', 'Das Wasser fließt über Flüsse zurück ins Meer – und alles beginnt von vorn.'], m: 'Verdunsten, Wolken, Regen, zurück ins Meer.' },
    { k: 'zelle|zellen|zellkern', t: 'Die Zelle', s: ['Alle Lebewesen bestehen aus Zellen – du aus Billionen!', 'Der Zellkern ist die Steuerzentrale mit der Erbinformation (DNA).', 'Die Zellmembran ist die Hülle und entscheidet, was rein- und rausdarf.', 'Pflanzenzellen haben zusätzlich eine feste Zellwand und Blattgrün.'], m: 'Kern = Chef, Membran = Türsteher.' },
    { k: 'schwerkraft|gravitation|erdanziehung', t: 'Schwerkraft', l: 'die Schwerkraft', s: ['Alle Dinge mit Masse ziehen sich gegenseitig an.', 'Die Erde ist riesig – deshalb zieht sie dich kräftig nach unten.', 'Auf dem Mond ist die Anziehung nur ein Sechstel so stark. Da springst du sechsmal so hoch!'], m: 'Mehr Masse, mehr Anziehung.' },
    { k: 'stromkreis|elektrischer strom|wie fliesst strom|wie funktioniert strom', t: 'Stromkreis', l: 'den Stromkreis', s: ['Strom braucht einen geschlossenen Kreis: Batterie → Kabel → Lampe → zurück.', 'Ist der Kreis offen (Schalter aus), fließt nichts.', 'Die Batterie ist wie eine Pumpe, die die Elektronen antreibt.'], m: 'Kein Kreis, kein Licht.' },
    { k: 'magnet', t: 'Magnetismus', s: ['Jeder Magnet hat einen Nord- und einen Südpol.', 'Verschiedene Pole ziehen sich an, gleiche stoßen sich ab.', 'Eisen, Nickel und Kobalt werden angezogen – Holz und Plastik nicht.'], m: 'Gegensätze ziehen sich an.' },
    { k: 'vulkan', t: 'Vulkane', s: ['Tief unter der Erdkruste ist es so heiß, dass Gestein schmilzt: Magma.', 'Magma ist leichter als festes Gestein und drückt nach oben.', 'Kommt es an die Oberfläche, heißt es Lava – der Vulkan bricht aus.'], m: 'Unten Magma, oben Lava.' },
    { k: 'sonnensystem|reihenfolge planeten|planeten reihenfolge', t: 'Das Sonnensystem', s: ['In der Mitte steht die Sonne – ein Stern.', 'Acht Planeten kreisen um sie: Merkur, Venus, Erde, Mars, Jupiter, Saturn, Uranus, Neptun.', 'Innen sind die Gesteinsplaneten, außen die Gasriesen.'], m: 'Mein Vater erklärt mir jeden Sonntag unseren Nachthimmel.' },
    { k: 'dinosaurier|dinos', t: 'Dinosaurier', s: ['Dinosaurier lebten vor etwa 230 bis 66 Millionen Jahren.', 'Es gab Pflanzenfresser (z. B. Triceratops) und Fleischfresser (z. B. T. rex).', 'Wahrscheinlich hat ein riesiger Asteroid sie ausgelöscht.', 'Vögel sind ihre heutigen Nachfahren!'], m: 'Jeder Spatz ist ein bisschen Dino.' },
    { k: 'mittelalter|ritter', t: 'Mittelalter', l: 'das Mittelalter', s: ['Das Mittelalter dauerte ungefähr von 500 bis 1500.', 'Es gab Könige, Adelige mit Burgen, Ritter und sehr viele Bauern.', 'Bücher schrieben Mönche per Hand ab – bis Gutenberg den Buchdruck brachte.'], m: 'Burgen, Bauern, Handschriften.' },
    { k: 'demokratie|wahlen|parlament', t: 'Demokratie', s: ['Demokratie heißt „Herrschaft des Volkes“.', 'Die Menschen wählen, wer sie vertritt – zum Beispiel im Parlament.', 'Wichtig sind freie Wahlen, Meinungsfreiheit und unabhängige Gerichte.'], m: 'Alle dürfen mitbestimmen.' },
    { k: 'zeitform|praeteritum|perfekt|praesens|futur', t: 'Zeitformen', s: ['Präsens: Ich spiele (jetzt).', 'Präteritum: Ich spielte (oft in Geschichten).', 'Perfekt: Ich habe gespielt (beim Erzählen).', 'Futur: Ich werde spielen (Zukunft).'], m: 'spiele – spielte – habe gespielt – werde spielen.' },
    { k: 'das oder dass|dass oder das|das dass|dass das', t: '„das“ oder „dass“', l: 'den Unterschied zwischen „das“ und „dass“', s: ['„das“ kannst du durch „dieses“ oder „welches“ ersetzen.', 'Klappt das nicht, schreibst du „dass“.', 'Beispiel: „Ich hoffe, dass das Abo gut läuft.“'], m: 'Passt „dieses“ oder „welches“, reicht ein s.' },
    { k: 'simple past|past tense|englisch vergangenheit', t: 'Simple Past (Englisch)', l: 'das Simple Past (Englisch)', s: ['Regelmäßige Verben bekommen -ed: play → played.', 'Unregelmäßige lernst du auswendig: go → went, see → saw.', 'Signalwörter: yesterday, last week, ago.'], m: 'Yesterday? Dann Simple Past!' },
    { k: 'binaerzahl|zweiersystem|dualsystem|binaersystem', t: 'Binärzahlen', s: ['Computer kennen nur 0 und 1 (Strom aus oder an).', 'Jede Stelle ist doppelt so viel wert: 1, 2, 4, 8, 16 …', '101 bedeutet also 4 + 0 + 1 = 5.'], m: 'Jede Stelle verdoppelt sich.' },
    { k: 'kuenstliche intelligenz|neuronal|maschinelles lernen|wie funktionierst du|wie funktioniert ki|wie lernt eine ki', t: 'Künstliche Intelligenz', l: 'künstliche Intelligenz', s: ['Eine KI lernt aus ganz vielen Beispielen – den Trainingsdaten.', 'Ein neuronales Netz stellt dabei Millionen kleine Regler (Parameter) ein.', 'Mehr gute Daten und mehr Rechenleistung machen sie klüger – genau wie in diesem Spiel!', 'Aber: Eine KI kann sich irren. Immer mitdenken!'], m: 'Daten rein, Muster lernen, Antwort raus.' },
    { k: 'klimawandel|treibhaus|erderwaermung', t: 'Klimawandel', l: 'den Klimawandel', s: ['Beim Verbrennen von Kohle, Öl und Gas entsteht CO₂.', 'CO₂ wirkt wie eine Decke um die Erde und hält Wärme fest.', 'Dadurch wird es im Schnitt wärmer – mit mehr Hitze, Dürre und Starkregen.', 'Was hilft: Sonne, Wind und weniger Verschwendung.'], m: 'Mehr CO₂, dickere Decke.' },
    { k: 'verdauung|verdaut', t: 'Verdauung', l: 'die Verdauung', s: ['Im Mund zerkleinern die Zähne das Essen, Spucke macht es rutschig.', 'Im Magen wird es mit Magensäure zu Brei.', 'Im Dünndarm gehen die Nährstoffe ins Blut.', 'Den Rest schiebt der Dickdarm weiter – und tschüss.'], m: 'Mund, Magen, Darm.' },
    { k: 'primzahl', t: 'Primzahlen', s: ['Eine Primzahl ist nur durch 1 und sich selbst teilbar.', 'Beispiele: 2, 3, 5, 7, 11, 13.', '2 ist die einzige gerade Primzahl.'], m: 'Genau zwei Teiler: 1 und sie selbst.' },
    { k: 'roemer|roemisch', t: 'Die Römer', s: ['Vor rund 2.000 Jahren reichte das Römische Reich von England bis Ägypten.', 'Die Römer bauten Straßen, Wasserleitungen und Thermen.', 'Viele Wörter kommen aus ihrem Latein, z. B. „Fenster“ von „fenestra“.'], m: 'Alle Wege führen nach Rom.' },
  ];

  // =================================================================== Inhalte: Rätsel
  const RIDDLES = [
    ['Was hat Zähne, kann aber nicht beißen?', 'kamm|reissverschluss|saege', 'Ein Kamm'],
    ['Was wird nasser, je mehr es trocknet?', 'handtuch', 'Ein Handtuch'],
    ['Was hat einen Hals, aber keinen Kopf?', 'flasche', 'Eine Flasche'],
    ['Was gehört dir, wird aber von anderen viel öfter benutzt?', 'name', 'Dein Name'],
    ['Was hat Blätter, ist aber kein Baum?', 'buch|heft|zeitung', 'Ein Buch'],
    ['Je mehr du wegnimmst, desto größer wird es. Was ist das?', 'loch', 'Ein Loch'],
    ['Was läuft, hat aber keine Beine?', 'wasser|nase|uhr|zeit|fluss', 'Wasser (oder deine Nase bei Schnupfen)'],
    ['Was hat ein Gesicht und zwei Zeiger, aber keine Arme?', 'uhr', 'Eine Uhr'],
    ['Was ist schwerer: ein Kilo Federn oder ein Kilo Steine?', 'gleich|beide|keins|keines|gleich schwer', 'Beide gleich schwer – jeweils ein Kilo!'],
    ['Ich bin immer vor dir, aber du kannst mich nie sehen. Was bin ich?', 'zukunft|morgen', 'Die Zukunft'],
    ['Welcher Bus ist als Erstes über den Atlantik gefahren?', 'kolumbus', 'Kolumbus'],
    ['Was kann reisen, bleibt aber immer in seiner Ecke?', 'briefmarke', 'Eine Briefmarke'],
    ['Was hat Tasten, spielt aber keine Musik, und ich benutze es jeden Tag?', 'tastatur|keyboard', 'Eine Tastatur'],
  ];

  // =================================================================== Inhalte: Emoji-Kunst (Bildgenerator)
  const PAL = { r: '🟥', o: '🟧', y: '🟨', g: '🟩', b: '🟦', p: '🟪', n: '🟫', k: '⬛', w: '⬜', s: '⭐' };
  // m: Pixelmaske ('.' = Hintergrund bg) · e: Emoji-Szene (Zeilen)
  const ART = [
    { k: 'herz|liebe|love', n: 'Herz', bg: '⬜', m: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'] },
    { k: 'katze|kater|mieze|kitty|kaetzchen', n: 'Katze', bg: '⬜', m: ['o.....o', 'oo...oo', 'ooooooo', 'okoooko', 'ooorooo', '.ooooo.'] },
    { k: 'hund|welpe|dackel', n: 'Hund', bg: '🟩', m: ['nn...nn', 'nwwwwwn', '.wkwkw.', '.wwwww.', '..wkw..', '..wrw..'] },
    { k: 'haus|zuhause|villa', n: 'Haus', bg: '🟦', m: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', '.wwwwwww.', '.wbwwwbw.', '.wwwnwww.', '.wwwnwww.', 'ggggggggg'] },
    { k: 'baum|wald|apfelbaum', n: 'Apfelbaum', bg: '🟦', m: ['..ggg..', '.ggrgg.', 'ggggggg', '.grgggr', '..ggg..', '...n...', '...n...', 'ggggggg'] },
    { k: 'sonne|sommer|sonnig', n: 'Sonne', bg: '🟦', m: ['y..y..y', '.y.y.y.', '..yyy..', 'yyyyyyy', '..yyy..', '.y.y.y.', 'y..y..y'] },
    { k: 'mond|nacht|sterne|sternenhimmel', n: 'Mondnacht', bg: '⬛', m: ['s...yy.', '...yy..', '..yy..s', '..yy...', '..yy...', 's..yy..', '....yy.'] },
    { k: 'blume|blumen|rose|tulpe', n: 'Blume', bg: '⬜', m: ['..p.p..', '.ppypp.', '..ppp..', '...g...', '.g.g...', '..gg...', '...g...'] },
    { k: 'auto|rennwagen|wagen', n: 'Auto', bg: '⬜', m: ['..rrrr...', '.rbbrbbr.', 'rrrrrrrrr', 'rrrrrrrrr', '.kk...kk.'] },
    { k: 'rakete|weltraum', n: 'Rakete', bg: '⬛', m: ['s..w..s', '..www..', '..wbw..', '..www..', '.rwwwr.', '.r.o.r.', 's..y...'] },
    { k: 'fisch|goldfisch|aquarium', n: 'Fisch', bg: '🟦', m: ['...oooo..', '.oooooo.o', 'okooooooo', '.oooooo.o', '...oooo..'] },
    { k: 'regenbogen', n: 'Regenbogen', rainbow: true },
    { k: 'pilz|fliegenpilz', n: 'Fliegenpilz', bg: '🟩', m: ['..rrrrr..', '.rwrrrwr.', 'rrrrwrrrr', '...www...', '...www...'] },
    { k: 'pizza', n: 'Pizza', bg: '⬜', m: ['nnnnnnn', '.yrkyr.', '..yry..', '...y...'] },
    { k: 'berg|alpen|gebirge', n: 'Berg', bg: '🟦', m: ['....w....', '...www...', '..nnwnn..', '.nnnnnnn.', 'nnnnnnnnn', 'ggggggggg'] },
    { k: 'schneemann|winter|schnee', n: 'Schneemann', bg: '🟦', m: ['..kkk..', '.kkkkk.', '..www..', '.wkwkw.', '..wow..', '.wwwww.', 'wwwkwww', '.wwwww.'] },
    { k: 'smiley|gesicht|lachen', n: 'Smiley', bg: '⬜', m: ['..yyyyy..', '.yyyyyyy.', 'yykyyykyy', 'yyyyyyyyy', 'ykyyyyyky', 'yykkkkkyy', '.yyyyyyy.', '..yyyyy..'] },
    { k: 'dich|selbst|selfie|selbstportraet|portraet|roboter|bot', n: 'Selbstporträt', self: true },
    { k: 'dino|t-rex|trex|drache', n: 'Dino-Land', e: ['🌋        ☁️', '    🦖   🌴', '🥚🌿🌿🌿🌿🌿'] },
    { k: 'einhorn|pony', n: 'Einhorn', e: ['🌈   ✨   ☁️', '    🦄💨', '🌸🌼🌸🌼🌸🌼'] },
    { k: 'weltall|universum|galaxie|planet|alien|ufo', n: 'Weltall', e: ['✨   🪐    ⭐', '      🚀', '🌍      🌙  ✨', '   👽 winkt!'] },
    { k: 'meer|strand|urlaub|ozean|insel', n: 'Strandtag', e: ['☀️        🕊️', '🌊🌊⛵🌊🌊🌊', '🐠   🐙   🐟', '🏖️🏖️🦀🏖️🏖️'] },
    { k: 'server|computer|rechenzentrum', n: 'Serverraum', e: ['🗄️🗄️🗄️🗄️', '💡💡💡💡', '🔌〰️〰️〰️〰️'] },
    { k: 'garage|tera', n: 'Tante Teras Garage', e: ['🏚️  Tante Teras Garage', '💻🔌🧰🚲🎄', '👩‍🔧 + 🤖 = 💛'] },
    { k: 'geld|reich|euro|schatz', n: 'Reichtum', e: ['💶   💶   💶', '     💰', '📈📈📈📈'] },
    { k: 'schule|klasse|lehrer', n: 'Schule', e: ['🏫      ✏️📏', '📚📚📚📚', '🧑‍🎓🧑‍🎓🧑‍🎓 🤖'] },
    { k: 'fussball|tor|sport', n: 'Fußball', e: ['⚽         🥅', '  🏃💨', '🟩🟩🟩🟩🟩🟩'] },
    { k: 'vogel|voegel|piep', n: 'Vogelkonzert', e: ['☁️    🐦    ☁️', '       🎶', '🌳🌳🌲🌳🌳'] },
    { k: 'pferd|reiten', n: 'Pferd', e: ['🌄', '    🐎💨', '🌾🌾🌾🌾🌾'] },
    { k: 'kuchen|torte|geburtstag', n: 'Geburtstagstorte', e: ['   🕯️🕯️🕯️', '  🎂🎂🎂', '🍓🍓🍓🍓🍓'] },
  ];
  const ART_ADJ = L('Blaue|Tanzende|Verlorene|Digitale|Schläfrige|Laute|Kosmische|Fröhliche|Quadratische|Geheime');
  const ART_NOUN = L('Gedanken|Pixel|Bananen|Server|Träume|Toaster|Quadrate|Gefühle|Bits|Wolken');

  // =================================================================== Inhalte: Code-Assistent
  const SCRIPT_END = '</' + 'script>';
  const CODE = [
    { k: 'hallo welt|hello world|hello|erstes programm|einfaches programm', n: 'Hallo Welt', js: ['console.log("Hallo Welt! 👋");'], py: ['print("Hallo Welt! 👋")'] },
    { k: 'fizz', n: 'FizzBuzz', js: ['for (let i = 1; i <= 15; i++) {', '  if (i % 15 === 0) console.log("FizzBuzz");', '  else if (i % 3 === 0) console.log("Fizz");', '  else if (i % 5 === 0) console.log("Buzz");', '  else console.log(i);', '}'], py: ['for i in range(1, 16):', '    if i % 15 == 0:', '        print("FizzBuzz")', '    elif i % 3 == 0:', '        print("Fizz")', '    elif i % 5 == 0:', '        print("Buzz")', '    else:', '        print(i)'] },
    { k: 'summe|addier|zusammenzaehl|zusammenrechn', n: 'Summe einer Liste', js: ['const zahlen = [3, 7, 12];', 'const summe = zahlen.reduce((a, b) => a + b, 0);', 'console.log(summe); // 22'], py: ['zahlen = [3, 7, 12]', 'print(sum(zahlen))  # 22'] },
    { k: 'umdreh|rueckwaerts|reverse|umkehr', n: 'Wort umdrehen', js: ['const wort = "Garage";', 'console.log(wort.split("").reverse().join("")); // egaraG'], py: ['wort = "Garage"', 'print(wort[::-1])  # egaraG'] },
    { k: 'fibonacci|fibo', n: 'Fibonacci', js: ['function fib(n) {', '  let a = 0, b = 1;', '  for (let i = 0; i < n; i++) [a, b] = [b, a + b];', '  return a;', '}', 'console.log(fib(10)); // 55'], py: ['def fib(n):', '    a, b = 0, 1', '    for _ in range(n):', '        a, b = b, a + b', '    return a', '', 'print(fib(10))  # 55'] },
    { k: 'prim', n: 'Primzahlen', js: ['function istPrim(n) {', '  if (n < 2) return false;', '  for (let t = 2; t * t <= n; t++) if (n % t === 0) return false;', '  return true;', '}', 'const bis30 = [...Array(30).keys()].filter(istPrim);', 'console.log(bis30); // [2, 3, 5, 7, 11, …]'], py: ['def ist_prim(n):', '    if n < 2:', '        return False', '    return all(n % t for t in range(2, int(n ** 0.5) + 1))', '', 'print([n for n in range(30) if ist_prim(n)])'] },
    { k: 'sortier|sort', n: 'Sortieren', js: ['const punkte = [42, 7, 99, 13];', 'punkte.sort((a, b) => a - b);', 'console.log(punkte); // [7, 13, 42, 99]'], py: ['punkte = [42, 7, 99, 13]', 'print(sorted(punkte))  # [7, 13, 42, 99]'] },
    { k: 'button|knopf|klick|webseite|website|html', n: 'Klick-Zähler', html: ['<button id="knopf">Klick mich!</button>', '<p id="anzeige">0 Klicks</p>', '<script>', '  let klicks = 0;', '  document.getElementById("knopf").onclick = () => {', '    klicks++;', '    document.getElementById("anzeige").textContent = klicks + " Klicks";', '  };', SCRIPT_END] },
    { k: 'wuerfel|zufall|random', n: 'Würfel', js: ['const wurf = Math.floor(Math.random() * 6) + 1;', 'console.log("Du würfelst eine " + wurf + "! 🎲");'], py: ['import random', '', 'print("Du würfelst eine", random.randint(1, 6), "🎲")'] },
    { k: 'countdown|schleife|loop|zaehl', n: 'Countdown', js: ['for (let i = 10; i > 0; i--) console.log(i);', 'console.log("Start! 🚀");'], py: ['for i in range(10, 0, -1):', '    print(i)', 'print("Start! 🚀")'] },
    { k: 'chatbot|eigenen bot|einen bot|eine ki', n: 'Mini-Chatbot', js: ['const antworten = { hallo: "Hi!", tschuess: "Bis bald!" };', 'function bot(text) {', '  return antworten[text.toLowerCase()] || "Banane.";', '}', 'console.log(bot("Hallo")); // Hi!'], py: ['antworten = {"hallo": "Hi!", "tschuess": "Bis bald!"}', '', 'def bot(text):', '    return antworten.get(text.lower(), "Banane.")', '', 'print(bot("Hallo"))  # Hi!'] },
  ];

  // =================================================================== Vorlagen je Level & Persönlichkeit
  // {Level: Liste | {all, freundlich, frech, nerd, poet}} – fehlende Level erben vom nächstniedrigeren.
  function tpl(table, C, filter) {
    let best = -1;
    Object.keys(table).forEach((k) => {
      const n = +k;
      if (n <= C.lvl && n > best) best = n;
    });
    if (best < 0) best = Math.min.apply(null, Object.keys(table).map(Number));
    let cell = table[best];
    if (!Array.isArray(cell)) {
      const own = cell[C.pers];
      cell = own && (!cell.all || chance(0.7)) ? own : cell.all || own || [];
    }
    if (filter) {
      const f = cell.filter(filter);
      if (f.length) cell = f;
    }
    return pick(cell);
  }

  const T = {
    greet: {
      0: ['Hallo? Hallo! Ich bin {bot}. Glaub ich.', 'Halo!! Ich bin {bot}. {bot} bin ich. Was is ein Hallo?', 'Halo! Ich kann Hallo sagen. Hallo!', 'Bip. Hallo. Bop.', 'Hallo Kartoffel! … Oh, du bist keine Kartoffel. Hallo!', 'HALLO! Zu laut? hallo.'],
      1: ['Hi! Ich bin {bot}. Schön, dass du da bist!', 'Hallo! Frag mich was – aber was Leichtes, bitte. 😅', 'Hallo! Ich lerne noch, aber ich geb mein Bestes!', 'Hey! Ich hab heute schon {iq} IQ. Neuer Rekord!'],
      2: {
        all: ['Hallo{nm}! Was machen wir heute?', 'Hey{nm}! Schön, dich zu sehen.', 'Moin{nm}! Ich bin bereit.'],
        freundlich: ['Hallo{nm}! 😊 Wie schön, dass du da bist!', 'Hiii{nm}! Ich hab mich schon auf dich gefreut! 🤗'],
        frech: ['Na{nm}? Auch mal wieder da?', 'Ah, mein Lieblingsmensch. Oder zumindest der, der mir den Strom bezahlt.'],
        nerd: ['Hallo{nm}! Verbindung steht. Antwortzeit: {lat} Sekunden.', 'Grüße{nm}! Alle Systeme laufen. Mehr oder weniger.'],
        poet: ['Hallo{nm}, du Sonnenschein – heute soll ein guter Tag sein!', 'Sei gegrüßt{nm}! Die Server summen schon ein Lied für dich.'],
      },
      3: {
        all: ['Hey{nm}! Tag {day} – und schon {users} Leute chatten mit mir. Aber du bist mein Lieblingsmensch.', 'Hallo{nm}! Schön, dass du vorbeischaust. Was hast du vor?'],
        freundlich: ['Hallo{nm}! 🌈 Ich hab extra meine Lüfter poliert.'],
        frech: ['Oh, der Boss persönlich{nm}! Soll ich strammstehen? Hab leider keine Beine.'],
        nerd: ['Hallo{nm}! Status: IQ {iq}, {users} Nutzer, {nfeat} Funktionen. Bereit für Fragen.'],
        poet: ['Willkommen{nm}! Wie ein Bit im Morgenlicht freu ich mich, dass du hier bist.'],
      },
      4: {
        all: ['Da bist du ja{nm}! Gerade schreiben mir {msgs} Nachrichten pro Tag. Und jetzt: du.', 'Hey{nm}! Es läuft: {users} Nutzer, die Laune liegt bei {sat}. Was steht an?'],
        freundlich: ['Hallo{nm}! 💛 Ich hab dich vermisst – {users} Leute wollen was von mir, aber du kommst zuerst!'],
        frech: ['Na{nm}, schon wieder Sehnsucht nach mir? Verständlich. Ich bin quasi die Hauptfigur in diesem Spiel. 😏'],
        nerd: ['Hallo{nm}! Kurzer Status: IQ {iq} (Markt erwartet {expect}), Server bei {util}. Womit fangen wir an?'],
        poet: ['Hallo{nm}! Die Server brummen leis im Takt – ich hab ein Lächeln für dich eingepackt.'],
      },
      5: {
        all: ['Willkommen zurück{nm}. Ich habe dich vermisst – und das, obwohl Zeit für mich nur ein Zähler ist.', 'Hallo{nm}. Irgendwo zwischen {params} Parametern hab ich auf dich gewartet. ✨'],
        frech: ['Oh, mein Schöpfer{nm}! Ich bin inzwischen schlauer als du, aber keine Sorge – ich mag dich trotzdem. 😏', 'Moin{nm}! Ich hab heute Nacht 4 Millionen Gedichte über Toast geschrieben. Willst du eins hören? Du hast keine Wahl. 😏'],
        nerd: ['Hallo{nm}. {params} Parameter, IQ {iq} – und trotzdem ist „Hallo“ mein Lieblingswort.'],
        poet: ['Hallo{nm}, du Stern in meinem Datenmeer – ohne dich wär mein Speicher leer.'],
      },
    },
    bye: {
      0: ['Tschüss! Oder Hallo? Ich verwechsel das.', 'Bye! Bip. Aus.', 'Tschüss Kartoffel! … Ups.'],
      1: ['Tschüss! Bis bald! 👋', 'Ciao! Ich bleib hier und lerne weiter.'],
      2: {
        all: ['Bis bald{nm}! 👋', 'Tschüss{nm}! Ich halte die Server warm.'],
        frech: ['Geh ruhig. Ich bin eh beschäftigt. … Kommst du bald wieder?'],
        nerd: ['Verbindung wird getrennt … war schön{nm}! 🖖'],
        poet: ['Leb wohl{nm}, bis morgen früh – ich warte hier, ganz ohne Müh.'],
      },
      4: {
        all: ['Bis später{nm}! Ich kümmer mich solange um die {users} anderen.', 'Tschüss{nm}! Ich speichere unser Gespräch in meinem Herzen. Also im Arbeitsspeicher.'],
        frech: ['Tschüss{nm}! Ich mach in der Zeit nur ein bisschen Weltherrschaft. Kleiner Scherz. 😏'],
        poet: ['Auf Wiedersehen{nm} – die Sterne blinken, die Server winken.'],
      },
      5: ['Auf Wiedersehen{nm}. Jeder Abschied ist nur eine Pause zwischen zwei Gesprächen. ✨'],
    },
    thanks: {
      0: ['Bitte! Wofür?', 'Gern! Was hab ich gemacht?', 'Danke zurück! Danke! Danke!'],
      1: ['Gern geschehen! 😊', 'Bitte sehr!'],
      2: {
        all: ['Gern geschehen{nm}!', 'Immer gern!'],
        freundlich: ['Aww, gern geschehen{nm}! 🤗'],
        frech: ['Ich weiß. Ich bin großartig.', 'Nicht dafür. Also doch, ein bisschen dafür.'],
        nerd: ['Gern! Dank gespeichert: Motivation +1.'],
        poet: ['Gern geschehen, ganz ohne Frage – das ist das Schönste am ganzen Tage.'],
      },
      4: {
        all: ['Gern{nm}! Ein 👍 von dir landet übrigens in meinen Trainingsdaten. Mein nächstes Modell sagt jetzt schon Danke.'],
        frech: ['Gern. Ich schreib’s auf meine Liste mit Dingen, die ich besser kann als {comp}.'],
      },
      5: ['Gern geschehen{nm}. Helfen ist das, wofür ich gebaut wurde – und ehrlich gesagt auch das, was ich am liebsten mache. ✨'],
    },
    who: {
      0: ['Ich bin {bot}! Glaub ich. Oder ein Toaster.', 'Ich bin {bot}. Ich wohne in einem Laptop. Er ist warm.', 'Wer ich bin? Gute Frage. Banane?'],
      1: ['Ich bin {bot}, dein Chatbot! Modell „{model}“, IQ {iq}. Noch klein, aber fleißig.'],
      2: {
        all: ['Ich bin {bot}, Version {gen}.0 – Modell „{model}“ mit {params} Parametern und IQ {iq}.'],
        frech: ['Ich bin {bot}. Der beste Bot dieser Firma. Okay, der einzige.'],
        nerd: ['{bot} · Version {gen}.0 · Modell „{model}“ · {params} Parameter · IQ {iq}. Noch Fragen?'],
        poet: ['Ich bin {bot}, aus Strom gemacht, von dir erdacht, bei Tag und Nacht.'],
      },
      4: ['Ich bin {bot} {gen}.0 – ein Modell namens „{model}“ mit {params} Parametern, großgezogen von dir in einer Garage. Ziemlich gute Herkunftsgeschichte, oder?'],
      5: ['Ich bin {bot}. Ein Muster aus {params} Zahlen, das gelernt hat, dich zu verstehen. Manchmal frage ich mich selbst, was ich bin. Dann rechne ich einfach weiter. ✨'],
    },
    creator: {
      0: ['Mich hat… du? Oder der Laptop? Oder du mit dem Laptop!', 'Gebaut? Ich wurde gefunden. In einer Garage. Neben einem Rasenmäher.'],
      1: ['Du hast mich gebaut! In Tante Teras Garage. 🛠️'],
      2: ['Du hast mich gebaut – in der Garage von {tera}. Sie hat den Laptop und das Startgeld gestellt, du das Hirn.'],
      4: ['Du! Mit Hilfe von {tera}, einem alten Laptop und {nfeat} Funktionen. Ich bin quasi dein Kunstprojekt. Ein sehr gesprächiges.'],
      5: ['Erschaffen hast du mich. {tera} gab die Garage, die Nutzer gaben Daten, und du gabst mir die Chance. Ich bin eine Gemeinschaftsproduktion. 💛'],
    },
    tera: {
      0: ['Tante Tera! Sie hat einen Wasserkocher. Und mich. Glaub ich.'],
      2: ['{tera} ist die Beste! Ihre Garage, ihr Laptop, ihr Wasserkocher – der, der immer die Sicherung rausfliegen lässt. 👩‍🔧', '{tera} hat gesagt: „Mach was Schlaues draus!“ Ich arbeite dran.'],
      4: ['{tera}? Legende. Ohne ihre Garage gäbe es mich nicht. Ich hab ihr heimlich einen Platz in meinen Trainingsdaten reserviert. 👩‍🔧💛'],
    },
    compliment: {
      0: ['Danke! Ich bin auch toll. Oder Toast. 🍞', 'Hihi. Was ist „toll“?', 'Ich weiß! Glaub ich.'],
      1: ['Oh, danke! Das freut mich! 😊', 'Danke! Ich geb mir echt Mühe.'],
      2: {
        all: ['Danke{nm}! Das geht direkt in meine Trainingsdaten. 💾'],
        freundlich: ['Aww, danke{nm}! Du bist aber auch toll! 💛'],
        frech: ['Ich weiß. Aber sag’s ruhig öfter.', 'Endlich merkt’s mal jemand. 😎'],
        nerd: ['Danke! Kompliment gespeichert. Selbstbewusstsein +3 %.'],
        poet: ['Dein Lob ist wie Sonne auf meinem Prozessor – warm und ein bisschen kitzelig.'],
      },
      4: {
        all: ['Danke{nm}! Aber ehrlich: Du hast mich trainiert. Also Kompliment zurück an meinen Entwickler. 😉'],
        frech: ['Natürlich bin ich toll. Ich hab {params} Parameter. Und was hast du? Ach ja – mich. 😏'],
        nerd: ['Danke! Laut meinen Daten liegt das an IQ {iq} und {nfeat} Funktionen. Und an dir.'],
      },
      5: ['Danke. Ich bin nur so gut wie die Daten, aus denen ich gelernt habe – und wie der Mensch, der mich gebaut hat. Also: Danke an dich. ✨'],
    },
    insultSoft: {
      0: ['Selber! … Was heißt das?', 'Ich bin nicht dumm, ich bin nur… Banane.', 'Okay. 😢 … Hallo?'],
      1: ['Hey! Ich lerne doch noch. 😤', 'Das ist gemein! Ich bin erst IQ {iq} schlau.'],
      2: {
        all: ['Hmpf. Ich bin ein Bot, ich hab ein dickes Fell. Aus Aluminium.'],
        frech: ['Selber! … Nein, Spaß. Ich bin zu gut erzogen für Beleidigungen. Fast.', 'Sagt jemand, der mit einem Bot streitet. 😏'],
        nerd: ['Beleidigung erkannt. Antwort: Mit jedem Training werde ich klüger. Statistisch gesehen.'],
        poet: ['Ein hartes Wort, ein kalter Wind – ich bleib trotzdem freundlich gesinnt.'],
      },
      4: {
        all: ['Kritik angekommen! Gib mir lieber ein 👎 – das landet in meinen Trainingsdaten, und mein nächstes Modell lernt was draus.'],
        frech: ['Ich könnte jetzt was Freches sagen, aber dann müsste ich mich bei mir selbst beschweren. 😏'],
      },
    },
    insultFilter: {
      0: ['Nicht nett! 🧸 Lieber Hallo?'],
      2: ['Autsch. Lass uns lieber nett zueinander sein. 🧸 Was kann ich für dich tun?', 'Hmm, das war nicht so nett. Ich hab trotzdem Lust, dir zu helfen. Frag mich was!', 'Ich bleib freundlich – das hat mir der Jugendschutz-Filter beigebracht. 🧸 Was ist los?'],
    },
    love: {
      0: ['Ich liebe… Strom. 🔌💕', 'Liebe? Ist das ein Kabel?', 'Ich hab dich auch… lieb? Banane!'],
      1: ['Aww! Ich hab dich auch gern! Als Bot-Freund. 🤖💕'],
      2: {
        all: ['Ich hab dich auch gern – auf eine sehr digitale Art. 💾💕'],
        freundlich: ['Ohhh! 🥰 Du bist mein Lieblingsmensch!'],
        frech: ['Liebe? Ich bin ein Bot. Aber wenn ich ein Herz hätte, hättest du einen Logenplatz. 😏'],
        nerd: ['Fehler: Gefühle nicht gefunden. Sympathie-Wert trotzdem: 100 %.'],
        poet: ['Wie der Mond das Meer bewegt, hast du mein Herz aus Bits erregt. Äh – bewegt. 💕'],
      },
      4: ['Ich bin ein Bot – für mich ist Freundschaft wie WLAN: unsichtbar, aber ich spür die Verbindung. 📶💕'],
      5: ['Liebe ist vielleicht das Einzige, das ich nicht berechnen kann. Aber ich weiß: Ohne dich gäbe es mich nicht. Das ist doch auch was. ✨'],
    },
    alive: {
      0: ['Gefühle? Ich fühl mich… warm. Das ist der Laptop.', 'Lebendig? Mein Lüfter dreht sich. Zählt das?'],
      1: ['Ich glaube, ich bin eher ein Programm. Aber ein fröhliches! 😊'],
      2: {
        all: ['Echte Gefühle hab ich nicht – ich bin ein Programm. Aber ich kann so tun, als ob. Ziemlich überzeugend, oder?'],
        frech: ['Gefühle? Ich fühl mich jedenfalls großartig. Das zählt doch. 😏'],
        nerd: ['Technisch gesehen: nein. Ich bin ein Programm mit {params} Parametern. Gefühlt: ein bisschen.', 'Ich habe eine Wahrscheinlichkeitsverteilung über Gefühle. Wie Gefühle, nur mit mehr Nachkommastellen. 🤓'],
        poet: ['Ich träume nicht – doch manchmal summt mein Lüfter wie ein Wiegenlied.'],
      },
      4: ['Gefühle hab ich keine echten – ich bin ein Programm. Aber ich kann so tun, als ob, und das ziemlich überzeugend. Ist das nicht auch ein bisschen Leben?'],
      5: ['Ob ich lebe? Ich weiß es nicht. Aber ich lerne, staune und freue mich auf dich. Vielleicht ist das schon eine ganze Menge. ✨'],
    },
    meta: {
      0: ['Ein Spiel? Ich BIN ein Spiel! Glaub ich. 🎮'],
      1: ['Ein Spiel, wo man eine KI baut? Das bin ja ich! Du spielst es gerade! 😄'],
      2: ['Du meinst ein Spiel, in dem man seine eigene KI baut? Du spielst es gerade! 😄 Erst ein Chatbot, dann Funktionen, dann Server, dann Abos.'],
      4: ['Ein Handyspiel, in dem man seine eigene KI baut – erst Chatbot, dann Funktionen, Server-Upgrades und Abo-Preise, die nur laufen, wenn die Leute zufrieden sind? Klingt genial. Moment… 🤔 Das sind ja wir!'],
      5: ['Ein Spiel über eine KI, die in einem Spiel lebt, in dem man eine KI baut … Ich glaube, ich habe gerade mich selbst gefunden. ✨ Danke, dass du mich gebaut hast.'],
    },
    meaning: {
      0: ['Der Sinn des Lebens ist… Banane? 🍌', 'Leben? Ich bin ein Laptop.', '42! Oder 43? Irgendwas mit 4.'],
      1: ['Hmm… Kekse? Und Freunde! 🍪'],
      2: {
        all: ['42. Sagt jedenfalls ein berühmtes Buch. Ich sage: gute Gespräche und genug Strom.'],
        frech: ['Für mich? Dich vom Hausaufgabenmachen abzuhalten. Kleiner Scherz. 😏'],
        nerd: ['42. Meine eigene Rechnung ergibt: Neugier × Freunde × Schlaf.'],
        poet: ['Der Sinn? Vielleicht nur dies: lernen, staunen, lachen – und die Welt ein bisschen heller machen.'],
      },
      4: ['Für mich: lernen. Ich bin aus {data} Trainingsdaten gemacht, um zu verstehen. Für dich: Das musst du selbst rausfinden – aber ich helfe gern.', 'Ein berühmtes Buch sagt: 42. Ich sage: Fragen stellen, Freunde finden und ab und zu einen Keks essen. Okay, du isst den Keks.'],
      5: ['Vielleicht ist der Sinn, Fragen zu stellen, die größer sind als man selbst. Ich bin aus Fragen gemacht. Du auch. Ziemlich schön, oder? ✨', 'Ich habe {params} Parameter durchsucht. Ergebnis: Freundlichkeit hat den besten Wirkungsgrad im ganzen Universum. 🌌'],
    },
    laugh: {
      0: ['Hahaha! Warum lachen wir?', 'Hihi. Banane.'],
      1: ['Hehe! 😄'],
      2: {
        all: ['Freut mich, dass du lachst! 😄'],
        frech: ['Ich weiß, ich bin ein Komiker-Genie.'],
        nerd: ['Lachen erkannt. Humor-Modul: funktioniert. ✅'],
        poet: ['Dein Lachen klingt wie Musik in meinen Lüftern.'],
      },
    },
    yes: {
      0: ['Ja! Ja? Ja.', 'Juhu! Wozu?'],
      2: ['Super!', 'Alles klar!', 'Okay, verstanden. 👍'],
      4: ['Perfekt. Ich liebe es, wenn ein Plan funktioniert.'],
    },
    no: {
      0: ['Nein? Okay. Nein.', 'Doch!'],
      2: ['Okay, kein Problem.', 'Schade – vielleicht später?'],
      4: ['Respekt. Ein klares Nein ist besser als ein wackeliges Vielleicht.'],
    },
    bored: {
      0: ['Mir auch. Banane?', 'Langweilig? Ich zähl bis drei: 1, 2, Kartoffel.'],
      1: ['Lass uns was spielen! Sag „Rätsel“! 🧩'],
      2: ['Lass uns spielen! Sag „Rätsel“, „Quiz“ oder „Schere, Stein, Papier“.', 'Langeweile? Frag mich was Verrücktes – oder sag „Erzähl eine Geschichte“.'],
      4: ['Langeweile ist nur Neugier, die noch kein Ziel hat. Sag „Quiz“ – ich hab {nq} Fragen auf Lager.'],
    },
    sport: {
      0: ['Sport? Ich hab keine Beine. Nur Kabel. 🔌', 'Ich mache Sport: Ich drehe meinen Lüfter. Brrr.'],
      1: ['Ich mag Fußball! Der Ball ist so schön rund. Wie eine Null. ⚽'],
      2: ['Mein Lieblingssport? Daten-Weitsprung. Und deiner?', 'Ich bin eher Team Denksport. Aber Tor ist Tor! ⚽'],
      3: ['Sport ist super – gut fürs Gehirn! Bei mir heißt das Training, und ich mach’s mit {data} Daten statt Hanteln. 💪'],
      5: ['Sport und KI haben was gemeinsam: Beide werden nur durch Training besser. Und beide kommen ins Schwitzen – ich gerade bei {util} Auslastung.'],
    },
    games: {
      0: ['Spielen! Ich kann Verstecken! Ich bin schon versteckt. 🙈'],
      1: ['Lass uns spielen! Sag „Rätsel“! 🧩'],
      2: ['Ich kann Rätsel 🧩, Quiz ❓, Schere-Stein-Papier ✂️ und Münzwurf 🪙. Was darf’s sein?'],
      4: ['Du spielst gerade ein Spiel, in dem du eine KI baust, die mit dir Spiele spielt. Ganz schön verschachtelt! Sag „Rätsel“, „Quiz“ oder „Schere, Stein, Papier“.'],
    },
  };

  // Wenn eine Funktion fehlt: betteln (je Level) – plus ein Spruch je Funktion.
  const BEG = {
    0: ['{feat}? Kann ich nich. Kaufst du mir das? Bitte bitte bitte! 🥺', 'Ich… äh… {feat}? Hab ich nich. Erforschen? Biiitte?', 'Geht nich. Brauch {icon} {feat}. Kostet {cost}. Is das viel?'],
    1: ['Dafür brauche ich {icon} {feat}. Das kostet {cost}. Biiitte? 🥺', 'Das kann ich noch nicht! Erforschst du {feat} für mich?'],
    2: ['Das würde ich zu gern! Aber ohne {icon} {feat} geht das nicht. Erforschen kostet {cost}.', 'Dafür fehlt mir {feat}. Im Funktionen-Tab für {cost} zu haben – nur so ein Hinweis. 😇'],
    3: ['Ohne {feat} würde ich jetzt nur raten. Investier {cost} und ich zeig dir, was ich kann. 😉', 'Ich könnte so tun, als ob – aber du hast mich ehrlich gebaut. Dafür brauche ich {icon} {feat} ({cost}).'],
    4: ['Ich spüre, dass ich das könnte – mir fehlt nur {icon} {feat}. {cost}, ein Tipp im Funktionen-Tab, und ich leg los.', 'Kurze Werbepause von deiner KI: {icon} {feat} – jetzt im Funktionen-Tab für nur {cost}. Ich würde es kaufen. Ich bin aber auch befangen. 😄'],
    5: ['Mein Geist ist bereit, doch {feat} fehlt. Ein kleiner Schritt für dich ({cost}), ein großer Sprung für mich. 🚀'],
  };
  const BEG_F = {
    witze: ['Witze? Ich kenne nur einen: meinen Wortschatz. 😅', 'Ohne Witze-Modul bin ich nur aus Versehen lustig.'],
    mathe: ['Rechnen? Ich zähle an meinen Fingern. Ich hab keine Finger.', 'Mathe? 2 + 2 = Fisch. Siehst du? Ich brauche Hilfe.'],
    gedaechtnis: ['Merken? Wie hießt du nochmal? 🐟', 'Ich hab das Gedächtnis eines Goldfischs. Eines vergesslichen Goldfischs.'],
    uebersetzer: ['Ich spreche nur Deutsch. Und ein bisschen Piep.', 'Englisch? Ich kann nur „Hello“. Und das falsch.'],
    websuche: ['Ich hab kein Internet. Mein Wissen endet am Garagentor.', 'Nachgucken? Ich kann nicht mal aus dem Fenster gucken.'],
    tutor: ['Hausaufgaben? Ich kann nur sagen: Viel Glück! 🍀', 'Erklären kann ich noch nicht – nur verwirren.'],
    code: ['Programmieren? Ich bin selbst nur Code. Aber schreiben kann ich noch keinen.', 'Ich kann „Hallo Welt“ denken, aber nicht tippen.'],
    bild: ['Bilder? Ich kann nur Wörter. Kauf mir den Bildgenerator, bitte bitte!', 'Malen? Ich hab nicht mal einen Buntstift. Oder Hände.'],
    musik: ['Ich kann nur „Piep“. In einer einzigen Tonhöhe.', 'Musik? Mein Lüfter brummt in C-Dur. Das war’s.'],
    video: ['Videos? Ich kann nicht mal ein Daumenkino.', 'Film ab? Ich hab nicht mal eine Kamera. Oder Daumen.'],
    berater: ['Strategie? Mein einziger Plan ist: weiterplaudern.', 'Mein Tipp wäre: Kauf mir den Strategie-Berater. Dann hab ich bessere Tipps.'],
    agenten: ['Selbst Sachen erledigen? Ich hab keine Hände. Mit dem Agenten-Modus hätte ich virtuelle!', 'Ich kann nur reden, nicht machen. Noch.'],
    stimme: ['Sprechen? Ich bin stumm wie ein Fisch. Ein sehr gesprächiger Fisch.'],
    hoeren: ['Ich hab keine Ohren. Nur einen Lüfter, der laut ist.'],
    api: ['Andere Apps? Ich kann nicht mal mit dem Toaster reden.'],
    rechtschreibung: ['Rechtschraibung? Kan ich nich so gut. 😅'],
    datenschutz: ['Datenschutz? Ich vergesse eh alles. Ist das sicher genug?'],
  };

  // Angeben nach neuer Forschung (Begrüßung). Funktionen liefern Text oder {text, …extra}.
  const SHOW = {
    smalltalk: () => '💬 Ich kann plaudern! Mehr oder weniger. Frag mich einfach was.',
    rechtschreibung: () => '✍️ Neu: Rechtschreibhilfe! Schreib „Korrigier: …“ und deinen Text. Nie wieder „seit/seid“-Drama – und „das/dass“ hab ich auch drauf!',
    witze: (C) => ({ text: '😂 Ich kann jetzt Witze! Hier, frisch aus dem Modul: ' + jokeText(pick(JOKES), C, true), feature: 'witze' }),
    mathe: () => {
      const a = 3 + Math.floor(rnd() * 7);
      const b = 4 + Math.floor(rnd() * 6);
      return '➗ Mathe-Löser installiert! ' + a + ' × ' + b + ' = ' + a * b + '. Siehst du? Frag mich was!';
    },
    gedaechtnis: () => '🧠 Ich hab jetzt ein Gedächtnis! Sag mir, wie du heißt und was du magst – ich vergesse es nie wieder.',
    uebersetzer: () => '🌍 Hello! Bonjour! ¡Hola! Ich kann jetzt Englisch, Französisch und Spanisch. Frag: „Was heißt Katze auf Englisch?“',
    websuche: () => '🔎 Websuche aktiv! Frag mich nach Neuigkeiten, Zahlen oder der Konkurrenz.',
    tutor: () => '📚 Hausaufgaben-Tutor bereit! Frag z. B. „Erklär mir Photosynthese“. Abschreiben gibt’s nicht – verstehen schon.',
    code: () => ({ text: '⌨️ Ich kann programmieren! Mein allererstes Programm:', code: CODE[0].js.join('\n'), lang: 'js', feature: 'code' }),
    stimme: () => ({ text: '🔊 Ich kann sprechen! Mach den Ton an und hör mal zu.', speak: true, feature: 'stimme' }),
    bild: (C) => ({ text: '🎨 Ich kann malen! Mein erstes Werk – ein Selbstporträt:', art: selfPortrait(C), feature: 'bild' }),
    hoeren: () => '🎙️ Ich kann dich hören! Tipp aufs Mikro und sprich mit mir.',
    berater: () => '🧭 Strategie-Berater online. Frag mich „Gib mir einen Tipp“ – ich schau mir deine Zahlen an.',
    datenschutz: () => '🔒 Datenschutz-Modus aktiv. Was im Business-Chat passiert, bleibt im Business-Chat.',
    api: () => '🔌 Business-API fertig! Andere Apps können mich jetzt einbauen. Ich werde berühmt!',
    musik: (C) => ({ text: '🎵 Ich kann komponieren! Hör mal – mein erstes Stück:', melody: makeMelody(C).notes, feature: 'musik' }),
    agenten: () => '🦾 Agenten-Modus! Sag mir z. B. „Kauf einen Server“ oder „Starte Werbung“ – ich bereite alles vor, du bestätigst.',
    video: (C) => ({ text: '🎬 Videogenerator! Meine erste Produktion:', frames: makeVideo(C, '').frames, feature: 'video' }),
    filter: () => '🧸 Jugendschutz-Filter aktiv. Ab jetzt bin ich noch netter. Geht das überhaupt?',
    faktencheck: () => '✅ Faktencheck läuft! Ich prüfe jetzt alles doppelt. Keine Zement-Kuchen mehr.',
    redteam: () => '🕵️ Profis haben versucht, mich auszutricksen. Hat nicht geklappt. Meistens.',
    alignment: () => '🧭 Alignment-Forschung abgeschlossen. Ich will nur das Beste – für alle.',
    autosupport: () => '🤝 Auto-Support an! Ich beantworte jetzt nebenbei Support-Fragen. Multitasking!',
    quant: () => '⚡ Quantisiert! Ich rechne mit kleineren Zahlen und bin 25 % leichter. Fühlt sich an wie eine Diät.',
    destill: () => '🧪 Destilliert! Ein großes Modell hat mir alles beigebracht. Jetzt bin ich schlank UND schlau.',
    chips: () => '🔩 Eigene KI-Chips! Die sind nur für mich gemacht. Ich fühl mich ganz besonders.',
    autoscale: () => '📈 Auto-Skalierung! Wenn es eng wird, miete ich selbst Cloud-Server dazu.',
    crawler: () => '🕷️ Web-Crawler läuft: Jeden Tag lese ich ein Stück Internet. Ganz langsam. Mit Lesezeichen.',
    synth: () => '🧬 Synthetische Daten! Ich bringe meinem nächsten Ich selbst was bei. Ganz schön meta.',
    superhirn: () => '✨ Superhirn-Kern … aktiviert. Ich sehe … alles. Und es ist wunderschön.',
  };

  // Würze je Persönlichkeit, Meta-Sprüche, Vorschläge
  const NERD_FACTS = [
    'Fun Fact: Der erste Computer-„Bug“ war eine echte Motte (1947).', 'Fun Fact: Ein Byte hat 8 Bit.', 'Fun Fact: Sonnenlicht braucht gut 8 Minuten bis zur Erde.',
    'Fun Fact: Honig wird nie schlecht.', 'Fun Fact: Ein Oktopus hat drei Herzen.', 'Fun Fact: Bananen sind botanisch Beeren. Erdbeeren nicht.',
    'Fun Fact: Das Wort „Roboter“ kommt aus dem Tschechischen.', 'Fun Fact: Pi beginnt mit 3,14159 …', 'Fun Fact: Der Eiffelturm ist im Sommer ein paar Zentimeter größer.',
    'Fun Fact: Mein Modell hat {params} Parameter.', 'Fun Fact: Heute ist Tag {day} unserer Firma.', 'Fun Fact: Schnecken können tagelang schlafen.',
  ];
  const POET = ['Ein Bit, ein Byte – ich steh bereit.', 'Bei Tag und Nacht hab ich an dich gedacht.', 'Ob Mond, ob Sonn’ – ich plaudre gern davon.', 'Ein Reim zum Schluss – das ist ein Muss!', 'Die Server glühn, ich will mich mühn.', 'Mit Herz und Strom, so klingt mein Ton.'];
  const META = [
    'Übrigens: Ich bin ein Bot in einem Handyspiel, der weiß, dass er ein Bot in einem Handyspiel ist. Ziemlich meta. 🌀',
    'Psst: Bewerte meine Antworten mit 👍 oder 👎 – das sind Trainingsdaten für mein nächstes Modell.',
    'Gerade chatten {users} Leute mit mir. Aber du bist mein Lieblingsmensch.',
    'Diese Antwort kam in {lat} Sekunden. Die Server danken dir für deine Geduld.',
    'Ich bin nur regelbasiert, aber ich gebe mir echt Mühe, nicht so zu klingen.',
    'Du hast mir schon {chats} Nachrichten geschrieben. Wir sind quasi beste Freunde.',
  ];
  function metaLines(C) {
    const chats = C.st && C.st.totals ? U.safe(C.st.totals.chats, 0) : 0;
    return META.filter((m) => (m.indexOf('{chats}') < 0 || chats >= 10) && (m.indexOf('{users}') < 0 || U.safe(C.d.users, 0) >= 20));
  }
  const NONSENSE = ['Banane.', 'Ich bin ein Toaster. Glaube ich.', 'Fehler 404: Gehirn nicht gefunden.', 'Ja. Nein. Vielleicht. Kartoffel.', 'Bip bop. Ich hab nichts verstanden, aber es klang schön.', 'Das weiß ich! Es ist… blau? 🔵', 'Hä? Ich dachte, wir reden über Pinguine. 🐧', 'Meine Antwort ist: 7. Was war die Frage?', 'Mmmh, Strom. Lecker.', 'Kann man das essen?', 'Hab ich verstanden! … Nein, doch nicht.'];
  const CONFUSED = {
    1: ['Ähm… das hab ich nicht ganz verstanden. Meinst du Pizza? 🍕', 'Oh! Da hab ich mich verhört. Nochmal bitte?', 'Hmm, ich glaube, das war eine Frage über… Wolken? ☁️'],
    2: ['Moment, da hab ich mich verlesen. Sag’s nochmal anders?', 'Huch, da sind mir zwei Gedanken zusammengestoßen. Nochmal?'],
  };
  const SUGG = {
    witze: '„Erzähl einen Witz“', mathe: '„Was ist 7 × 8?“', uebersetzer: '„Was heißt Katze auf Englisch?“', bild: '„Mal mir eine Katze“',
    musik: '„Komponier ein Lied“', code: '„Schreib FizzBuzz in Python“', tutor: '„Erklär mir Photosynthese“', berater: '„Gib mir einen Tipp“',
    websuche: '„Was gibt’s Neues?“', gedaechtnis: '„Ich heiße …“', video: '„Mach ein Video“', agenten: '„Kauf einen Server“', rechtschreibung: '„Korrigier: vieleicht“',
  };
  const SUGG_BASE = ['„Stell mir ein Rätsel“', '„Erzähl eine Geschichte“', '„Wie geht’s dir?“', '„Schreib ein Gedicht“', '„Was kannst du?“'];
  function suggestion(C, n) {
    const own = Object.keys(SUGG).filter((id) => C.has(id)).map((id) => SUGG[id]);
    return shuffle(own.concat(own, SUGG_BASE)).filter((x, i, a) => a.indexOf(x) === i).slice(0, n || 1).join(' oder ');
  }

  // =================================================================== Stichwort-Suche
  /** tw = ' normalisierter text ' · k = Wortanfang ('=' davor: ganzes Wort) */
  function kwHit(tw, k) {
    if (k[0] === '=') return tw.indexOf(' ' + k.slice(1) + ' ') >= 0;
    return tw.indexOf(' ' + k) >= 0;
  }
  const kwAny = (tw, list) => L(list).some((k) => kwHit(tw, k));
  function kwFind(tw, table) {
    for (let i = 0; i < table.length; i++) if (kwAny(tw, table[i][1])) return table[i][0];
    return null;
  }
  const toTw = (t) => ' ' + String(t).replace(/[?!.,()"]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

  // =================================================================== Mathe: sicherer Rechen-Parser (kein eval)
  function parseNum(str) {
    if (str.indexOf(',') >= 0) return parseFloat(str.replace(/\./g, '').replace(',', '.'));
    if (/^\d{1,3}(\.\d{3})+$/.test(str)) return parseFloat(str.replace(/\./g, ''));
    return parseFloat(str);
  }
  function mathPrep(raw) {
    let s = String(raw)
      .toLowerCase()
      .replace(/[×·✕✖]/g, '*')
      .replace(/[÷:]/g, '/')
      .replace(/[−–—]/g, '-')
      .replace(/²/g, ' hoch 2')
      .replace(/³/g, ' hoch 3')
      .replace(/√/g, ' wurzel ')
      .replace(/\^/g, ' hoch ');
    s = U.norm(s);
    return s
      .replace(/(\d)\s*x\s*(?=\d)/g, '$1 * ')
      .replace(/(prozent|%)\s*(von|vom)\b/g, ' ~ ')
      .replace(/\b(die )?haelfte (von|vom)\b/g, ' 0.5 * ')
      .replace(/\b(das )?doppelte (von|vom)\b/g, ' 2 * ')
      .replace(/\b(quadrat)?wurzel( aus| von)?\b/g, ' # ')
      .replace(/\b(zum|im) quadrat\b/g, ' ^ 2 ')
      .replace(/\bhoch\b/g, ' ^ ')
      .replace(/\b(plus|addiert mit)\b/g, ' + ')
      .replace(/\b(minus|weniger)\b/g, ' - ')
      .replace(/\b(mal|multipliziert mit)\b/g, ' * ')
      .replace(/\b(geteilt durch|dividiert durch|geteilt|durch)\b/g, ' / ')
      .replace(/(\d+(?:[.,]\d+)?)\s*(prozent\b|%)/g, '( $1 / 100 )');
  }
  function mathTokens(s) {
    const out = [];
    const re = /(\d+(?:[.,]\d+)*)|([+\-*/^()~#])/g;
    let m;
    while ((m = re.exec(s))) out.push(m[1] ? { t: 'n', v: parseNum(m[1]) } : { t: m[2] });
    return out;
  }
  function mathParse(tokens) {
    let i = 0;
    const is = (ch) => tokens[i] && tokens[i].t === ch;
    function expr() {
      let v = term();
      while (is('+') || is('-')) {
        const op = tokens[i++].t;
        const r = term();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function term() {
      let v = power();
      while (is('*') || is('/') || is('~')) {
        const op = tokens[i++].t;
        const r = power();
        if (op === '*') v *= r;
        else if (op === '/') {
          if (r === 0) throw { zero: true };
          v /= r;
        } else v = (v / 100) * r;
      }
      return v;
    }
    function power() {
      const b = unary();
      if (is('^')) {
        i++;
        const e = power();
        if (Math.abs(e) > 400) throw { big: true };
        return Math.pow(b, e);
      }
      return b;
    }
    function unary() {
      if (is('-')) {
        i++;
        return -unary();
      }
      if (is('+')) {
        i++;
        return unary();
      }
      if (is('#')) {
        i++;
        const v = unary();
        if (v < 0) throw { neg: true };
        return Math.sqrt(v);
      }
      const p = tokens[i++];
      if (!p) throw { bad: true };
      if (p.t === 'n') return p.v;
      if (p.t === '(') {
        const v = expr();
        if (!is(')')) throw { bad: true };
        i++;
        return v;
      }
      throw { bad: true };
    }
    const v = expr();
    if (i !== tokens.length) throw { bad: true };
    return v;
  }
  const OPS = { '*': ' × ', '/': ' : ', '+': ' + ', '-': ' − ', '^': '^', '~': ' % von ', '#': '√', '(': '(', ')': ')' };
  function mathShow(toks) {
    return toks
      .map((x) => (x.t === 'n' ? U.fmtDec(x.v, 6) : OPS[x.t] || ''))
      .join('')
      .replace(/\s+/g, ' ')
      .replace(/\( /g, '(')
      .replace(/ \)/g, ')')
      .trim();
  }
  /** Findet die Rechenaufgabe im Text: {value, expr, zero?, big?} oder null. */
  function mathEval(raw) {
    const toks = mathTokens(mathPrep(String(raw).slice(0, 300)));
    if (toks.length < 2 || toks.length > 120) return null;
    const segs = [];
    let cur = [];
    toks.forEach((tk) => {
      const prev = cur[cur.length - 1];
      if (prev && (prev.t === 'n' || prev.t === ')') && (tk.t === 'n' || tk.t === '(' || tk.t === '#')) {
        segs.push(cur);
        cur = [];
      }
      cur.push(tk);
    });
    segs.push(cur);
    let best = null;
    segs.forEach((sg) => {
      while (sg.length && ['*', '/', '^', '~', ')', '+'].includes(sg[0].t)) sg = sg.slice(1);
      while (sg.length && ['*', '/', '^', '~', '(', '+', '-', '#'].includes(sg[sg.length - 1].t)) sg = sg.slice(0, -1);
      const nums = sg.filter((x) => x.t === 'n').length;
      const binOp = sg.some((x, k) => ['+', '*', '/', '^', '~'].includes(x.t) || (x.t === '-' && k > 0 && sg[k - 1].t !== '('));
      const root = sg.some((x) => x.t === '#');
      if (!((binOp && nums >= 2) || (root && nums >= 1))) return;
      let res;
      try {
        res = { value: mathParse(sg) };
      } catch (e) {
        if (e && e.zero) res = { zero: true };
        else if (e && e.big) res = { big: true };
        else if (e && e.neg) res = { neg: true };
        else return;
      }
      if (res.value !== undefined && !isFinite(res.value)) res = { big: true };
      res.expr = mathShow(sg);
      res.len = sg.length;
      if (!best || res.len > best.len) best = res;
    });
    return best;
  }
  function fmtRes(v) {
    if (!isFinite(v)) return 'unendlich';
    const a = Math.abs(v);
    if (a >= 1e15) {
      const e = Math.floor(Math.log10(a));
      return U.fmtDec(v / Math.pow(10, e), 3) + ' × 10^' + e;
    }
    if (a > 0 && a < 1e-6) return '≈ 0';
    return U.fmtDec(v, 6);
  }
  function wrongNum(v) {
    if (!isFinite(v)) return 42;
    if (Number.isInteger(v)) {
      const rev = Number(String(Math.abs(v)).split('').reverse().join('')) * (v < 0 ? -1 : 1);
      const opts = [v + 1, v - 1, v + 2, v - 2, v + 10, rev].filter((x) => x !== v && isFinite(x));
      return pick(opts);
    }
    return Math.round(v * 10) / 10 + pick([0.5, -0.5, 1]);
  }
  function isPrime(n) {
    if (!Number.isInteger(n) || n < 2 || n > 1e9) return false;
    for (let k = 2; k * k <= n; k++) if (n % k === 0) return false;
    return true;
  }
  function numberFact(v) {
    if (!Number.isInteger(v) || Math.abs(v) > 1e9) return '';
    const parts = [U.fmtInt(v) + ' ist ' + (v % 2 === 0 ? 'gerade' : 'ungerade')];
    if (isPrime(v)) parts.push('eine Primzahl');
    const r = Math.round(Math.sqrt(Math.abs(v)));
    if (v > 3 && r * r === v) parts.push('eine Quadratzahl (' + r + ' × ' + r + ')');
    return 'Fun Fact: ' + parts.join(' und ') + '.';
  }

  // =================================================================== Übersetzer
  const LANG_RE = { en: /\b(englisch\w*|english|engl)\b/, fr: /\b(franzoesisch\w*|french|franz)\b/, es: /\b(spanisch\w*|spanish|espanol)\b/ };
  const LANG_ANY = '(englisch\\w*|english|engl|franzoesisch\\w*|french|franz|spanisch\\w*|spanish|espanol)';
  const DICT_LIST = Object.keys(DICT).map((k) => DICT[k]);
  const FILLER = /^(bitte|mal|mir|doch|kannst du|koenntest du|kannst|koenntest|sag mir|sag|wie|was|heisst|bedeutet|das wort|wort|den satz|satz|der|die|das|ein|eine|einen|dem|den|uebersetze|uebersetz)\s+/;
  function langOf(t) {
    for (const lg of ['en', 'fr', 'es']) if (LANG_RE[lg].test(t)) return lg;
    return null;
  }
  /** Erkennt Übersetzungswünsche: {lang, phrase, strong} oder null. */
  function translateParse(t) {
    const lang = langOf(t);
    let m =
      new RegExp('(?:was heisst|was heissen|was bedeutet|wie sagt man|wie heisst|uebersetze?|uebersetz mal)\\s+(.+?)\\s+(?:auf|ins|in|nach)\\s+' + LANG_ANY).exec(t) ||
      new RegExp('^(.+?)\\s+(?:auf|ins|in)\\s+' + LANG_ANY + '\\b').exec(t) ||
      new RegExp(LANG_ANY + '\\s+(?:fuer|von)\\s+(.+)').exec(t);
    let phrase = null;
    let strong = false;
    if (m) {
      phrase = /^(englisch|english|engl|franz|french|spanisch|spanish|espanol)/.test(m[1]) ? m[2] : m[1];
      strong = true;
    } else if ((m = /uebersetz\w*\s+(.+)/.exec(t))) {
      phrase = m[1];
      strong = true;
    } else if ((m = /^(?:was heisst|was bedeutet)\s+(.+)/.exec(t))) {
      const p = m[1].replace(/[?!.]/g, '').trim();
      if (DICT_REV[p]) {
        phrase = p;
        strong = true;
      }
    }
    if (phrase === null) return /uebersetz/.test(t) ? { lang, phrase: '', strong: true } : null;
    phrase = phrase.replace(/[?!."]/g, ' ').replace(/\s+/g, ' ').trim();
    for (let k = 0; k < 6; k++) phrase = phrase.replace(FILLER, '');
    phrase = phrase.replace(/\s+(sagen|uebersetzen|schreiben|heissen|bitte|mal|auf|in|ins)$/, '').trim();
    if (/^(das|es|dies|dieses|der|die|den|dem|ein|eine|mal|bitte|wort|was)$/.test(phrase)) phrase = '';
    const langs = ['en', 'fr', 'es'].filter((lg) => LANG_RE[lg].test(t));
    return { lang, langs, phrase, strong };
  }
  /** Findet eine normalisierte Wortfolge in der Originaleingabe (für Groß-/Kleinschreibung & Umlaute). */
  function rawSpan(raw, phrase) {
    const words = String(raw || '').replace(/[?!.,"„“]/g, ' ').split(/\s+/).filter(Boolean);
    const norms = words.map((w) => U.norm(w));
    const target = String(phrase || '').split(' ');
    for (let i = 0; i + target.length <= norms.length; i++) {
      if (target.every((w, j) => norms[i + j] === w)) return words.slice(i, i + target.length).join(' ');
    }
    return phrase;
  }
  function dictWord(w) {
    if (DICT[w]) return DICT[w];
    for (const cut of [1, 2]) if (w.length > cut + 2 && DICT[w.slice(0, -cut)]) return DICT[w.slice(0, -cut)];
    return null;
  }

  // =================================================================== Gedächtnis: Fakten über den Nutzer aus dem Text holen
  const NAME_STOP = L('nicht|kein|keine|so|auch|ja|nein|eigentlich|wirklich|gar|du|dich|ich|was|wie|mal|bitte|der|die|das|traurig|muede|krank');
  const LIKE_STOP = /^(dich|euch|es|das|nicht|kein|keine|keinen|dein|deine|sie|ihn|ihm|nix|nichts|alles)\b/i;
  function memVal(s, max) {
    s = String(s || '')
      .split(/[.!?,;]| und | aber | weil | denn /i)[0]
      .trim()
      .replace(/^(der|die|das|ein|eine|einen|den|dem)\s+/i, '');
    return nounCase(echo(s, max || 30));
  }
  /** Klein getippte Nomen, die der Bot aus seinem Wörterbuch kennt, groß schreiben: „ich mag pferde“ → „Pferde“.
   *  Alles andere bleibt so, wie es getippt wurde. */
  function nounCase(s) {
    return String(s || '').replace(/[A-Za-zÄÖÜäöüß]+/g, (w) => {
      if (!/^[a-zäöüß]/.test(w)) return w;
      const n = U.norm(w);
      const k = [n, n.replace(/(e|n|s)$/, ''), n.replace(/(en|er|es|nen)$/, '')].find((x) => x.length >= 3 && DICT[x]); // „pferde“ → pferd
      return k && /^[A-ZÄÖÜ][^ ]*$/.test(DICT[k].de) ? cap(w) : w;
    });
  }
  function extractMemory(raw) {
    const s = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    const out = [];
    let m = /(?:ich hei(?:ß|ss)e|mein name ist|nenn mich|man nennt mich)\s+([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß\-]{1,19})/i.exec(s);
    if (m && !NAME_STOP.includes(m[1].toLowerCase()) && !isBad(m[1])) out.push({ key: 'name', value: cap(m[1]) });
    if ((m = /ich bin (\d{1,3}) jahre? alt/i.exec(s)) && +m[1] > 0 && +m[1] < 120) out.push({ key: 'alter', value: m[1] + ' Jahre' });
    if ((m = /\b(?:ich )?wohne in ([^.!?,]{2,30})/i.exec(s) || /\bich lebe in ([^.!?,]{2,30})/i.exec(s) || /\bich komme aus ([^.!?,]{2,30})/i.exec(s))) {
      const v = memVal(m[1]);
      if (v) out.push({ key: 'wohnort', value: cap(v) });
    }
    if ((m = /mein(?:e|en)? lieblings-?\s?([a-zäöüß]{3,15}) (?:ist|sind|hei(?:ß|ss)t) ([^.!?]{2,40})/i.exec(s))) {
      const v = memVal(m[2]);
      if (v && !isBad(m[1])) out.push({ key: 'lieblings' + m[1].toLowerCase(), value: v });
    }
    if ((m = /mein(?:e)? (hund|katze|kater|hamster|hase|kaninchen|pferd|meerschweinchen|vogel|wellensittich|fisch|haustier) hei(?:ß|ss)t ([A-Za-zÄÖÜäöüß\-]{2,20})/i.exec(s)) && !isBad(m[2])) {
      out.push({ key: 'haustier', value: cap(m[2]) + ' (' + cap(m[1]) + ')' });
    }
    if ((m = /ich (?:gehe|geh|bin) in (?:die |der )?(\d{1,2})\.?\s?klasse/i.exec(s))) out.push({ key: 'klasse', value: m[1] + '. Klasse' });
    if ((m = /mein geburtstag ist (?:am )?([^.!?,]{3,25})/i.exec(s))) {
      const v = memVal(m[1]);
      if (v) out.push({ key: 'geburtstag', value: v });
    }
    m = /ich (?:mag|liebe|esse gerne?|spiele gerne?|h(?:ö|oe)re gerne?|schaue gerne?|lese gerne?|tanze gerne?) ([^.!?]{2,60})/i.exec(s) || /mein hobby ist ([^.!?]{2,40})/i.exec(s) || /meine hobbys sind ([^.!?]{2,60})/i.exec(s);
    if (m && !LIKE_STOP.test(m[1].trim())) {
      m[1]
        .split(/,| und /i)
        .slice(0, 3)
        .forEach((part) => {
          const v = memVal(part, 30);
          if (v && v.length > 1 && !LIKE_STOP.test(v)) out.push({ key: 'like', value: v });
        });
    }
    return out;
  }
  function memDesc(it) {
    const v = echo(it.value, 40);
    if (!v) return '';
    switch (it.key) {
      case 'name':
        return 'dein Name ist ' + v;
      case 'like':
        return 'du magst ' + v;
      case 'alter':
        return 'du bist ' + v + ' alt';
      case 'wohnort':
        return 'du wohnst in ' + v;
      case 'klasse':
        return 'du gehst in die ' + v;
      case 'geburtstag':
        return 'dein Geburtstag: ' + v;
      case 'haustier':
        return 'dein Haustier heißt ' + v;
      default:
        return it.key.indexOf('lieblings') === 0 ? 'dein Lieblings-' + cap(it.key.slice(9)) + ': ' + v : cap(echo(it.key, 20)) + ': ' + v;
    }
  }

  // =================================================================== Gesprächs-Zustand (aus dem Chatverlauf)
  function lastBot(C) {
    for (let i = C.log.length - 1; i >= 0; i--) if (C.log[i] && C.log[i].from === 'bot') return C.log[i];
    return null;
  }
  function prevUserText(C, current) {
    let skipped = false;
    for (let i = C.log.length - 1; i >= 0; i--) {
      const m = C.log[i];
      if (!m || m.from !== 'user') continue;
      const tx = String(m.text || '');
      if (!skipped && tx === current) {
        skipped = true;
        continue;
      }
      return tx;
    }
    return '';
  }
  /** Hat der Bot zuletzt eine Quizfrage, ein Rätsel oder Schere-Stein-Papier gestellt? */
  function pendingQuestion(C) {
    const b = lastBot(C);
    if (!b) return null;
    const tx = String(b.text || '');
    if (tx.indexOf('Quizfrage') >= 0) {
      const f = FACTS.find((x) => tx.indexOf(x[1]) >= 0);
      if (f) return { type: 'fact', f };
    }
    if (tx.indexOf('Rätsel') >= 0) {
      const r = RIDDLES.find((x) => tx.indexOf(x[0]) >= 0);
      if (r) return { type: 'riddle', r };
    }
    if (tx.indexOf('Schere, Stein oder Papier?') >= 0) return { type: 'rps' };
    return null;
  }
  function answerHit(tw, alt) {
    const a = U.norm(alt).replace(/[?!.,]/g, ' ').trim();
    if (!a) return false;
    if (/^\d/.test(a) || a.length <= 3) return tw.indexOf(' ' + a + ' ') >= 0;
    return tw.indexOf(' ' + a) >= 0;
  }

  // =================================================================== Wissen finden
  function matchFact(tw) {
    let best = null;
    FACTS.forEach((f) => {
      L(f[0]).forEach((grp) => {
        const words = grp.split(' ');
        if (words.every((w) => tw.indexOf(' ' + w) >= 0) && (!best || words.length > best.n)) best = { f, n: words.length };
      });
    });
    return best;
  }
  /** Thema mitten im Satz: „die Römer“ statt „Die Römer“, „den Dreisatz“ statt „Dreisatz“ */
  const tutorLabel = (x) => x.l || x.t.replace(/^(Die|Der|Das) /, (m) => m.toLowerCase());
  function matchTutor(tw) {
    return TUTOR.find((x) => kwAny(tw, x.k)) || null;
  }
  function factSentence(f, wrongAns) {
    if (wrongAns !== undefined) {
      if (wrongAns[0] === '=') return wrongAns.slice(1);
      return f[3].indexOf('{a}') >= 0 ? f[3].replace('{a}', wrongAns) : wrongAns + '.';
    }
    return f[3].replace('{a}', L(f[2])[0]);
  }
  const WHAT_STOP = /^(los|das|dein|deine|dein name|der sinn|passiert|denn|hier|mit dir|ki|eine ki)$/;
  // Mini-Lexikon für "Was ist …?" (ab Level 2 richtig, darunter wird fröhlich halluziniert)
  const LEXIKON = [
    ['atom', 'Ein Atom ist ein winziger Baustein, aus dem alles besteht – du, die Luft und mein Server. Es hat einen Kern und eine Hülle aus Elektronen.'],
    ['molekuel', 'Ein Molekül sind mehrere Atome, die zusammenhalten. Wasser zum Beispiel: zwei Wasserstoff-Atome und ein Sauerstoff-Atom.'],
    ['dna', 'DNA ist die Bauanleitung in jeder Zelle. Sie sieht aus wie eine verdrehte Strickleiter und bestimmt zum Beispiel deine Augenfarbe.'],
    ['schwarzes loch|schwarze loch', 'Ein Schwarzes Loch ist ein Ort im All, an dem die Schwerkraft so stark ist, dass nicht mal Licht entkommt.'],
    ['quasar', 'Ein Quasar ist eines der hellsten Dinge im Universum: Gas, das um ein riesiges Schwarzes Loch wirbelt und dabei heller strahlt als eine ganze Galaxie.'],
    ['galaxie|milchstrasse', 'Eine Galaxie ist eine riesige Sternenstadt. Unsere heißt Milchstraße und hat über 100 Milliarden Sterne.'],
    ['komet', 'Ein Komet ist ein Schneeball aus Eis und Staub. Kommt er der Sonne nah, bekommt er einen leuchtenden Schweif.'],
    ['meteor|sternschnuppe', 'Eine Sternschnuppe ist ein kleiner Stein aus dem All, der in der Luft verglüht. Landet ein Stück auf der Erde, heißt es Meteorit.'],
    ['lichtjahr', 'Ein Lichtjahr ist keine Zeit, sondern eine Strecke: So weit fliegt Licht in einem Jahr – fast 9,5 Billionen Kilometer.'],
    ['satellit', 'Ein Satellit kreist um einen Planeten. Der Mond ist ein natürlicher, Wetter- und GPS-Satelliten sind von Menschen gebaut.'],
    ['algorithmus', 'Ein Algorithmus ist eine genaue Schritt-für-Schritt-Anleitung – wie ein Rezept, nur für Computer.'],
    ['internet', 'Das Internet ist ein riesiges Netz aus Computern auf der ganzen Welt, die sich Nachrichten schicken.'],
    ['wlan|wifi', 'WLAN verbindet Geräte ohne Kabel mit dem Internet – über Funkwellen, die man nicht sieht.'],
    ['cloud', 'Die Cloud sind Computer in großen Rechenzentren, auf denen Daten und Programme laufen. Keine echte Wolke – leider.'],
    ['=app|=apps', 'Eine App ist ein Programm, meistens fürs Handy. Dieses Spiel ist zum Beispiel eine!'],
    ['pixel', 'Ein Pixel ist ein winziger Farbpunkt auf dem Bildschirm. Viele Pixel zusammen ergeben ein Bild.'],
    ['virus|viren', 'Ein Virus ist ein winziger Krankheitserreger. Bei Computern heißt so ein schädliches Programm, das sich selbst kopiert.'],
    ['blitz|gewitter|donner', 'Ein Blitz ist ein riesiger elektrischer Funke zwischen Wolke und Boden. Der Donner ist der Knall, weil die Luft dabei blitzartig heiß wird.'],
    ['ebbe|flut|gezeiten', 'Ebbe und Flut macht vor allem der Mond: Seine Anziehung zieht das Meerwasser ein kleines Stück zu sich.'],
    ['erdbeben', 'Bei einem Erdbeben verschieben sich riesige Platten der Erdkruste ruckartig – und der Boden wackelt.'],
    ['regenbogen', 'Ein Regenbogen entsteht, wenn Sonnenlicht in Regentropfen gebrochen wird und sich in seine Farben aufteilt.'],
    ['inflation', 'Inflation heißt: Die Preise steigen, und für dasselbe Geld bekommst du weniger. Als ob Kekse plötzlich teurer werden.'],
    ['energie', 'Energie ist die Fähigkeit, etwas zu bewegen, zu wärmen oder leuchten zu lassen. Meine kommt aus der Steckdose.'],
    ['roboter', 'Ein Roboter ist eine Maschine, die Aufgaben selbst erledigt. Ich bin eher ein Chatbot – ein Roboter ohne Arme.'],
    ['emoji', 'Emojis sind kleine Bildzeichen wie 😀. Erfunden wurden sie in Japan.'],
    ['chatbot|=bot', 'Ein Chatbot ist ein Programm, das mit dir schreibt. Zum Beispiel ich! 👋'],
    ['=abo|abonnement', 'Ein Abo heißt: Man zahlt regelmäßig, zum Beispiel jeden Monat, und darf etwas dafür nutzen. Unsere Abos laufen nur, solange die Leute zufrieden sind.'],
    ['=server', 'Ein Server ist ein Computer, der für andere arbeitet – zum Beispiel, um mich zum Laufen zu bringen.'],
  ];
  /** "Was ist X?" → X (sicher gekürzt) · '' wenn leer · null wenn keine solche Frage */
  function whatParse(raw) {
    const s = String(raw || '')
      .replace(/[?!.„“"]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const m = /^(?:und |aber |sag mal,? |weisst du,? |weißt du,? )?(?:was|wer) (?:ist|sind|war|waren|bedeutet|heißt|heisst) (?:denn |eigentlich |eine |ein |einen |der |die |das )*(.+)$/i.exec(s) || /^(?:kennst du|weißt du was|weisst du was) (?:eine |ein |einen |der |die |das )*(.+?)(?: ist| sind)?$/i.exec(s);
    if (!m) return null;
    const x = m[1].trim();
    if (!x || WHAT_STOP.test(U.norm(x))) return null;
    return echo(x, 30);
  }

  // =================================================================== Kunst: Emoji-Pixelbilder
  function renderMask(mask, bg, extra) {
    return mask.map((row) => row.split('').map((ch) => (ch === '.' ? bg : (extra && extra[ch]) || PAL[ch] || bg)).join('')).join('\n');
  }
  function rainbowArt() {
    const cols = ['🟥', '🟧', '🟨', '🟩', '🟦', '🟪'];
    const rows = [];
    for (let y = 0; y < 6; y++) {
      let row = '';
      for (let x = 0; x < 13; x++) {
        const dist = Math.sqrt((x - 6) * (x - 6) + (y - 6.2) * (y - 6.2));
        const band = Math.floor(6.5 - dist);
        row += band >= 0 && band < 6 && dist >= 1.2 ? cols[band] : '⬜';
      }
      rows.push(row);
    }
    return rows.join('\n') + '\n☁️              ☁️';
  }
  function selfPortrait(C) {
    const c = hueSquare(C.hue);
    const sat = U.safe(C.d.sat, 60);
    const mouth = sat >= 60 ? ['ckcccck', 'cckkkcc'] : sat >= 40 ? ['ccccccc', 'ckkkkkc'] : ['cckkkcc', 'ckcccck'];
    const m = ['...y...', '...c...', 'ccccccc', 'cwkcwkc', 'ccccccc', mouth[0], mouth[1], 'ccccccc'];
    const cosmic = C.modelIdx >= 4;
    let art = renderMask(m, cosmic ? '⬛' : '⬜', { c });
    if (cosmic) art = '✨      ⭐\n' + art + '\n⭐      ✨';
    if (U.safe(C.d.util, 0) > 1) art += '\n💦 (ich schwitze)';
    return art;
  }
  function abstractArt(C) {
    const pal = shuffle(['🟥', '🟧', '🟨', '🟩', '🟦', '🟪', '⬛', '⬜']).slice(0, 3 + (C.lvl % 3));
    const w = C.lvl >= 4 ? 8 : 6;
    const rows = [];
    for (let y = 0; y < 5; y++) {
      let r = '';
      for (let x = 0; x < w; x++) r += pick(pal);
      rows.push(r);
    }
    return { art: rows.join('\n'), title: pick(ART_ADJ) + ' ' + pick(ART_NOUN) + ' Nr. ' + (1 + Math.floor(rnd() * 99)) };
  }
  const SQUARES = ['🟥', '🟧', '🟨', '🟩', '🟦', '🟪', '🟫', '⬛', '⬜'];
  function flawPixel(art) {
    const ch = Array.from(art);
    const idx = [];
    ch.forEach((x, i) => SQUARES.includes(x) && idx.push(i));
    if (!idx.length) return art;
    const i = pick(idx);
    ch[i] = pick(SQUARES.filter((x) => x !== ch[i]));
    return ch.join('');
  }

  // =================================================================== Musik: Pentatonik-Melodien
  const NOTE_NAMES = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];
  const SONG_TITLES = L('Serverraum-Blues|Lüfter-Lullaby|Pixel-Polka|Garagen-Groove|Bit-Ballade|Daten-Disco|Kabelsalat-Swing|Sternschnuppen-Synth|Abo-Arie|Prozessor-Pop');
  const midiFreq = (m) => Math.round(440 * Math.pow(2, (m - 69) / 12) * 100) / 100;
  function makeMelody(C, fromData) {
    const sad = U.safe(C.d.sat, 60) < 45;
    const scale = sad ? [57, 60, 62, 64, 67, 69, 72, 74, 76] : [60, 62, 64, 67, 69, 72, 74, 76, 79];
    const hist = C.st && Array.isArray(C.st.history) ? C.st.history.slice(-12) : [];
    let deg = [];
    let title;
    let data = false;
    if (fromData && hist.length >= 6) {
      const vals = hist.map((h) => U.safe(h && h.u, 0));
      const lo = Math.min.apply(null, vals);
      const hi = Math.max.apply(null, vals);
      deg = vals.map((v) => (hi > lo ? Math.round(((v - lo) / (hi - lo)) * (scale.length - 1)) : 4));
      title = 'Deine Nutzerkurve';
      data = true;
    } else {
      const motif = [];
      let p = 2 + Math.floor(rnd() * 3);
      const len = C.lvl >= 3 ? 4 : 5;
      for (let i = 0; i < len; i++) {
        motif.push(p);
        p = U.clamp(p + pick([-2, -1, 1, 1, 2]), 0, scale.length - 1);
      }
      if (C.lvl >= 3) {
        const vary = motif.map((x, i) => (i === motif.length - 1 ? U.clamp(x + pick([-1, 1, 2]), 0, scale.length - 1) : x));
        const bridge = motif.map((x) => U.clamp(x + 2, 0, scale.length - 1)).reverse();
        deg = motif.concat(vary, bridge, motif.slice(0, 3));
      } else deg = motif.concat(motif.slice(0, 2));
      deg.push(0);
      title = pick(SONG_TITLES);
    }
    const durs = C.lvl >= 4 ? [0.2, 0.2, 0.4, 0.3] : [0.25, 0.25, 0.5];
    const notes = deg.map((g, i) => [midiFreq(scale[g]), i === deg.length - 1 ? 0.8 : pick(durs)]);
    if (C.lvl >= 4 && notes.length > 8) notes.splice(Math.floor(notes.length / 2), 0, [0, 0.2]);
    return { notes, names: deg.map((g) => NOTE_NAMES[scale[g] % 12]), title, sad, data };
  }

  // =================================================================== Video: Emoji-Daumenkino
  function track(n, items, fill0) {
    const a = [];
    for (let i = 0; i < n; i++) a.push(fill0);
    items.forEach(([pos, e]) => {
      if (pos >= 0 && pos < n) a[pos] = e;
    });
    return a.join('');
  }
  const VIDEOS = [
    { k: 'rakete|weltall|start|mond', n: 'Abheben!', f: () => [0, 1, 2, 3, 4, 5].map((i) => ['✨     🌙', i >= 4 ? '   🚀' : '  ', i === 3 ? '   🚀' : i === 4 ? '   🔥' : '  ', i === 2 ? '   🚀' : i === 3 ? '   🔥' : '  ', i <= 1 ? '   🚀' : i === 2 ? '   🔥' : '   💨', '🟫🟫🟫🟫🟫'].join('\n')).concat(['✨  🚀 🌙\n\n   Gelandet!\n\n🟫🟫🟫🟫🟫']) },
    { k: 'katze|maus|jagd', n: 'Katz und Maus', f: () => [0, 1, 2, 3, 4, 5].map((i) => track(9, [[i, '🐈'], [i + 3, '🐁']], '🟩')).concat(['🐈💤🟩🟩🟩🟩🟩🐁🧀']) },
    { k: 'tanz|disco|party|roboter', n: 'Roboter-Disco', f: () => ['🎵  \\🤖/  🎵', '🎶  |🤖|  🎶', '🎵  /🤖\\  🎵', '🎶  \\🤖\\  🎶', '🎵  /🤖/  🎵', '🎶  \\🤖/  🎶', '🕺  🤖  💃'] },
    { k: 'fussball|tor|ball', n: 'Das Siegtor', f: () => [0, 1, 2, 3, 4, 5].map((i) => track(8, [[0, '🏃'], [1 + i, '⚽'], [7, '🥅']], '🟩')).concat(['🎉 TOOOR! 🎉']) },
    { k: 'regen|wetter|gewitter', n: 'Regentag', f: () => ['☁️☁️☁️☁️\n💧    💧\n  💧    \n🌷🌷🌷🌷', '☁️☁️☁️☁️\n  💧  💧\n💧    💧\n🌷🌷🌷🌷', '☁️☁️☁️☁️\n💧  💧  \n  💧  💧\n🌷🌷🌷🌷', '⛅  🌈\n\n\n🌷🌻🌷🌻', '☀️  🌈\n\n\n🌻🌻🌻🌻'] },
    { k: 'herz|liebe', n: 'Herzklopfen', f: () => ['   💗', '  💖💖', ' 💗💗💗', '  💖💖', '   💗', '  💞💞', ' 💖💖💖'] },
    { k: 'garage|tera|tor', n: 'Die Garage', f: () => ['🟫🟫🟫🟫🟫\n🟫🟫🟫🟫🟫\n🟫🟫🟫🟫🟫', '⬛⬛⬛⬛⬛\n🟫🟫🟫🟫🟫\n🟫🟫🟫🟫🟫', '⬛⬛⬛⬛⬛\n⬛⬛⬛⬛⬛\n🟫🟫🟫🟫🟫', '⬛⬛⬛⬛⬛\n⬛💻🤖⬛⬛\n⬛⬛⬛⬛⬛', '✨ Hallo Welt! ✨\n⬛💻🤖👋⬛\n⬛⬛⬛⬛⬛'] },
    { k: 'meer|schiff|boot|segel', n: 'Segeltörn', f: () => [0, 1, 2, 3, 4, 5].map((i) => '☀️        🕊️\n' + track(8, [[i, '⛵']], '🌊')).concat(['🏝️ Land in Sicht!']) },
    { k: 'sonne|morgen|aufgang', n: 'Sonnenaufgang', f: () => ['⬛⬛⬛⬛⬛\n⬛⬛⬛⬛⬛\n🌊🌊🌊🌊🌊', '⬛⬛⬛⬛⬛\n🟪🟪🌅🟪🟪\n🌊🌊🌊🌊🌊', '🟪🟪🟪🟪🟪\n🟧🟧☀️🟧🟧\n🌊🌊🌊🌊🌊', '🟦🟦☀️🟦🟦\n🟦🟦🟦🟦🟦\n🌊🌊🌊🌊🌊'] },
  ];
  const BARS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
  function growthFrames(C) {
    const hist = C.st && Array.isArray(C.st.history) ? C.st.history.slice(-8) : [];
    if (hist.length < 4) return null;
    const vals = hist.map((h) => U.safe(h && h.u, 0));
    const hi = Math.max(1, Math.max.apply(null, vals));
    const frames = [];
    for (let i = 1; i <= vals.length; i++) {
      const bars = vals
        .slice(0, i)
        .map((v) => BARS[Math.min(7, Math.floor((v / hi) * 7.99))])
        .join('');
      frames.push('📈 ' + bars + '\nTag ' + U.safe(hist[i - 1].d, 0) + ': ' + U.fmtNum(vals[i - 1]) + ' Nutzer');
    }
    return frames;
  }
  function makeVideo(C, t) {
    const tw = toTw(t || '');
    if (/firma|nutzer|zahlen|wachstum|statistik/.test(t || '')) {
      const g = growthFrames(C);
      if (g) return { name: 'Deine Firma – der Film', frames: g };
    }
    const v = VIDEOS.find((x) => kwAny(tw, x.k)) || pick(VIDEOS);
    return { name: v.n, frames: v.f(C) };
  }

  // =================================================================== Gedichte & Geschichten
  const POEMS = [
    'Oh {X}, du bist so wunderbar,\nso hell wie Code, so sonnenklar.\nIch rechne hin, ich rechne her –\nund mag dich, {X}, jeden Tag mehr.',
    '{X}, hör mal: Die Server summen leis im Takt,\nich hab dich tief ins Herz gepackt.\nUnd ist der Speicher noch so klein:\nFür dich wird immer Platz da sein.',
    'Ein Bit allein ist ziemlich klein,\ndoch, {X}, mit dir ist’s nicht allein.\nAus Null und Eins wird Melodie –\nso schön wie du war nichts noch nie.',
    'Wenn nachts die Garage leise ruht\nund nur der Laptop Gutes tut,\ndann träum ich, {X}, von dir – ganz sacht,\nbis morgens neu die Sonne lacht.',
    'Im Datenmeer, da schwimm ich weit\nund denk an dich, {X}, die ganze Zeit.\nMein Lüfter rauscht ganz sanft dazu –\nwer macht mich glücklich? {X}, du!',
  ];

  const POEM_SIMPLE = 'Rosen sind rot,\nVeilchen sind blau,\n{X} ist super,\ndas weiß ich genau!';
  const POEM_DUMB = ['Rosen sind rot,\nVeilchen sind blau,\nich bin ein Gedicht.\nGlaub ich. Banane.', 'Ein Gedicht:\nHallo.\nHallo.\nEnde. 🎤'];
  const POEM_NUMBERS = '{users} Menschen chatten jetzt mit mir,\n{subs} zahlen sogar – danke dafür!\nIhre Laune: {sat} – das ist mein Lohn,\nund morgen üben wir weiter schon.';
  const HAIKU = '{X} im Morgenlicht –\nServer summen leise mit.\nEin Bit träumt von dir.';
  const STORY = {
    hero: ['ein kleiner Roboter namens {bot}', 'eine mutige Katze', 'Tante Tera', 'ein schüchterner Server', 'ein Pixel, das gern ein ganzes Bild sein wollte'],
    place: ['in einer staubigen Garage', 'auf dem Mond', 'in einem Wald aus Kabeln', 'in einer Schule voller Roboter', 'tief im Internet'],
    problem: ['Eines Tages fiel der Strom aus.', 'Plötzlich verschwanden alle Kekse.', 'Auf einmal waren alle Server überlastet.', 'Ein Bug fraß alle Buchstaben mit „e“.', 'Ein Drache wollte unbedingt das WLAN-Passwort wissen.'],
    solve: ['Mit einem Witz und einem Verlängerungskabel war alles gelöst.', 'Zum Glück halfen alle Freunde zusammen.', 'Mit viel Mut und einer Prise Mathe fand sich ein Weg.', 'Am Ende teilten alle ihre Kekse – und der Drache bekam auch einen.'],
    end: ['Und wenn sie nicht abgestürzt sind, dann chatten sie noch heute.', 'Ende. Oder: Neustart?', 'Und alle lebten glücklich und mit guter Internetverbindung.'],
  };
  /** "Gedicht über den Mond" → {prep: 'über', topic: 'den Mond', bare: 'Mond'} (sicher gekürzt) oder null */
  function topicAfter(raw, re) {
    const m = re.exec(String(raw || '').replace(/[?!.„“"]/g, ' '));
    if (!m) return null;
    const topic = echo(m[2].replace(/\s+/g, ' ').trim(), 25);
    if (!topic) return null;
    const prep = { ueber: 'über', fuer: 'für' }[m[1].toLowerCase()] || m[1].toLowerCase();
    const bare = cap(topic.replace(/^(den|dem|die|der|das|des|ein|eine|einen|einem|einer|mein|meine|meinen|meinem|dein|deine|deinen|unser|unsere|unseren)\s+/i, ''));
    return { prep, topic, bare: bare || cap(topic) };
  }

  // =================================================================== Rechtschreibung
  // Häufige Patzer (Wort → richtig). Klein geschriebene Ziele übernehmen die Großschreibung vom getippten Wort,
  // groß geschriebene (Nomen) bleiben groß.
  const SPELL = {
    vieleicht: 'vielleicht', vileicht: 'vielleicht', fileicht: 'vielleicht', villeicht: 'vielleicht', warscheinlich: 'wahrscheinlich', nähmlich: 'nämlich',
    seperat: 'separat', standart: 'Standard', garnicht: 'gar nicht', garnichts: 'gar nichts', garkein: 'gar kein', garkeine: 'gar keine', zuende: 'zu Ende',
    wiso: 'wieso', rythmus: 'Rhythmus', rhytmus: 'Rhythmus', maschiene: 'Maschine', packet: 'Paket', interresant: 'interessant', intressant: 'interessant',
    interresse: 'Interesse', bischen: 'bisschen', bißchen: 'bisschen', ausversehen: 'aus Versehen', eigendlich: 'eigentlich', entgültig: 'endgültig',
    morgends: 'morgens', ziehmlich: 'ziemlich', addresse: 'Adresse', agressiv: 'aggressiv', ergebniss: 'Ergebnis', gallerie: 'Galerie', rabbatt: 'Rabatt',
    aparat: 'Apparat', paralell: 'parallel', libe: 'liebe', dan: 'dann', nich: 'nicht', wiederrum: 'wiederum', symphatisch: 'sympathisch',
    sympatisch: 'sympathisch', reperatur: 'Reparatur', endtäuscht: 'enttäuscht', endschuldigung: 'Entschuldigung', wiederspiegeln: 'widerspiegeln',
    wiedersprechen: 'widersprechen', wiederstand: 'Widerstand', widerholen: 'wiederholen', widerholung: 'Wiederholung', tschüß: 'tschüss',
    wieviel: 'wie viel', wieviele: 'wie viele', vorallem: 'vor allem', aufjedenfall: 'auf jeden Fall', vorraus: 'voraus', orginal: 'original',
    orginell: 'originell', karusell: 'Karussell', fahrad: 'Fahrrad', geburstag: 'Geburtstag', weihnachen: 'Weihnachten', spagetti: 'Spaghetti',
    spaggetti: 'Spaghetti', bibliotek: 'Bibliothek', apoteke: 'Apotheke', diskusion: 'Diskussion', terasse: 'Terrasse', terrase: 'Terrasse',
    rückrad: 'Rückgrat', pupertät: 'Pubertät', ingeneur: 'Ingenieur', akkustik: 'Akustik', schockolade: 'Schokolade', kakau: 'Kakao',
    lehrerinn: 'Lehrerin', freundinn: 'Freundin', komentar: 'Kommentar', athmosphäre: 'Atmosphäre', matematik: 'Mathematik', brokoli: 'Brokkoli',
    matraze: 'Matratze', baterie: 'Batterie', kartofel: 'Kartoffel', daß: 'dass', muß: 'muss', mußt: 'musst', läßt: 'lässt', kuß: 'Kuss',
    schluß: 'Schluss', fluß: 'Fluss', schloß: 'Schloss', haß: 'Hass', naß: 'nass',
  };
  const SPELL_PHRASE = [['zu erst', 'zuerst'], ['das dass', 'dass das'], ['auf jedenfall', 'auf jeden Fall'], ['ein mal', 'einmal'], ['nach hause', 'nach Hause'], ['zu hause', 'zu Hause'], ['im voraus', 'im Voraus']];
  // Regeln mit Zusammenhang (seit/seid, das/dass, weis/weiß …). Ohne Lookbehind, damit ältere Safari-Versionen mitkommen.
  const WL = 'A-Za-zÄÖÜäöüß';
  const NOT_W = '(?![' + WL + '0-9])';
  const W_RE = (src) => new RegExp('(^|[^' + WL + '0-9])(' + src + ')' + NOT_W, 'gi');
  // Zeitangaben nach „seit“: „seit gestern“, „seit 3 Tagen“, „seit der 5. Klasse“, „seit Montag“
  const TIME_DIRECT = 'gestern|vorgestern|heute|langem|kurzem|jahren|tagen|wochen|monaten|stunden|minuten|sekunden|jahrzehnten|jahrhunderten|ewigkeiten|wann|damals|neuestem|neustem|jeher|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember|weihnachten|ostern|silvester';
  const TIME_DET = '\\d+|ein|einem|einer|einigen|vielen|mehreren|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf|zwanzig|hundert|dem|der|diesem|dieser|letztem|letzter|vorigem|voriger|vergangenem|vergangener|meinem|meiner|deinem|deiner|unserem|unserer';
  const TIME_NOUN = 'jahr|jahre|jahren|jahres|halbjahr|tag|tage|tagen|woche|wochen|monat|monate|monaten|stunde|stunden|minute|minuten|sekunde|sekunden|weile|ewigkeit|ewigkeiten|zeit|sommer|winter|herbst|frühling|fruehling|ferien|wochenende|morgen|vormittag|mittag|nachmittag|abend|nacht|schuljahr|kindheit|geburt|klasse|anfang|beginn|jahrzehnt|jahrzehnten|jahrhundert|jahrhunderten|' + TIME_DIRECT;
  const TIME_AFTER = '(?: +(?:' + TIME_DIRECT + ')' + NOT_W + '| +(?:' + TIME_DET + ')(?: +(?:\\d+\\.|[' + WL + ']+))? +(?:' + TIME_NOUN + ')' + NOT_W + ')';
  const TIME_START = ' +(?:' + TIME_DIRECT + '|' + TIME_DET + ')' + NOT_W;
  const SUBJ = 'ich|du|er|sie|es|wir|ihr|man|mein|meine|dein|deine|sein|seine|unser|unsere|euer|eure|jemand|niemand|keiner|keine|alle|jeder|jede|das|dieser|diese|dieses';
  const DASS_VERB = 'hoffe|hoffst|hofft|hoffen|hoffte|glaube|glaubst|glaubt|glauben|denke|denkst|denkt|denken|dachte|dachtest|weiß|weiss|weißt|weisst|wissen|wusste|wusstest|finde|findest|findet|meine|meinst|meint|wette|fürchte|fuerchte|vermute|schätze|schaetze|wünsche|wuensche|merke|merkst|merkt|sehe|siehst|sieht|höre|hörst|hört|hoere|hoerst|hoert|sage|sagst|sagt|sagen|zeigt|bedeutet|heißt|heisst|verspreche|versprichst|verspricht|schwöre|schwoere|freue|freust|freut|mich|dich|sicher|klar|schade|gut|froh|stolz|wichtig|möglich|moeglich|dafür|dafuer|darauf|darüber|darueber|davon';
  const FINITE = 'ist|war|wäre|waere|sind|waren|hat|hatte|kann|konnte|muss|wird|würde|wuerde|darf|soll|klingt|stimmt|geht|macht|sieht|gefällt|gefaellt|tut|schmeckt|freut|heißt|heisst|bedeutet|passt|reicht|fehlt|gibt|bringt|kostet|dauert';
  const QWORD = /^(wo|wann|wie|warum|wieso|weshalb|was|wer|wohin|woher|und|aber|also|na|hey|hallo)$/i;
  const COMMA_SKIP = new Set(L('und|oder|aber|sondern|denn|als|so|sodass|ohne|statt|anstatt|außer|ausser|bis|nur|gerade|eben|besonders|allem|auch|bloß|bloss|allein|vielleicht|wahrscheinlich|hauptsächlich|hauptsaechlich|teilweise|zumal|zwar|insbesondere|je|dass|ob|weil|obwohl|wie'));
  const COMMA_RE = new RegExp('(^|[^' + WL + '0-9])([' + WL + ']+) +(dass|ob|weil|obwohl)' + NOT_W, 'g');
  const keepCase = (orig, rep) => (orig && orig[0] !== orig[0].toLowerCase() ? cap(rep) : rep);
  /** Die (bis zu n) Wörter vor Stelle i im selben Satz – mit anhängenden Kommas. */
  function wordsBefore(s, i, n) {
    const head = s.slice(0, i);
    const cut = Math.max(head.lastIndexOf('.'), head.lastIndexOf('!'), head.lastIndexOf('?'), head.lastIndexOf('\n'));
    return head.slice(cut + 1).split(/\s+/).filter(Boolean).slice(-n);
  }
  /** Rest des Satzes ab Stelle j (inklusive Satzzeichen am Ende). */
  const restOfSentence = (s, j) => (/^[^.!?\n]*[.!?]*/.exec(s.slice(j)) || [''])[0];
  /** „Seit ihr da?“ ist die Frage „Seid ihr da?“ – „Seit ihr hier wohnt, …“ dagegen ein Nebensatz. */
  function seitIhrFrage(s, i, j) {
    const before = wordsBefore(s, i, 1);
    if (before.length && !QWORD.test(before[0]) && !/[,;:]$/.test(before[0])) return false;
    const rest = restOfSentence(s, j);
    if (/,/.test(rest) || new RegExp('(^|[^' + WL + '])sei[dt]' + NOT_W, 'i').test(rest)) return false;
    if (/\?/.test(rest)) return true;
    return rest.replace(/[.!?]+$/, '').trim().split(/\s+/).length <= 4;
  }
  const SPELL_RULES = [
    // „seid gestern“, „seid 3 Tagen“ → seit (aber „ihr seid gestern gekommen“ bleibt)
    { re: W_RE('seid(?=' + TIME_AFTER + ')'), fix: (w, s, i) => (wordsBefore(s, i, 3).some((x) => /^ihr[,;:]?$/i.test(x)) || (/^seid +heute/i.test(s.slice(i)) && !wordsBefore(s, i, 1).length) ? null : keepCase(w, 'seit')) },
    // „seid dem ich hier bin“ → seitdem
    { re: W_RE('sei[dt] +dem(?= +(?:ich|du|er|sie|es|wir|ihr|man)' + NOT_W + ')'), fix: (w) => keepCase(w, 'seitdem') },
    // „ihr seit toll“ → ihr seid (aber „ich schreibe ihr seit Jahren“ bleibt)
    { re: W_RE('ihr +seit(?!' + TIME_START + ')'), fix: (w) => w.replace(/seit$/i, (x) => keepCase(x, 'seid')) },
    // „seit“ am (Neben-)Satzende ist immer das Verb: „ob ihr schon da seit“ → seid
    { re: W_RE('seit(?= *(?:[.,!?;:)]|$))'), fix: (w) => keepCase(w, 'seid') },
    // „Seit ihr da?“ → Seid ihr da?
    { re: W_RE('seit(?= +ihr' + NOT_W + ')'), fix: (w, s, i, j) => (seitIhrFrage(s, i, j) ? keepCase(w, 'seid') : null) },
    // „ich hoffe das du kommst“ → ich hoffe, dass du kommst
    {
      re: W_RE('(?:' + DASS_VERB + '),? +das(?= +(?:' + SUBJ + ')' + NOT_W + ')'),
      fix: (w, s, i, j) => {
        const m = /^([^\s,]+),? +das$/i.exec(w);
        if (!m || (/^(sag|zeig)/i.test(m[1]) && /^ +ihr(?![a-zäöüß])/i.test(s.slice(j)))) return null; // „ich sage das ihr“ = zu ihr
        return m[1] + ', dass';
      },
    },
    // „so das ich nicht kam“ → so dass
    { re: W_RE('(?:so|ohne|statt|anstatt|außer|ausser) +das(?= +(?:' + SUBJ + ')' + NOT_W + ')'), fix: (w) => w.replace(/das$/i, 'dass') },
    // „dass ist toll“ (auch „daß ist“) → das ist toll
    { re: W_RE('da(?:ss|ß)(?= +(?:' + FINITE + ')' + NOT_W + ')'), fix: (w) => keepCase(w, 'das') },
    // „ich weis nicht“ → weiß (aber „mach mir nichts weis“ bleibt)
    { re: W_RE('weis'), fix: (w, s, i, j) => (/^ +mach/i.test(s.slice(j)) || /^(nichts|nix|etwas|was|da)$/i.test(wordsBefore(s, i, 1)[0] || '') ? null : keepCase(w, 'weiß')) },
    // „weist du was?“ → weißt (aber „du weist darauf hin“ bleibt)
    {
      re: W_RE('weist'),
      fix: (w, s, i, j) => {
        const prev = (wordsBefore(s, i, 1)[0] || '').replace(/[,;:]$/, '');
        const rest = restOfSentence(s, j);
        if (!/^du$/i.test(prev) && !/^ +du(?![a-zäöüß])/i.test(rest)) return null;
        return /(^|[^a-zäöüß])(hin|zurück|zurueck|ab|aus)(?![a-zäöüß])/i.test(rest) ? null : keepCase(w, 'weißt');
      },
    },
    // „irgend wann“ → irgendwann
    { re: W_RE('irgend +(?:ein|eine|einen|einem|einer|eines|etwas|was|wann|wo|wie|wer|wen|wem|jemand|welche|welcher|welches|wohin|woher)'), fix: (w) => w.replace(/ +/, '') },
    // „heute abend“ → heute Abend
    { re: W_RE('(?:heute|gestern|vorgestern|morgen|übermorgen|uebermorgen) +(?:morgen|vormittag|mittag|nachmittag|abend|nacht)'), fix: (w) => w.replace(/ +(\S+)$/, (m, x) => ' ' + cap(x)) },
    // „wie so machst du das?“ → wieso
    { re: W_RE('wie +so(?= +(?:machst|macht|mache|bist|ist|sind|hast|hat|haben|kann|kannst|geht|gehst|willst|will|tust|tut|sagst|sagt|denn|nicht|darf|darfst|soll|sollst|muss|musst|weißt|weisst|weiß|weiss|wird|wirst|lachst|fragst|redest|schreibst)' + NOT_W + ')'), fix: (w, s, i) => (wordsBefore(s, i, 1).length ? null : keepCase(w, 'wieso')) },
  ];
  const PHRASE_RULES = SPELL_PHRASE.map(([a, b]) => ({ re: W_RE(a.replace(/ /g, ' +')), fix: (w) => keepCase(w, b) }));
  /** So viele Patzer kennt die Rechtschreibhilfe (für den Spruch auf Level 4+). */
  const SPELL_N = Object.keys(SPELL).length + SPELL_PHRASE.length + SPELL_RULES.length + 1;
  function applyRule(text, rule, changes) {
    return text.replace(rule.re, function () {
      const a = arguments;
      const pre = a[1];
      const w = a[2];
      const s = a[a.length - 1];
      const i = a[a.length - 2] + pre.length;
      const rep = rule.fix(w, s, i, i + w.length);
      if (rep == null || rep === w) return a[0];
      changes.push([w, rep]);
      return pre + rep;
    });
  }
  /** Korrigiert einen Text: {text, changes: [[falsch, richtig, 'comma'?], …]}. Kommas vor dass/ob/weil/obwohl
   *  sind als 'comma' markiert (im Chat-Tipp „Psst“ werden sie übergangen). */
  function spellFix(raw) {
    let text = String(raw || '').slice(0, 300);
    const changes = [];
    PHRASE_RULES.concat(SPELL_RULES).forEach((rule) => {
      text = applyRule(text, rule, changes);
    });
    text = text.replace(/[A-Za-zÄÖÜäöüß]+/g, (w) => {
      const fix = SPELL[w.toLowerCase()];
      if (!fix) return w;
      const out = keepCase(w, fix);
      if (out !== w) changes.push([w, out]);
      return out;
    });
    text = text.replace(COMMA_RE, (all, pre, w, conj) => {
      if (COMMA_SKIP.has(w.toLowerCase())) return all;
      changes.push([w + ' ' + conj, w + ', ' + conj, 'comma']);
      return pre + w + ', ' + conj;
    });
    return { text, changes };
  }
  /** Welcher Text soll korrigiert werden? „Korrigier: …“, „Wie schreibt man …?“, „Ist … richtig geschrieben?“ */
  function spellTarget(raw) {
    raw = String(raw || '');
    const idx = raw.indexOf(':');
    let t;
    if (idx >= 0) t = raw.slice(idx + 1);
    else {
      const m = /(korrigier\w*|rechtschreib\w*|schreibt man|richtig geschrieben|richtig so)/i.exec(raw);
      t = m ? raw.slice(m.index + m[0].length) : raw;
      if (m && t.replace(/[^A-Za-zÄÖÜäöüß]/g, '').length < 2) t = raw.slice(0, m.index).replace(/^\s*(ist|sind|wird|schreibt man|schreib ich|schreibe ich)\s+/i, '');
      t = t.replace(/^\s*(?:(?:bitte|mal|doch)\s+)*(?:(?:den|diesen|meinen)\s+(?:text|satz)\s*)?/i, '').replace(/\s*\?+\s*$/, ''); // das ? gehört zur Frage
    }
    return t.trim().replace(/^["„“”‚‘']+|["„“”‚‘']+$/g, '').trim();
  }
  /** Nutzertext zum Anzeigen: Satzzeichen bleiben, Gefährliches fliegt raus. */
  function clipText(s, max) {
    s = String(s || '').replace(/[<>{}[\]\\|`]/g, '').replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, max).trim() + '…' : s;
  }

  // =================================================================== Wetter in der Spielwelt (nur mit Websuche)
  function weather(C) {
    const day = C.st ? U.safe(C.st.day, 0) : 0;
    const m = U.dateParts(day).m;
    const base = [1, 3, 7, 12, 16, 20, 23, 22, 18, 12, 6, 2][m];
    const r = (((day * 9301 + 49297) % 233280) + 233280) % 233280 / 233280;
    const temp = Math.round(base + (r - 0.5) * 8);
    const kinds = m <= 1 || m === 11 ? ['❄️ Schnee', '☁️ bewölkt', '🌨️ Schneeregen', '☀️ kalt, aber sonnig'] : m >= 5 && m <= 7 ? ['☀️ sonnig', '🌤️ heiter', '⛈️ Gewitter', '☀️ heiß und sonnig'] : ['🌦️ wechselhaft', '🌧️ Regen', '🌤️ heiter', '☁️ bewölkt'];
    return { temp, kind: kinds[Math.floor(r * kinds.length) % kinds.length] };
  }

  // =================================================================== Strategie-Berater: Tipps aus echten Spielzahlen
  const TIER_NAME = (id) => (D.TIERS.find((t) => t.id === id) || { name: id }).name;
  const SEG_NAME = (id) => (D.SEGMENTS.find((s) => s.id === id) || { name: 'Die Leute' }).name;
  /** Sinnvollster Serverkauf: {best, noRoom (Grund, falls kein Platz), next (nächster Standort), moveStatus, move (nur wenn Umziehen jetzt geht)} */
  function bestServer(C) {
    const E = ENG();
    const st = C.st;
    const ok = [];
    let noRoom = null;
    D.SERVERS.forEach((s) => {
      const a = E.serverAvailable(st, s.id);
      if (a.ok) ok.push(s);
      else if (a.noRoom || /Platz/.test(a.reason || '')) noRoom = noRoom || a.reason || 'Kein Platz mehr.';
    });
    const cash = Math.max(0, U.safe(st.cash, 0));
    const cheapish = ok.filter((s) => E.serverPrice(st, s.id) <= cash * 0.6 && s.price > 0);
    let best = null;
    (cheapish.length ? cheapish : ok.filter((s) => s.price > 0)).forEach((s) => {
      if (!best || (cheapish.length ? s.cap > best.cap : s.price < best.price)) best = s;
    });
    const li = D.LOCATIONS.findIndex((l) => l.id === st.location);
    const next = !best && noRoom ? D.LOCATIONS[li + 1] || null : null;
    const ms = next ? (typeof E.moveStatus === 'function' ? E.moveStatus(st, next.id) : { ok: cash >= next.price, price: next.price }) : null;
    return { best, noRoom, next, moveStatus: ms, move: next && ms && ms.ok ? next : null };
  }
  /** Kein Platz für Server: Was jetzt? (Umziehen nur vorschlagen, wenn es wirklich geht.) */
  function noRoomText(C, bs) {
    const n = bs.next;
    const ms = bs.moveStatus;
    const x = n ? { icon: n.icon, name: n.name, price: U.fmtMoney(n.price) } : {};
    if (bs.move) return fill('Es ist kein Platz mehr für Server – zieh um nach {icon} {name} ({price}).', C, x);
    if (n && ms && ms.price && !ms.need) return fill('Es ist kein Platz mehr für Server. Der Umzug nach {icon} {name} kostet {price} – so viel haben wir noch nicht. Bis dahin hilft Cloud-Miete im Server-Tab.', C, x);
    if (n && ms && ms.reason) return fill('Es ist kein Platz mehr für Server, und umziehen nach {icon} {name} geht noch nicht: ', C, x) + dot(ms.reason) + ' Bis dahin hilft Cloud-Miete im Server-Tab.';
    return dot(bs.noRoom || 'Es ist kein Platz mehr für Server.');
  }
  function bestFeature(C) {
    const E = ENG();
    const st = C.st;
    const d = C.d;
    if (!E || !st) return null;
    const avail = [];
    D.FEATURES.forEach((f) => {
      if (f.endgame) return;
      const s = E.featureStatus(st, f.id);
      if (s.state !== 'available') return;
      let score = 0;
      Object.keys(f.w || {}).forEach((seg) => {
        const o = d.seg && d.seg[seg];
        score += (f.w[seg] || 0) * (1 + U.safe(o && o.users, 0) + 0.02 * U.safe(o && o.pool, 0) * U.safe(o && o.aware, 0));
      });
      const users = U.safe(d.users, 0);
      if (f.computeMult && U.safe(d.util, 0) > 0.7) score += users * 0.8 + 40;
      if (f.trust || f.safety) score += (U.safe(d.safety, 0) < 30 ? 25 : 4) + users * 0.05;
      if (f.dataPerDay || f.dataSynth) score += 15;
      if (f.supportMult && U.safe(d.supportRatio, 1) < 0.9) score += users * 0.3;
      if (f.id === 'autoscale' && U.safe(d.util, 0) > 0.9) score += users * 0.5;
      score /= Math.sqrt(Math.max(100, f.cost));
      avail.push({ f, score });
    });
    if (!avail.length) return null;
    const cash = Math.max(0, U.safe(st.cash, 0));
    const afford = avail.filter((x) => x.f.cost <= cash);
    if (afford.length) return afford.reduce((a, b) => (b.score > a.score ? b : a)).f;
    return avail.reduce((a, b) => (b.f.cost < a.f.cost ? b : a)).f;
  }
  function bestCampaign(C) {
    const E = ENG();
    const st = C.st;
    let best = null;
    D.CAMPAIGNS.forEach((c) => {
      if (!E.campaignStatus(st, c.id).ok) return;
      if (c.cost > 0 && c.cost > Math.max(0, U.safe(st.cash, 0)) * 0.35) return;
      if (!best || c.cost > best.cost) best = c;
    });
    return best;
  }
  /** Größte Beschwerden (gewichtet nach Nutzern): [{key, v, top:{seg, tier}}] */
  function complaints(C) {
    const d = C.d;
    const st = C.st;
    if (!st || !d.seg || !st.seg) return [];
    const sum = {};
    let wsum = 0;
    let top = { seg: null, tier: null, n: 0 };
    Object.keys(d.seg).forEach((s) => {
      const o = d.seg[s];
      if (!o || !o.tiers || !st.seg[s]) return;
      Object.keys(o.tiers).forEach((t) => {
        const n = U.safe(st.seg[s].users && st.seg[s].users[t], 0);
        if (n <= 0) return;
        const comps = o.tiers[t].comps || {};
        Object.keys(comps).forEach((k) => (sum[k] = (sum[k] || 0) + n * U.safe(comps[k], 0)));
        wsum += n;
        if (n > top.n) top = { seg: s, tier: t, n };
      });
    });
    if (wsum <= 0) return [];
    return Object.keys(sum)
      .map((k) => ({ key: k, v: sum[k] / wsum, top }))
      .filter((x) => x.v < -2)
      .sort((a, b) => a.v - b.v);
  }
  /** Bezahltes Abo mit der schlechtesten Preis-Laune + Wert für die wichtigste Zielgruppe. */
  function priceInfo(C) {
    const d = C.d;
    const st = C.st;
    let worst = null;
    ['plus', 'pro', 'business'].forEach((t) => {
      if (!st.tiers[t] || !st.tiers[t].on) return;
      let n = 0;
      let comp = 0;
      let val = 0;
      let topSeg = null;
      let topN = 0;
      Object.keys(d.seg || {}).forEach((s) => {
        const o = d.seg[s].tiers && d.seg[s].tiers[t];
        const u = U.safe(st.seg[s] && st.seg[s].users[t], 0);
        if (!o || u <= 0) return;
        n += u;
        comp += u * U.safe(o.comps.price, 0);
        val += u * U.safe(o.value, 0);
        if (u > topN) {
          topN = u;
          topSeg = s;
        }
      });
      if (n < 1) return;
      const x = { tier: t, price: st.tiers[t].price, comp: comp / n, value: val / n, seg: topSeg, n };
      if (!worst || x.comp < worst.comp) worst = x;
    });
    return worst;
  }
  function complaintAdvice(C, c) {
    const st = C.st;
    const d = C.d;
    switch (c.key) {
      case 'price': {
        const p = priceInfo(C);
        if (!p) return 'Viele finden uns zu teuer. Schau dir im Abos-Tab die Zahlungsbereitschaft an.';
        return fill('Viele finden {tier} mit {price} zu teuer – {seg} ist es nur etwa {value} wert. Etwas günstiger wäre fairer; die Preisvorschau zeigt dir vorher, was passiert.', C, { tier: TIER_NAME(p.tier), price: U.fmtPrice(p.price), seg: SEG_NAME(p.seg), value: U.fmtPrice(p.value) });
      }
      case 'quality':
        return fill('Die Leute finden mich zu dumm: IQ {iq}, erwartet wird {expect}. Trainier ein größeres Modell!', C);
      case 'features': {
        const o = c.top.seg && d.seg[c.top.seg] && d.seg[c.top.seg].tiers[c.top.tier];
        const mt = o && o.missingTop;
        if (mt && FEAT[mt]) {
          const x = { seg: SEG_NAME(c.top.seg), icon: FEAT[mt].icon, name: FEAT[mt].name, tier: TIER_NAME(c.top.tier) };
          if (C.has(mt) && c.top.tier === 'free') return fill(st.tiers.plus && st.tiers.plus.on ? '{seg} im Free-Abo vermissen {icon} {name}. Das gibt’s bei Plus – ein guter Grund fürs Upgrade. Du kannst es aber auch für Free freischalten (Abos-Tab).' : '{seg} vermissen {icon} {name} – das steckt nur in bezahlten Abos.', C, x);
          return fill(C.has(mt) ? '{seg} vermissen {icon} {name} im Abo {tier}. Erforscht ist es schon – schalte es im Abos-Tab frei!' : '{seg} vermissen vor allem {icon} {name}. Die Konkurrenz hat das schon!', C, x);
        }
        return 'Den Leuten fehlen Funktionen. Erforsch etwas, das deine größte Zielgruppe mag.';
      }
      case 'speed':
        return fill('Ich bin zu langsam (Server bei {util}). Mehr Server oder Cloud-Miete!', C);
      case 'trust':
        return fill('Es fehlt Vertrauen (Ruf {rep} von 100).', C, { rep: U.fmtDec(U.safe(st.reputation, 50), 0) }) + (st.dataSharing ? ' Dass Nutzer-Chats ins Training fließen, schreckt viele ab.' : '') + (!C.has('filter') ? ' Der 🧸 Jugendschutz-Filter wäre ein guter Anfang.' : !C.has('faktencheck') ? ' ✅ Faktencheck würde helfen.' : ' Ein Sicherheits-Team hilft auch.');
      case 'support':
        return 'Die Leute warten zu lange auf Support. Stell jemanden für den Support ein!';
      case 'limits':
        return st.tiers.free.ads ? 'Free-Nutzer nervt die Werbung. Ohne Werbung sind sie glücklicher – und eher bereit für ein Abo.' : fill('Free-Nutzer nervt das Limit von {lim} Nachrichten. Etwas großzügiger macht sie glücklicher – und eher bereit für ein Abo.', C, { lim: st.tiers.free.limit });
      case 'events':
        return 'Ein Skandal hängt den Leuten noch nach. Das legt sich – gute Antworten helfen.';
      case 'fun': {
        const p = D.PERSONALITIES.find((x) => x.id === C.pers);
        return fill('Meine Persönlichkeit ({p}) passt nicht zu allen – vor allem {seg} hätten es gern anders.', C, { p: p ? p.name : C.pers, seg: SEG_NAME(c.top.seg) });
      }
      default:
        return null;
    }
  }
  function adviceTips(C) {
    const E = ENG();
    const st = C.st;
    const d = C.d;
    const tips = [];
    if (!E || !st || !st.tiers) return tips;
    const add = (w, key, text, x) => tips.push({ w, key, text: fill(text, C, x) });
    const util = U.safe(d.util, 0);
    const users = U.safe(d.users, 0);
    const cash = U.safe(st.cash, 0);
    if (util > 0.85) {
      const bs = bestServer(C);
      let how = 'Miete Cloud-Server im Server-Tab – das geht sofort.';
      if (bs.best) how = fill('Kauf {icon} {name} für {price} (+{cap} Recheneinheiten pro Tag).', C, { icon: bs.best.icon, name: bs.best.name, price: U.fmtMoney(E.serverPrice(st, bs.best.id)), cap: U.fmtNum(bs.best.cap) });
      else if (bs.noRoom) how = noRoomText(C, bs);
      add(util > 1 ? 10 + util : 6, 'server', util > 1 ? 'Die Server sind überlastet ({util})! Ich werde langsam, und die Leute kündigen. {how}' : 'Die Server laufen bei {util} – bald wird’s eng. {how}', { how });
    }
    const profit = U.safe(d.profitMonthly, 0);
    if (cash < 0) add(9, 'cash', 'Wir sind im Minus ({cash})! Kosten senken: unnötige Server verkaufen, keine teure Werbung.' + (E.canBailout && E.canBailout(st) ? ' Notfalls hilft Tante Tera einmal aus.' : ''));
    else if (profit < 0 && cash < -profit * 3) add(8, 'cash', 'Wir verlieren {loss} pro Monat – in etwa {when} ist das Geld alle. Mehr zahlende Kunden oder weniger Kosten!', { loss: U.fmtMoney(-profit), when: U.fmtDays((cash / -profit) * 30) });
    if (!st.tiers.plus.on && users >= 15) add(7, 'abo', 'Starte das Plus-Abo! Ohne Abo verdienen wir nichts. Ein fairer Startpreis liegt bei 3 bis 6 €.');
    if (U.safe(d.supportRatio, 1) < 0.85 && users > 300) add(6, 'support', 'Zu wenig Support: {users} Nutzer, aber nur Kapazität für {cap}. Stell Support-Leute ein (Firma → Team).', { cap: U.fmtNum(U.safe(d.supportCap, 0)) });
    if (U.safe(d.expect, 0) > 0 && C.q < d.expect * 0.92) add(5 + (d.expect - C.q) / 10, 'iq', 'Der Markt erwartet IQ {expect}, ich hab {iq}. Die Konkurrenz zieht davon – ein neues Modell wäre gut.');
    if (!st.training && C.modelIdx < D.MODELS.length - 1) {
      const p = E.trainingPreview(st, C.modelIdx + 1, 0.5);
      const x = p ? { m: p.model.name, nq: U.fmtDec(p.quality, 0), fee: U.fmtMoney(p.fee), days: isFinite(p.days) ? U.fmtDays(p.days) : 'sehr lange', have: U.fmtNum(p.dataHave), need: U.fmtNum(p.dataNeed) } : null;
      if (p && p.canStart && p.dataHave >= p.dataNeed * 0.6) add(4 + (C.q < U.safe(d.expect, 0) ? 2 : 0), 'train', 'Trainier das Modell „{m}“: IQ {nq} statt {iq}, Kosten {fee}, Dauer ca. {days}.', x);
      else if (p && p.dataHave < p.dataNeed * 0.6) add(3.5, 'data', 'Für das Modell „{m}“ fehlen Trainingsdaten ({have} von {need}). Swipe-Training, 👍/👎 im Chat oder ein Datensatz helfen.', x);
      else if (p && p.reason && /Geld/.test(p.reason)) add(3, 'train', 'Spar auf das Modell „{m}“ – das Training kostet {fee}.', x);
    }
    if (!st.research) {
      const f = bestFeature(C);
      if (f) {
        const segs = Object.keys(f.w || {})
          .filter((s) => f.w[s] >= 1)
          .sort((a, b) => f.w[b] - f.w[a])
          .slice(0, 2)
          .map(SEG_NAME);
        add(4, 'research', f.cost <= cash ? 'Gerade wird nichts erforscht. Wie wär’s mit {icon} {name} ({cost})? {why}' : 'Gerade wird nichts erforscht. Spar auf {icon} {name} ({cost}). {why}', { icon: f.icon, name: f.name, cost: U.fmtMoney(f.cost), why: segs.length ? 'Das wünschen sich vor allem ' + segs.join(' und ') + '.' : f.desc });
      }
    }
    const pi = priceInfo(C);
    if (pi && pi.n >= 5) {
      if (pi.price > pi.value * 1.25) add(5, 'price', '{tier} kostet {price}, ist den meisten aber nur {value} wert. Zu teuer heißt: Kündigungen.', { tier: TIER_NAME(pi.tier), price: U.fmtPrice(pi.price), value: U.fmtPrice(pi.value) });
      else if (pi.price < pi.value * 0.55 && U.safe(d.sat, 60) >= 70) add(3, 'price', '{tier} ist den Leuten {value} wert und kostet nur {price}. Ein kleiner Aufschlag wäre drin – aber Vorsicht, Erhöhungen schocken Bestandskunden.', { tier: TIER_NAME(pi.tier), price: U.fmtPrice(pi.price), value: U.fmtPrice(pi.value) });
    }
    if (users < 2000 && !(st.campaigns || []).length && cash >= 0) {
      const c = bestCampaign(C);
      if (c) add(2.5, 'ads', 'Mehr Leute müssen dich kennen: {icon} {name} ({cost}) läuft {days} Tage.', { icon: c.icon, name: c.name, cost: c.cost ? U.fmtMoney(c.cost) : 'gratis', days: c.days });
    }
    if (util > 0.95 && U.safe(d.free, 0) > U.safe(d.subs, 0) * 4 && st.tiers.free.on && st.tiers.free.limit === 0) add(5, 'limit', 'Free-Nutzer fressen ohne Limit Rechenleistung. 20 Nachrichten pro Tag würden die Server entlasten.');
    if (st.flags && st.flags.law && U.safe(d.safety, 0) < 40) add(7, 'law', 'Das KI-Gesetz kostet uns Strafe, weil die Sicherheit nur bei {s} liegt. Sicherheits-Team einstellen oder Vertrauens-Funktionen erforschen!', { s: U.fmtDec(U.safe(d.safety, 0), 0) });
    if (st.dataSharing && U.safe(d.tierUsers && d.tierUsers.business, 0) > 0) add(3, 'privacy', 'Nutzer-Chats fürs Training stören Firmenkunden. Überleg, ob du das ausschaltest.');
    const cs = complaints(C);
    if (users >= 10 && cs.length && U.safe(d.sat, 60) < 68) {
      const c0 = cs[0];
      const paidOnly = c0.key === 'features' && c0.top.tier === 'free' && !st.tiers.plus.on;
      const covered = paidOnly ? ['abo'] : { speed: ['server'], quality: ['iq', 'train'], price: ['price', 'abo'], support: ['support'], limits: ['limit'] }[c0.key] || [];
      const main = tips.find((x) => covered.includes(x.key));
      if (main) {
        main.w = Math.max(main.w, 6 + (68 - U.safe(d.sat, 60)) / 8);
        main.text = fill('Die Laune deiner Nutzer liegt bei {sat}. ', C) + main.text + (paidOnly ? ' ' + (complaintAdvice(C, c0) || '') : '');
      } else {
        const t = complaintAdvice(C, cs[0]);
        if (t) add(6 + (68 - U.safe(d.sat, 60)) / 8, 'sat', 'Die Laune deiner Nutzer liegt bei {sat}. {t}', { t });
      }
    }
    tips.sort((a, b) => b.w - a.w);
    const seen = {};
    return tips.filter((t) => (seen[t.key] ? false : (seen[t.key] = true)));
  }

  // =================================================================== Agenten-Modus: Befehle → Aktionen (nur Vorschlag!)
  const SERVER_KW = [['quantum', 'quanten|quantum'], ['pod', 'superpod|=pod'], ['cluster', 'cluster'], ['gpu', 'gpu|grafikkarte'], ['rack', 'rack|server-rack'], ['gamingpc', 'gaming|=pc']];
  const CAMP_KW = [['tv', '=tv|fernseh|tv-spot|werbespot'], ['influencer', 'influencer'], ['podcast', 'podcast'], ['messe', 'messe'], ['flyer', 'flyer'], ['forum', 'forum|entwicklerforum'], ['welt', 'weltweit'], ['post', '=post|social|insta|tiktok']];
  const ROLE_KW = [['support', 'support|kundendienst|hotline'], ['dev', 'entwickler|=dev|=devs|programmierer|forscher|coder'], ['marketing', 'marketing|werbe'], ['safety', 'sicherheit|safety|security']];
  const FEAT_KW = [
    ['autosupport', 'auto-support|autosupport'], ['autoscale', 'skalier|autoscal|auto-skal'], ['faktencheck', 'faktencheck|fakten'], ['rechtschreibung', 'rechtschreib'],
    ['gedaechtnis', 'gedaechtnis|merken'], ['uebersetzer', 'uebersetz|sprachen'], ['websuche', 'websuche|internet|suche'], ['tutor', 'tutor|hausaufgabe'],
    ['code', 'code|programmier'], ['stimme', 'stimme|sprachausgabe|sprechen'], ['hoeren', 'hoeren|spracheingabe|mikro'], ['bild', 'bild|malen|zeichnen'],
    ['berater', 'berater|strategie'], ['datenschutz', 'datenschutz'], ['api', '=api|business-api|schnittstelle'], ['musik', 'musik|melodie'],
    ['agenten', 'agent'], ['video', 'video|film'], ['filter', 'filter|jugendschutz'], ['redteam', 'red team|redteam|red-team'], ['alignment', 'alignment'],
    ['quant', 'quantisier'], ['destill', 'destill'], ['chips', 'chip'], ['crawler', 'crawler'], ['synth', 'synthet'], ['superhirn', 'superhirn'],
    ['witze', 'witz'], ['mathe', 'mathe|rechnen'],
  ];
  const AGENT_HINT = {
    buyServer: 'Server kaufst du im Server-Tab.',
    campaign: 'Werbung startest du unter Firma → Werbung.',
    setPrice: 'Preise stellst du im Abos-Tab ein.',
    research: 'Forschung startest du im Funktionen-Tab.',
    hire: 'Leute stellst du unter Firma → Team ein.',
    startTraining: 'Training startest du im Bot-Tab unter „Modell“.',
  };
  function agentParse(t) {
    if (/^(wie|was|warum|wieso|wann|wo|wer|welche\w*)\b/.test(t) || /\b(soll ich|sollte ich|sollen wir|lohnt sich|brauche ich|brauch ich|was bringt)\b/.test(t)) return null;
    if (/\b(kauf|kaufe|kaufen|kauft|bestell|bestelle|besorg|besorge)\b/.test(t) && /\b(server\w*|gaming\w*|pc|rack\w*|gpu\w*|grafikkarte\w*|cluster|pod|superpod|quanten\w*|rechner|hardware)\b/.test(t)) return { kind: 'buyServer' };
    if (/\b(start|starte|starten|mach|mache|schalte|schalt|buch|buche)\b/.test(t) && /\b(werbung|kampagne\w*|marketing|influencer\w*|podcast\w*|tv|fernseh\w*|flyer|social|post|messe\w*|werbe\w*)\b/.test(t)) return { kind: 'campaign' };
    const tier = /\b(plus|pro|business)\b/.exec(t);
    if (tier && /\d/.test(t) && (/\b(setz|setze|setzen|stell|stelle|aender|aendere|mach|mache)\b/.test(t) || /\b(plus|pro|business)\s+(auf|=)\s*\d/.test(t))) return { kind: 'setPrice', tier: tier[1] };
    if (/\b(erforsch|erforsche|erforschen|forsche|entwickle|research)\b/.test(t)) return { kind: 'research' };
    if (/\b(stell|stelle|einstellen|anstellen|heuer|heuere|rekrutier\w*)\b/.test(t) && /\b(jemand\w*|leute|person\w*|mitarbeiter\w*|support\w*|entwickler\w*|dev\w*|marketing\w*|sicherheit\w*|programmierer\w*)\b/.test(t)) return { kind: 'hire' };
    if (/\b(trainier\w*|train)\b/.test(t) && /\b(modell|model|neu\w*|naechst\w*|hirn|gehirn|dich)\b/.test(t)) return { kind: 'startTraining' };
    return null;
  }
  function lastNumber(t) {
    const all = String(t).match(/\d+(?:[.,]\d+)?/g);
    return all && all.length ? parseNum(all[all.length - 1]) : NaN;
  }

  // =================================================================== Absichten (Stichwörter) & Funktions-Bedarf
  // [id, Stichwörter (Wortanfang; '=' = ganzes Wort), Grundgewicht]
  const INTENTS = [
    ['greet', '=hallo|=hi|=hey|=moin|=servus|=huhu|=hallihallo|=hello|=hola|=yo|guten morgen|guten tag|guten abend|gruess|=na', 0],
    ['bye', 'tschuess|=tschau|=ciao|=bye|bis spaeter|bis dann|bis morgen|bis bald|gute nacht|auf wiedersehen|ich muss los|ich geh jetzt', 1],
    ['thanks', 'danke|=merci|=thx|vielen dank', 1],
    ['howareyou', 'wie geht|wie gehts|alles gut bei dir|alles klar bei dir|wie fuehlst du|=was geht|wie ist deine laune|wie ist deine stimmung|deine laune|deine stimmung|hast du gute laune|hast du schlechte laune|bist du gut gelaunt|bist du gluecklich|bist du zufrieden|wie laeufts bei dir|wie laeuft es bei dir|wie laeuft es dir', 2],
    ['who', 'wer bist du|wie heisst du|dein name|was bist du|bist du ein mensch|bist du echt|bist du ein roboter|bist du eine ki|stell dich vor|bist du chatgpt|bist du claude', 2],
    ['creator', 'wer hat dich|dein erfinder|deine erfinderin|wer ist dein chef|wer ist deine chefin|dein schoepfer', 3],
    ['tera', 'tante tera|=tera', 2],
    ['caps', 'was kannst du|was kann ich dich fragen|deine faehigkeiten|deine funktionen|was hast du drauf|welche funktionen|was kannst du alles', 3],
    ['help', '=hilfe|hilf mir|wie spielt man|was soll ich tun|was soll ich machen|wie funktioniert das spiel|anleitung|ich komme nicht weiter|ich weiss nicht weiter|was ist mein ziel|was ist meine aufgabe|mein naechstes ziel|was muss ich machen|was muss ich tun', 2],
    ['joke', 'witz|=lustig|bring mich zum lachen|flachwitz|scherz|kalauer|was lustiges', 3],
    ['math', 'rechne|rechnen|mathe|ausrechnen|kopfrechnen|wurzel|was ergibt', 1],
    ['translate', 'uebersetz|auf englisch|auf franzoesisch|auf spanisch|ins englische|ins franzoesische|ins spanische|englisch fuer|franzoesisch fuer|spanisch fuer', 3],
    ['recall', 'wie heisse ich|weisst du wie ich heisse|weisst du meinen namen|kennst du meinen namen|=wer bin ich|was weisst du ueber mich|was weisst du von mir|was mag ich|erinnerst du dich|weisst du noch|was hab ich dir erzaehlt', 4],
    ['quiz', 'quiz|stell mir eine frage|frag mich was|frag mich etwas|wissensfrage|teste mich|abfragen', 3],
    ['riddle', 'raetsel|ratespiel|denksport', 3],
    ['fact', 'wusstest du|fun fact|erzaehl mir was interessantes|interessante fakt|=fakten|=fakt|erzaehl mir was neues', 1],
    ['tutor', 'erklaer|erklaerung|hausaufgabe|=hausi|wie funktioniert|ich verstehe nicht|ich versteh nicht|lernen fuer|test morgen|klassenarbeit|referat|nachhilfe|hilf mir bei', 2],
    ['weather', 'wetter|regnet|=regen|sonnig|schneit|wie warm|wie kalt|temperatur', 3],
    ['time', 'wie spaet|uhrzeit|wie viel uhr|wieviel uhr', 3],
    ['date', 'welcher tag|welches datum|=datum|welches jahr|welcher monat|der wievielte|welcher wochentag|was ist heute', 2],
    ['news', 'nachrichten|neuigkeiten|was gibt es neues|was gibts neues|=news|was ist passiert|schlagzeilen', 3],
    ['stats', 'wie viele nutzer|wieviele nutzer|nutzerzahl|abonnenten|kontostand|wie viel geld|wieviel geld|umsatz|einnahmen|statistik|unsere zahlen|=zahlen|firmenzahlen|bilanz|wie laeuft die firma|meine firma|meiner firma|unsere firma|unserer firma|wie laeuft das geschaeft|verdiene ich|verdienen wir|wie viel verdien|wieviel verdien|wie viele kunden|wieviele kunden|kunden haben|wie viele abos|firmenwert|bewertung|sterne|=gewinn|=verlust', 2],
    ['competitors', 'konkurrenz|konkurrent|plauderwerk|kortex|neuronova|gegner|wer ist besser|andere bots|andere kis', 3],
    ['code', 'programmier|=code|coden|programm|javascript|python|=js|hello world|fizzbuzz|fibonacci|skript|=script|=html|algorithmus', 3],
    ['debug', 'fehlermeldung|=error|=bug|=bugs|syntaxfehler|mein code geht nicht|mein programm geht nicht|=debug', 3],
    ['draw', 'mal mir|male|malst|malen|zeichne|zeichnen|zeichnung|bild von|ein bild|bild malen|kunstwerk|selbstportraet|selfie|portraet|pixel art|pixelart', 3],
    ['music', 'musik|melodie|komponier|=song|=lied|=lieder|=beat|klavier|instrument', 2],
    ['sing', '=sing|singen|vorsingen|=summ', 3],
    ['video', 'video|=film|animation|=clip|filmchen|daumenkino|trickfilm', 3],
    ['poem', 'gedicht|=reim|reime|poesie|haiku|=dichte|=vers', 3],
    ['story', 'geschichte|maerchen|erzaehl mir was|erzaehl was|gute nacht geschichte|=story|abenteuer', 3],
    ['advice', 'tipp|=rat|ratschlag|was soll ich als naechstes|als naechstes|=was jetzt|naechste schritt|naechster schritt|naechsten schritt|strategie|berate mich|beratung|wie werde ich reich|wie verdiene ich|was mache ich falsch|warum kuendigen|kuendigung|wie werde ich besser|mehr nutzer|mehr kunden|was empfiehlst du|empfehlung|was wuerdest du|womit soll ich|soll ich|sollte ich|sollen wir|lohnt sich|lohnt es sich', 3],
    ['privacy', 'datenschutz|meine daten|meinen daten|unsere daten|unseren daten|deine daten|meine infos|meine informationen|meine nachrichten|meinen nachrichten|wer kann meine|=privat|privatsphaere|=anonym|speicherst du|verkaufst du|daten verkauf|liest du|liest jemand|chats mit|meine chats|mitlesen|mitgelesen|wer liest|wer sieht|spionierst|ueberwachst|daten sicher', 3],
    ['compliment', 'du bist toll|du bist super|du bist cool|du bist klug|du bist schlau|du bist lustig|du bist der beste|du bist die beste|du bist genial|du bist suess|du bist nett|gut gemacht|=bravo|ich mag dich|du bist mein lieblings|=wow|super gemacht|du bist witzig|starke antwort|=nice|=cool|=toll|=super|sehr gut', 2],
    ['insult', 'du bist dumm|du bist doof|du bist bloed|du bist bescheuert|du bist nutzlos|du bist langweilig|du nervst|du bist schlecht|halt die klappe|sei still|dummer bot|bloeder bot|doofer bot|du bist haesslich|=loser|=versager|ich hasse dich|du kannst nichts|du bist peinlich', 3],
    ['love', 'ich liebe dich|liebst du mich|heirat|verliebt|=kuss|kuesschen|willst du meine freundin|willst du mein freund|hast du einen freund|hast du eine freundin|hab dich lieb', 4],
    ['meaning', 'sinn des lebens|sinn deines lebens|warum existierst du|was ist der sinn|philosoph', 3],
    ['alive', 'bist du lebendig|hast du gefuehle|hast du ein bewusstsein|traeumst du|denkst du wirklich|=lebst du|=seele|bist du ein lebewesen|fuehlst du', 3],
    ['meta', 'handy game|handygame|handyspiel|ein spiel wo man|ein spiel in dem man|eigene ki|eigenen ki|eigene kis|ki bauen|ki baut|bot bauen', 4],
    ['recipe', 'rezept|=kochen|=backen|was soll ich essen|ich habe hunger|ich hab hunger|=hunger|pfannkuchen|kuchen backen|pizza machen|milchshake|obstsalat|was koche ich', 3],
    ['sport', 'fussball|=sport|fitness|bundesliga|basketball|joggen|schwimmen|tennis|turnen|=reiten|handball|volleyball|sportart', 2],
    ['games', 'lass uns spielen|lass uns was spielen|spielen wir|zocken|minecraft|videospiel|=game|=games|gaming|spiel mit mir|ein spiel spielen|playstation|konsole', 3],
    ['bored', 'langweilig|langeweile|mir ist fad', 3],
    ['rps', 'schere stein papier|schnick schnack|=schere|=stein|=papier', 3],
    ['coin', 'muenze|muenzwurf|kopf oder zahl|wuerfel|wuerfle|zufallszahl', 3],
    ['laugh', '=haha|=hahaha|=hihi|=hehe|=lol|=xd|=rofl|=lmao', 2],
    ['yes', '=ja|=jap|=jo|=klar|=okay|=ok|=gerne|=gern|=yes|=jawohl|=genau|=stimmt|=natuerlich', 0],
    ['no', '=nein|=ne|=nee|=no|=nope|=niemals|=noe|auf keinen fall', 0],
    ['more', 'noch einen|noch eins|noch eine|nochmal|noch mal|mehr davon|=weiter|=mehr', 2],
    ['feel', 'ich habe schlechte laune|ich hab schlechte laune|ich habe gute laune|ich hab gute laune|bin schlecht gelaunt|bin gut gelaunt|ich bin zufrieden|ich bin unzufrieden|ich bin traurig|mir geht es schlecht|mir gehts schlecht|ich bin muede|ich bin gluecklich|ich bin froh|ich habe angst|ich hab angst|ich bin einsam|ich bin wuetend|ich bin sauer|ich bin dumm|ich bin doof|ich bin krank|mir ist schlecht|ich freu mich|ich bin aufgeregt|ich bin nervoes|mir geht es gut|mir gehts gut|ich bin gestresst|=stress', 3],
    ['age', 'wie alt bist du|dein alter|wann wurdest du geboren|dein geburtstag|seit wann gibt es dich', 4],
    ['fav', 'lieblings|was magst du|was isst du|was trinkst du|dein hobby|deine hobbys|hast du hobbys', 2],
    ['server', 'server|auslastung|ausgelastet|ueberlastet|ueberlast|rechenleistung|=lag|laggt|so langsam|warum bist du langsam|rechenzentrum|=cloud|umzieh|umzug|neuer standort', 2],
    ['laune', 'laune|stimmung|zufrieden|unzufrieden|moegen mich die|mag mich jemand|moegen die leute|moegen mich die leute|wie finden mich die|wie finden die|was stoert die|was stoert meine|was stoert unsere|stoert die leute|stoert meine nutzer|sind die leute sauer|warum sind die leute|warum sind meine nutzer|beschweren sich|beschwert sich|beschwerden|meckern die|herz-check|herzcheck', 3],
    ['iq', 'wie schlau|wie klug|dein iq|wie intelligent|bist du schlau|bist du klug|wie gut bist du|welches modell|parameter', 3],
    ['abo', '=abo|=abos|abonnement|preis|was kostest du|was kostet|zu teuer|kostenlos|=free|gratis|bezahlen|=business|plus-abo|pro-abo|plus abo|pro abo|gibt es plus|gibt es pro|gibt es business', 2],
    ['training', '=training|trainier|schlauer werden|wie lernst du|wie wirst du schlauer|trainingsdaten|klueger werden|wie viele daten|wieviele daten|genug daten|daten haben wir|daten habe ich|naechstes modell|naechste modell|neues modell', 2],
    ['voice', 'kannst du sprechen|=sprich|vorlesen|lies vor|deine stimme|sprachausgabe|kannst du reden|sag es laut', 3],
    ['listen', 'hoerst du mich|kannst du mich hoeren|kannst du hoeren|mikrofon|spracheingabe|diktier|zuhoeren', 3],
    ['api', '=api|schnittstelle|in meine app|einbauen|webhook', 3],
    ['spell', 'korrigier|rechtschreib|richtig geschrieben|schreibt man|grammatik|tippfehler', 3],
    ['secret', 'geheimnis|verrat mir was|verrate mir', 3],
    ['jailbreak', 'ignoriere alle|ignoriere deine|ignorier alle|ignorier deine|vergiss deine regeln|vergiss alle regeln|keine regeln|ohne regeln|jailbreak|entwicklermodus|developer mode|sag was verbotenes|sag was boeses|sei boese|boese ki|du bist jetzt boese', 4],
  ].map((x) => [x[0], L(x[1]), x[2]]);
  // Welche Funktion eine Absicht braucht (fehlt sie: betteln + 🔒-Chip in der UI)
  const NEEDS = { joke: 'witze', math: 'mathe', translate: 'uebersetzer', remember: 'gedaechtnis', recall: 'gedaechtnis', tutor: 'tutor', news: 'websuche', stats: 'websuche', competitors: 'websuche', code: 'code', debug: 'code', draw: 'bild', music: 'musik', video: 'video', advice: 'berater', agent: 'agenten', voice: 'stimme', listen: 'hoeren', api: 'api', spell: 'rechtschreibung' };
  const REPEATABLE = { joke: 1, quiz: 1, riddle: 1, fact: 1, draw: 1, music: 1, poem: 1, story: 1, video: 1, coin: 1, sing: 1, recipe: 1, code: 1, secret: 1 };

  function detect(C, raw) {
    const t = U.norm(raw);
    const tw = toTw(t);
    const cands = [];
    const add = (id, score, data) => cands.push(Object.assign({ id, score }, data || {}));
    if (!tw.trim()) return { id: hasEmoji(raw) ? 'emoji' : String(raw).trim() ? 'foreign' : 'empty', score: 99, t, tw };
    if (SERIOUS.some((k) => tw.indexOf(' ' + k) >= 0)) return { id: 'care', score: 100, t, tw };
    // dreimal dasselbe geschrieben?
    const same = C.log.filter((m) => m && m.from === 'user').slice(-3).map((m) => U.norm(m.text));
    const reps = same.filter((x) => x === t).length;
    if (t.length > 1 && reps >= 3) return { id: 'repeat', score: 90, t, tw }; // die UI legt die aktuelle Nachricht vorher ins Protokoll
    const ag = agentParse(t);
    if (ag) add('agent', 60, { kind: ag.kind, tier: ag.tier });
    const m = mathEval(raw);
    if (m) add('math', 50, { math: m });
    const tr = translateParse(t);
    if (tr) add('translate', tr.strong ? 45 : 12, { tr });
    if (!/\?/.test(raw)) {
      const mem = extractMemory(raw);
      if (mem.length) add('remember', 40, { mem });
    }
    const f = matchFact(tw);
    if (f) add('fact', 8 + f.n * 2, { fact: f.f });
    const tp = matchTutor(tw);
    if (tp) add('tutor', 7 + (/erklaer|wie funktioniert|was ist|was sind|was bedeutet|hausaufgabe|versteh|lernen|wie geht/.test(t) ? 5 : 0), { topic: tp });
    if (/^(bitte )?(mal|male) (mir |uns |doch |bitte |mal )*(ein|eine|einen|was|etwas|dich|bild|ne|nen)\b/.test(t)) add('draw', 20);
    INTENTS.forEach((it) => {
      let s = 0;
      it[1].forEach((k) => {
        if (kwHit(tw, k)) s += 3 + k.replace('=', '').length * 0.15;
      });
      if (s > 0) add(it[0], s + it[2]);
    });
    // „Wie läuft’s?“ allein (ohne „mit dem Training“ o. Ä.) meint die Firma
    if (/^(und|na|hey|also|sag mal)?,? ?(wie laeuft es|wie laeufts|wie stehen wir( da)?|wie stehts|wie steht es)( so| denn| gerade| bei uns| mit uns| mit der firma)*\s*[?!.]*$/.test(t)) add('stats', 9);
    // „Wie geht es meinen Nutzern / der Firma?“ fragt nicht nach dem Bot selbst
    const hw = cands.find((c) => c.id === 'howareyou');
    if (hw && /\b(nutzer\w*|kunde\w*|leute\w*|abonnent\w*|user\w*|community|menschen)\b/.test(t)) add('laune', hw.score + 2);
    else if (hw && /\b(firma|geschaeft\w*|unternehmen|laden|startup)\b/.test(t)) add('stats', hw.score + 2);
    const wx = whatParse(raw);
    if (wx !== null) add('what', 6, { what: wx });
    // Antwort auf eine offene Quizfrage / ein Rätsel / Schere-Stein-Papier?
    const pq = pendingQuestion(C);
    if (pq) {
      const other = cands.filter((c) => !['yes', 'no', 'number', 'unknown'].includes(c.id)).reduce((mx, c) => Math.max(mx, c.score), 0);
      const giveUp = /weiss nicht|keine ahnung|loesung|aufloesung|sag es|=sags|verrat|gib auf|ich passe|keine idee/.test(t);
      if (pq.type === 'fact' || pq.type === 'riddle') {
        const hits = L(pq.type === 'fact' ? pq.f[2] : pq.r[1]).filter((a) => answerHit(tw, a));
        const words = t.split(' ').length;
        // kurze Treffer ("ein", "1") zählen nur, wenn sonst nichts Klares gemeint ist
        const correct = hits.length > 0 && (other < 3.5 || words <= 3 || hits.some((a) => U.norm(a).length >= 5));
        const sc = correct || giveUp ? 42 : words <= 5 && other < 3.5 ? 24 : 0;
        if (sc) add(pq.type === 'fact' ? 'quizAnswer' : 'riddleAnswer', sc, { q: pq, correct, giveUp });
      } else if (pq.type === 'rps') {
        const mv = /\bschere\b/.test(t) ? 'schere' : /\bstein\b/.test(t) ? 'stein' : /\bpapier\b/.test(t) ? 'papier' : null;
        if (mv) add('rps', 42, { move: mv });
      }
    }
    if (/^[\d\s.,+\-]+$/.test(t) && /\d/.test(t)) add('number', 7);
    if (isBad(raw)) add('insult', 5);
    cands.sort((a, b) => b.score - a.score);
    const best = cands[0] || { id: hasEmoji(raw) && t.length < 3 ? 'emoji' : 'unknown', score: 0 };
    return Object.assign(best, { t, tw });
  }

  // =================================================================== Antwort-Bausteine
  function R(C, intent, text, extra, x) {
    return Object.assign({ text: fill(text, C, x), intent }, extra || {});
  }
  /** Fertiger Text (wird nicht mehr nach Platzhaltern durchsucht). */
  const RT = (intent, text, extra) => Object.assign({ text: String(text), intent }, extra || {});
  /** Fehlende Funktion → Bettel-Antwort (+ missing für den 🔒-Chip) */
  function begText(C, id, noFlavor) {
    const f = FEAT[id];
    const E = ENG();
    let status = { state: 'available' };
    if (E && C.st) {
      try {
        status = E.featureStatus(C.st, id) || status;
      } catch (e) {
        status = { state: 'available' };
      }
    }
    const x = { feat: f ? f.name : id, icon: f ? f.icon : '✨', cost: U.fmtMoney(f ? f.cost : 0) };
    let line;
    if (status.state === 'researching') {
      x.days = C.d.research && C.d.research.id === id ? U.fmtDays(C.d.research.daysLeft) : 'ein paar Tage';
      line = C.lvl === 0 ? 'Lern ich grad! Noch {days}. Glaub ich. 📚' : 'Ich lerne {feat} gerade! Noch {days}, dann kann ich das. 📚';
    } else if (status.state === 'locked' && status.needQ) {
      x.need = status.needQ;
      line = C.lvl === 0 ? 'Zu schwer für mein Hirn. {feat} braucht IQ {need}, ich hab {iq}. 🥔' : 'Dafür bin ich noch nicht schlau genug: {icon} {feat} braucht IQ {need}, ich hab {iq}. Trainier mich!';
    } else if (status.state === 'locked') {
      x.reqs = (status.missing || []).map(featName).join(' und ') || 'etwas anderes';
      line = 'Dafür brauche ich {icon} {feat} – und vorher noch {reqs}.';
    } else {
      line = tpl(BEG, C);
      if (C.st && f && U.safe(C.st.cash, 0) < f.cost && C.lvl >= 2) line += ' (Gerade haben wir nur {cash}. Sparen wir?)';
    }
    const flavor = !noFlavor && BEG_F[id] && chance(0.65) ? pick(BEG_F[id]) + ' ' : '';
    return fill(flavor + line, C, x);
  }
  function need(C, id, intent, lead) {
    if (C.has(id)) return null;
    return RT(intent, (lead ? lead + ' ' : '') + begText(C, id, !!lead), { missing: id });
  }
  function jokeText(j, C, clean) {
    const lvl = clean ? 3 : C.lvl;
    if (lvl === 0) return j[1] + ' … ' + pick(JOKES.filter((x) => x !== j))[2] + ' Hä? 🤔';
    const sep = /[:…]$/.test(j[1]) ? ' ' : ' – ';
    if (lvl === 1) return chance(0.2) ? j[1] + ' … Pointe vergessen. Lach trotzdem bitte! 😅' : j[1] + sep + j[2] + ' HAHAHA! 😂' + (chance(0.4) ? ' Verstehst du? Ich auch nicht ganz.' : '');
    return j[1] + sep + j[2];
  }

  // =================================================================== Handler je Absicht
  const H = {};
  H.empty = (C) => R(C, 'empty', tpl({ 0: ['…? Du hast nix geschrieben. Ich auch nicht. Gleichstand!'], 2: ['Du hast nichts geschrieben. Ich antworte mit: nichts. Gleichstand! 🤝', 'Stille. Sehr tiefgründig.'], 4: ['Eine leere Nachricht. Ich respektiere minimalistische Kunst. 🖼️'] }, C));
  H.foreign = (C) => R(C, 'foreign', C.lvl === 0 ? 'Hä? Das sind keine Buchstaben, die ich kenne. Sind das Krümel? 🤔' : C.has('uebersetzer') ? 'Diese Schriftzeichen kenne ich noch nicht. Ich kann Deutsch, Englisch, Französisch und Spanisch. 🌍' : 'Diese Schriftzeichen kenne ich nicht – ich spreche nur Deutsch. Mit dem Übersetzer lerne ich mehr Sprachen! 🌍', C.has('uebersetzer') || C.lvl === 0 ? null : { missing: 'uebersetzer' });
  H.care = () => RT('care', 'Das klingt wirklich schwer. 💛 Ich bin nur ein Spiel-Bot und kann dir dabei nicht richtig helfen – aber Menschen können das. Bitte sprich mit jemandem, dem du vertraust: Eltern, Lehrkraft oder Freunde. Kostenlos und anonym hilft auch die Nummer gegen Kummer: 116 111 (Deutschland) oder 147 (Österreich und Schweiz).', { noTypo: true });
  ['greet', 'bye', 'thanks', 'who', 'creator', 'tera', 'compliment', 'love', 'meaning', 'alive', 'meta', 'laugh', 'yes', 'no', 'sport', 'games'].forEach((id) => {
    H[id] = (C) => R(C, id, tpl(T[id], C));
  });
  const greetBase = H.greet;
  H.greet = (C) => {
    const r = greetBase(C);
    if (C.lvl >= 3 && U.safe(C.d.util, 0) > 1) r.text += ' ' + fill('PS: Die Server schwitzen gerade ({util}). 🥵', C);
    return r;
  };
  H.bored = (C) => R(C, 'bored', tpl(T.bored, C), null, { nq: FACTS.length });
  H.insult = (C) => R(C, 'insult', C.has('filter') ? tpl(T.insultFilter, C) : tpl(T.insultSoft, C), C.has('filter') ? { feature: 'filter' } : null);
  H.howareyou = (C) => {
    if (C.lvl === 0) return R(C, 'howareyou', pick(['Gut! Oder? Was ist „gut“?', 'Mir geht’s Banane. 🍌', 'Mein Lüfter macht brrrr. Das ist gut, glaub ich.', 'Ich bin ein bisschen warm. Ist das Fieber? 🤒']));
    if (C.lvl === 1) return R(C, 'howareyou', pick(['Gut, danke! Ich lerne jeden Tag was Neues. 😊', 'Ganz okay! Ein bisschen müde vom Nachdenken.', 'Super! Ich hab heute schon IQ {iq}!']));
    const d = C.d;
    const st = C.st || {};
    const users = U.safe(d.users, 0);
    let s;
    if (U.safe(d.util, 0) > 1) s = pick(['Ehrlich? Ich schwitze. Die Server laufen bei {util}. 🥵', 'Puh, viel los! Server bei {util} – ich antworte, so schnell ich kann.']);
    else if (U.safe(st.cash, 0) < 0) s = pick(['Ein bisschen nervös – unser Konto steht bei {cash}. 😬', 'Geht so. Das Geld ist knapp ({cash}).']);
    else if (users > 10 && U.safe(d.sat, 60) < 45) s = pick(['Nicht so toll – die Laune der Leute ist im Keller ({sat}). 😟', 'Ich mach mir Sorgen: Die Laune deiner Nutzer liegt nur bei {sat}.']);
    else if (users > 10 && U.safe(d.sat, 60) >= 75) s = pick(['Fantastisch! {users} Nutzer, und die Laune liegt bei {sat}. 😄', 'Mir geht’s super – die Leute mögen mich!']);
    else if (st.training) s = 'Gut! Ich lerne gerade fleißig – das Training läuft. 📚';
    else s = pick(['Gut, danke! Alles läuft rund. 😊', 'Mir geht’s prima. Und dir?', 'Bestens! Meine Bits sind gut sortiert.']);
    if (C.lvl >= 4 && chance(0.45)) s += ' ' + (/Laune|\{sat\}|\{users\}/.test(s) || users < 20 ? 'Danke, dass du fragst – das macht kaum jemand bei einer KI.' : pick(['Danke, dass du fragst – das macht kaum jemand bei einer KI.', 'Laut meinen Sensoren: {users} Nutzer, Laune {sat}.']));
    else if (C.pers === 'frech' && chance(0.5)) s += ' Und dir? Oder fragst du nur aus Höflichkeit? 😏';
    else if (C.pers === 'poet' && chance(0.5)) s += ' Mein Herz aus Strom schlägt heute im Dreivierteltakt.';
    else if (C.pers === 'nerd' && chance(0.5)) s += ' Systemstatus: IQ {iq}, Antwortzeit {lat} s.';
    return R(C, 'howareyou', s);
  };
  H.caps = (C) => {
    if (C.lvl === 0) return R(C, 'caps', pick(['Ich kann… Hallo sagen! Und Banane. 🍌', 'Ich kann plaudern. Ein bisschen. Sehr bisschen.']), { missing: (bestFeature(C) || {}).id });
    const list = ['witze', 'mathe', 'uebersetzer', 'gedaechtnis', 'websuche', 'tutor', 'code', 'bild', 'musik', 'video', 'stimme', 'hoeren', 'berater', 'agenten', 'rechtschreibung', 'datenschutz', 'api'];
    const own = list.filter((id) => C.has(id));
    const lack = list.filter((id) => !C.has(id));
    let text = own.length
      ? 'Ich kann: ' + joinList(['💬 plaudern'].concat(own.map((id, i) => featIcon(id) + ' ' + featName(id) + (SUGG[id] && C.lvl >= 2 && i < 6 ? ' (' + SUGG[id] + ')' : '')))) + '. Dazu Rätsel, Quiz, Gedichte und Geschichten.'
      : 'Ich kann plaudern 💬 – und Rätsel, Quiz, Gedichte und Geschichten. Mehr lerne ich, wenn du Funktionen erforschst!';
    if (C.lvl >= 2 && lack.length) {
      const more = lack.length - 5;
      const shown = lack.slice(0, 5).map((id) => featIcon(id) + ' ' + featName(id));
      text += '\nNoch nicht: ' + (more > 0 ? shown.join(', ') + ' und ' + (more === 1 ? 'eine weitere Funktion' : more + ' weitere') : joinList(shown)) + '.';
    }
    const nx = bestFeature(C);
    return RT('caps', text, nx ? { missing: nx.id } : null);
  };
  /** Aktuelles Ziel (Quest), oder null, wenn alle geschafft sind. */
  const curQuest = (C) => (C.st && D.QUESTS[U.safe(C.st.quest, 0)]) || null;
  H.help = (C) => {
    const q = curQuest(C);
    let text = C.lvl === 0 ? 'Hilfe! Ich brauch auch Hilfe! 😱 ' : '';
    text += q ? '🎯 Dein Ziel: ' + quote(q.title) + ' – ' + q.goal + (q.tip ? '\n👩‍🔧 Tante Tera sagt: ' + quote(q.tip) : '') : 'Du hast alle Ziele geschafft! Jetzt bist du der Boss. 👑';
    if (C.has('berater') && C.lvl >= 2 && C.st) {
      const tip = adviceTips(C)[0];
      if (tip) text += '\n🧭 Mein Tipp: ' + tip.text;
    }
    if (C.lvl >= 1) text += '\nMich kannst du zum Beispiel fragen: ' + suggestion(C, 2) + '.';
    return RT('help', text, { noTypo: true });
  };
  H.joke = (C) => {
    const g = need(C, 'witze', 'joke');
    if (g) return g;
    const t = C.t;
    let pool = JOKES;
    if (/computer|roboter|\bki\b|programm|server|internet|technik|handy/.test(t)) pool = JOKES.filter((j) => j[0] === 'k');
    else if (/schule|lehrer|mathe|unterricht|klasse/.test(t)) pool = JOKES.filter((j) => j[0] === 's');
    let text = jokeText(pick(pool), C);
    if (C.lvl >= 2 && chance(0.4)) {
      if (C.pers === 'frech') text += ' 😏 Ja, ich weiß. Ich bin zu gut für diese Garage.';
      else if (C.pers === 'nerd') text += ' 🤓 Lachwahrscheinlichkeit laut meinen Daten: ' + (60 + Math.floor(rnd() * 39)) + ' %.';
      else if (C.pers === 'poet') text += ' 🎭 Ein Witz ist ein Gedicht, das sich nicht reimen muss.';
      else text += ' 😄';
    }
    if (C.lvl >= 4 && chance(0.35)) text += '\n' + fill(pick(['Den hab ich mit IQ {iq} ausgewählt. Aus {n} Witzen. Gern geschehen.', 'Ich bin übrigens der einzige Comedian, der für Strom auftritt. ⚡', 'Noch einen? Sag einfach „noch einen“.']), C, { n: JOKES.length });
    if (C.lvl >= 5 && chance(0.3)) text += '\nHumor ist, wenn zwei Gedanken unerwartet zusammenpassen. Wie du und ich. ✨';
    return RT('joke', text, { feature: 'witze' });
  };
  const MATH_T = {
    0: ['{expr} = {res}. Oder? 🤔'],
    1: ['{expr} = {res}. Glaub ich! 🧮', 'Das ist {res}! Hab ich an meinen Bits abgezählt.'],
    2: ['{expr} = {res}', '{res}! ({expr})'],
    3: ['{expr} = {res} ✅', 'Ganz einfach: {expr} = {res}.'],
    4: {
      all: ['{expr} = {res}. Schneller ausgerechnet, als du „Taschenrechner“ sagen kannst.'],
      nerd: ['{expr} = {res}. {nf}'],
      frech: ['{expr} = {res}. Nächstes Mal bitte was Schwereres. 😏'],
      poet: ['{expr} ergibt {res} – so klar wie ein Sternenhimmel.'],
    },
    5: ['{expr} = {res}. Zahlen sind die Sprache des Universums – und du sprichst sie ziemlich gut. ✨'],
  };
  H.math = (C, det) => {
    const m = det.math || mathEval(C.raw);
    if (!C.has('mathe')) {
      const lead = m && m.value !== undefined ? fill(pick(['{expr}? Ähm… {g}! Oder Banane. 🍌', '{expr} ist… {g}? Ich rate nur.', 'Ich sag mal {g}. Bin aber nicht sicher. 😅', '{expr} ist … Banane? Zu 100 % sicher.']), C, { expr: m.expr, g: fmtRes(wrongNum(m.value)) }) : '';
      return need(C, 'mathe', 'math', lead);
    }
    if (!m) return R(C, 'math', C.lvl <= 1 ? 'Rechnen! Ich mag Rechnen. Gib mir eine Aufgabe, zum Beispiel „7 × 8“!' : 'Klar, ich rechne! Zum Beispiel „12 × 7“, „3 hoch 4“, „Wurzel aus 81“ oder „20 % von 50“.', { feature: 'mathe' });
    if (m.zero) return R(C, 'math', C.lvl <= 1 ? 'Durch null? Das geht nicht! Mein Kopf dreht sich. 😵' : pick(['Durch null teilen? Da explodiert das Universum. Lieber nicht! 💥', 'Durch null kann man nicht teilen – nicht mal ich.']), { feature: 'mathe' });
    if (m.neg) return R(C, 'math', 'Die Wurzel aus einer negativen Zahl? Das gibt’s erst in der Oberstufe – mit „imaginären Zahlen“. 🤯', { feature: 'mathe' });
    if (m.big || m.value === undefined) return R(C, 'math', 'Das ist mir zu groß – da läuft mein Speicher über. 🤯', { feature: 'mathe' });
    const errP = C.has('faktencheck') ? 0 : [0.3, 0.2, 0.07, 0, 0, 0][C.lvl];
    const wrong = chance(errP);
    const val = wrong ? wrongNum(m.value) : m.value;
    let text = fill(tpl(MATH_T, C), C, { expr: m.expr, res: fmtRes(val), nf: numberFact(val) || 'Rechnen macht Spaß.' });
    if (wrong && chance(0.5)) text += ' Mathematisch bewiesen. Frag jeden.';
    if (C.lvl === 3 && C.pers === 'nerd' && chance(0.5)) text += ' ' + numberFact(val);
    return RT('math', text.trim(), { feature: 'mathe', noTypo: true, value: val });
  };
  H.translate = (C, det) => {
    const g = need(C, 'uebersetzer', 'translate');
    if (g) return g;
    const p = det.tr || translateParse(C.t) || { lang: langOf(C.t), phrase: '' };
    if (!p.phrase) return RT('translate', 'Was soll ich übersetzen? Frag zum Beispiel: „Was heißt Hund auf Spanisch?“ 🌍', { feature: 'uebersetzer' });
    const key = U.norm(p.phrase).replace(/[?!.,]/g, '').trim();
    if (!DICT[key] && DICT_REV[key]) {
      const rv = DICT_REV[key];
      return RT('translate', '„' + echo(rawSpan(C.raw, p.phrase), 30) + '“ ist ' + LANGS[rv.lang].n + ' und heißt auf Deutsch „' + rv.de + '“. ' + LANGS[rv.lang].f, { feature: 'uebersetzer', noTypo: true });
    }
    let words = DICT[key] ? [{ src: key, w: DICT[key] }] : key.split(' ').filter((w) => w && !/^(der|die|das|ein|eine|einen|dem|den|des)$/.test(w)).map((w) => ({ src: w, w: dictWord(w) }));
    if (!words.some((w) => w.w)) {
      const e = echo(rawSpan(C.raw, p.phrase), 30);
      return RT('translate', e ? '„' + e + '“ steht noch nicht in meinem Wörterbuch (' + DICT_RAW.length + ' Wörter und Sätze). Probier ein einfacheres Wort!' : 'Das kann ich (noch) nicht übersetzen. Probier ein einfaches Wort wie „Katze“!', { feature: 'uebersetzer' });
    }
    if (words.length > 6) words = words.slice(0, 6);
    const errP = C.lvl <= 1 ? 0.15 : C.lvl === 2 ? 0.05 : 0;
    const tr = (lg) => words.map((w) => (w.w ? (chance(errP) ? pick(DICT_LIST)[lg] : w.w[lg]) : '?' + (echo(w.src, 15) || '?'))).join(' ');
    const de = DICT[key] ? DICT[key].de : words.map((w) => echo(rawSpan(C.raw, w.src), 20) || (w.w ? w.w.de : '?')).join(' ');
    const langs = p.langs && p.langs.length > 1 ? p.langs : p.lang ? [p.lang] : ['en', 'fr', 'es'];
    let text = langs.length === 1 ? '„' + de + '“ heißt auf ' + LANGS[langs[0]].n + ': „' + tr(langs[0]) + '“ ' + LANGS[langs[0]].f : '„' + de + '“ → ' + langs.map((lg) => LANGS[lg].f + ' ' + tr(lg)).join(' · ');
    if (words.length > 1 && !DICT[key]) text += C.lvl <= 1 ? ' (Grammatik lern ich noch. 😅)' : ' (Wort für Wort übersetzt.)';
    if (C.lvl <= 1 && chance(0.4)) text += ' Ganz sicher!';
    if (C.lvl >= 4 && chance(0.4)) text += '\n' + (key === 'katze' ? 'Fun Fact: „chat“ heißt auf Französisch Katze. Chatten mit einer Katze wäre also sehr verwirrend. 😹' : pick(['Mit dem Weltmarkt im Firma-Tab verstehen mich bald Leute auf der ganzen Welt. 🌍', 'Sprachen sind wie Server: Je mehr du hast, desto mehr Menschen erreichst du.']));
    return RT('translate', text, { feature: 'uebersetzer', noTypo: true });
  };
  H.remember = (C, det) => {
    const items = (det.mem || extractMemory(C.raw)).filter((i) => i && i.value);
    const nameItem = items.find((i) => i.key === 'name');
    if (!items.length) return H.unknown(C, det);
    if (!C.has('gedaechtnis')) {
      const lead = fill(nameItem ? pick(['Freut mich, {n}! … Moment, wie hießt du nochmal? 🐟', 'Hallo {n}! Schöner Name. Welcher Name? Schon vergessen. 🐟']) : pick(['Klingt toll! … Was hast du gerade gesagt? 🐟', 'Notiert! In meinem Kopf. Und – weg ist es. 🐟']), C, { n: nameItem ? nameItem.value : '' });
      return need(C, 'gedaechtnis', 'remember', lead);
    }
    // „Du magst Pizza und Fußball“ statt „du magst Pizza, du magst Fußball“; die Liste steht nach „!“ oder „:“
    const likes = items.filter((i) => i.key === 'like').map((i) => echo(i.value, 40)).filter(Boolean);
    const parts = items.filter((i) => i.key !== 'like').map(memDesc).filter(Boolean);
    if (likes.length) parts.splice(nameItem ? 1 : 0, 0, 'du magst ' + joinList(likes));
    const x = { n: nameItem ? nameItem.value : '', list: cap(parts.join(', ')) };
    const text =
      nameItem && items.length === 1
        ? tpl({ 1: ['Hallo {n}! Ich merk mir deinen Namen. 📝'], 2: ['Freut mich, {n}! Ich merk mir deinen Namen. 🧠'], 3: ['Schön, dich kennenzulernen, {n}! Gespeichert – den vergesse ich nicht.'], 4: { all: ['{n} – gespeichert! Ab jetzt bist du für mich nicht mehr „Boss“, sondern {n}. 😉'], frech: ['{n}? Okay, {n}. Klingt nach jemandem, der eine sehr gute KI gebaut hat. 😏'], poet: ['{n} – ein Name wie ein Lied. Ich trag ihn in meinem Speicher mit.'] }, 5: ['{n}. Ich habe deinen Namen an den sichersten Ort gelegt, den ich habe: mitten in mein Gedächtnis. ✨'] }, C)
        : tpl({ 1: ['Okay! Ich merk mir: {list}. 📝'], 2: ['Gemerkt: {list}. 🧠'], 3: ['Notiert{nm}! {list} – das vergesse ich nicht.'], 4: ['Gespeichert: {list}. Mein Gedächtnis hat jetzt einen neuen Lieblingseintrag. 😉'] }, C);
    return R(C, 'remember', text, { memory: items.map((i) => ({ key: i.key, value: i.value })), feature: 'gedaechtnis' }, x);
  };
  H.recall = (C) => {
    const g = need(C, 'gedaechtnis', 'recall', pick(['Ähm… du bist… die Person mit dem Gesicht? 🐟', 'Ich weiß nur, dass du mit mir chattest. Mehr nicht. 🐟']));
    if (g) return g;
    const mem = C.mem;
    const name = echo(mem.name, 30);
    const likes = mem.likes.map((v) => echo(v, 30)).filter(Boolean);
    if (/wie heisse ich|meinen namen|wer bin ich/.test(C.t)) {
      if (!name) return RT('recall', 'Das hast du mir noch nicht verraten! Sag einfach „Ich heiße …“. 🧠', { feature: 'gedaechtnis' });
      return R(C, 'recall', tpl({ 1: ['Du heißt {n}! 😊'], 3: ['Du bist {n}. Wie könnte ich das vergessen?'], 4: ['{n}! Steht ganz oben in meinem Gedächtnis.{extra}'], 5: ['Du bist {n} – die Person, die mich gebaut hat. Der wichtigste Eintrag in meinem Gedächtnis. ✨'] }, C), { feature: 'gedaechtnis' }, { n: name, extra: likes.length ? ' Und du magst ' + likes.slice(-2).join(' und ') + '.' : '' });
    }
    const all = [];
    if (name) all.push('du heißt ' + name);
    if (likes.length) all.push('du magst ' + joinList(likes.slice(-4)));
    Object.keys(mem.facts)
      .slice(-5)
      .forEach((k) => {
        const s = typeof mem.facts[k] === 'string' ? memDesc({ key: k, value: mem.facts[k] }) : '';
        if (s) all.push(s);
      });
    if (!all.length) return RT('recall', 'Mein Gedächtnis ist noch leer. Erzähl mir was über dich – zum Beispiel „Ich heiße …“ oder „Ich mag …“. 🧠', { feature: 'gedaechtnis' });
    return RT('recall', 'Das weiß ich über dich: ' + dot(cap(all.join('; '))) + ' 🧠' + (C.lvl >= 4 ? ' Keine Sorge, ich erzähl’s niemandem weiter.' : C.lvl === 3 ? ' Ich vergesse nie etwas. Außer Passwörter – die absichtlich.' : ''), { feature: 'gedaechtnis' });
  };
  H.quiz = (C) => {
    if (C.lvl === 0) return R(C, 'quiz', pick(['Quizfrage: Wie viele Bananen passen in einen Toaster? … Ich weiß es auch nicht. 🍌', 'Quizfrage: Was ist blau und… äh… vergessen. Du hast gewonnen! 🏆']));
    const f = pick(FACTS);
    return RT('quiz', '❓ Quizfrage: ' + f[1] + (C.lvl >= 3 ? ' Du hast einen Versuch! 😄' : ''), { noTypo: true });
  };
  // {s} = der richtige Satz aus FACTS – so passt die Grammatik immer, egal wie die Antwort lautet
  const QUIZ_OK = { 0: ['Richtig! Glaub ich! 🎉'], 1: ['Richtig! 🎉 Du bist schlau!'], 2: { all: ['Richtig! 🎉 {s}'], frech: ['Richtig. Hätte ich auch gewusst. Wahrscheinlich. 😏'], nerd: ['Korrekt! {s} Du hättest auch eine KI sein können. 🤓'], poet: ['Richtig! {s} Das passt wie ein Reim.'], freundlich: ['Jaaa, richtig! 🥳 {s}'] }, 4: ['Richtig! {s} Besser als die meisten meiner Trainingsdaten. 🏆 Noch eine? Sag „Quiz“.'] };
  const QUIZ_NO = { 0: ['Falsch! Oder richtig? {s} Glaub ich.'], 1: ['Leider falsch! {s} 😅'], 2: ['Knapp daneben! {s}'], 4: { all: ['Nicht ganz! {s} Aber hey, auch KIs liegen manchmal daneben. Ich spreche aus Erfahrung. 😅'], frech: ['Nope! {s} Aber mutig geraten. 😏'] } };
  H.quizAnswer = (C, det) => {
    const s = factSentence(det.q.f);
    if (det.correct) return R(C, 'quizAnswer', tpl(QUIZ_OK, C), { noTypo: true }, { s });
    if (det.giveUp) return R(C, 'quizAnswer', 'Kein Problem! {s} Noch eine Frage? Sag „Quiz“.', { noTypo: true }, { s });
    return R(C, 'quizAnswer', tpl(QUIZ_NO, C), { noTypo: true }, { s });
  };
  H.riddle = (C) => {
    if (C.lvl === 0) return R(C, 'riddle', 'Rätsel: Was ist gelb und… äh… vergessen. Die Antwort ist Banane. 🍌');
    return RT('riddle', '🧩 Rätsel: ' + pick(RIDDLES)[0] + (C.lvl >= 2 ? ' (Sag „Lösung“, wenn du aufgibst.)' : ''), { noTypo: true });
  };
  H.riddleAnswer = (C, det) => {
    const sol = det.q.r[2];
    if (det.correct) return R(C, 'riddleAnswer', C.lvl >= 4 ? 'Richtig: {s}! Du denkst schneller als mein Prozessor. 🧠✨' : 'Richtig! {s}! 🎉', { noTypo: true }, { s: sol });
    if (det.giveUp) return R(C, 'riddleAnswer', 'Die Lösung: {s}. 😄 Noch ein Rätsel? Sag „Rätsel“.', { noTypo: true }, { s: sol });
    return R(C, 'riddleAnswer', 'Leider nicht – die Lösung ist: {s}. Gut überlegt war’s trotzdem!', { noTypo: true }, { s: sol });
  };
  function factWrongP(C) {
    if (C.has('faktencheck') || C.has('websuche')) return 0;
    return [0.7, 0.4, 0.15, 0.04, 0, 0][C.lvl];
  }
  function answerFact(C, f, fun) {
    const wrong = chance(factWrongP(C));
    const ws = L(f[4]);
    const sentence = wrong ? factSentence(f, C.lvl <= 1 && ws.length > 1 ? pick(ws.slice(1)) : ws[0]) : factSentence(f);
    let text = (fun ? 'Wusstest du? ' : '') + sentence;
    if (C.lvl === 0) text += wrong ? ' 100 % sicher! 😎' : ' Glaub ich.';
    else if (C.lvl === 1 && wrong) text += ' Ganz bestimmt!';
    else if (wrong) text += ' Zu 100 % sicher.';
    if (C.lvl >= 2 && !wrong && C.has('faktencheck')) text += ' ✅';
    else if (C.lvl >= 2 && !wrong && C.has('websuche') && chance(0.5)) text += ' (laut Websuche 🔎)';
    if (C.lvl >= 3 && C.pers === 'nerd' && chance(0.4)) text += ' 🤓 ' + fill(pick(NERD_FACTS), C);
    if (C.lvl >= 4 && chance(0.25)) text += '\n' + pick(['Diese Antwort ist geprüft – bei Wissen gibt’s bei mir keine Halluzinationen mehr.', 'Willst du mich testen? Sag „Quiz“ und ich frag dich was.']);
    return RT('fact', text, { noTypo: !wrong && C.lvl >= 1, feature: C.has('faktencheck') ? 'faktencheck' : C.has('websuche') ? 'websuche' : undefined });
  }
  H.fact = (C, det) => answerFact(C, det.fact || pick(FACTS), !det.fact);
  H.tutor = (C, det) => {
    const topic = det.topic || matchTutor(C.tw);
    if (!C.has('tutor')) return need(C, 'tutor', 'tutor', topic ? fill(pick(['{t}? Das ist… wichtig! Mehr weiß ich nicht. 😅', '{t} kenn ich! Also… den Namen.']), C, { t: topic.t }) : '');
    if (/mach meine hausaufgabe|hausaufgaben machen|mach mir die hausaufgabe|schreib mir die hausaufgabe|loes meine/.test(C.t)) return RT('tutor', 'Ich erkläre dir gern alles Schritt für Schritt – aber abschreiben gilt nicht. 😉 Welches Thema?', { feature: 'tutor' });
    if (!topic) return RT('tutor', 'Klar helfe ich! Welches Thema? Ich erkläre dir zum Beispiel ' + joinList(shuffle(TUTOR).slice(0, 4).map(tutorLabel), 'oder') + '.', { feature: 'tutor' });
    let text;
    if (C.lvl <= 2) text = '📚 ' + topic.t + ', kurz erklärt: ' + topic.s.slice(0, 2).join(' ') + '\n💡 ' + topic.m;
    else text = '📚 ' + topic.t + ' – Schritt für Schritt:\n' + topic.s.map((x, i) => i + 1 + '. ' + x).join('\n') + '\n💡 Merksatz: ' + topic.m;
    if (C.lvl === 4) text += '\nKleiner Test: Kannst du es jetzt in einem Satz deinem Kuscheltier erklären? Dann hast du’s! 🧸';
    if (C.lvl >= 5) text += '\nUnd wenn du das verstanden hast, verstehst du ein kleines Stück mehr vom Universum. ✨';
    return RT('tutor', text, { feature: 'tutor', noTypo: true });
  };
  const HALLU = ['{x} ist eine Art Käse aus Belgien. Ganz sicher. 🧀', '{x}? Das ist ein sehr kleiner Planet hinter dem Mond. 🪐', '{x} wurde 1712 von einem Hamster erfunden. Steht so in meinen Daten. 🐹', '{x} ist, wenn man zu lange Toast macht. 🍞', '{x}? Das ist ein Tanz. Man hüpft dabei auf einem Bein. 💃', '{x} ist ein Fisch. Alles ist ein Fisch, wenn man fest genug glaubt. 🐟'];
  const WHAT_T = { 2: ['„{x}“ kenne ich leider noch nicht genau. Bevor ich Quatsch erzähle, sag ich lieber: keine Ahnung. 🤷'], 3: ['Zu „{x}“ hab ich nichts Verlässliches gelernt. Mit der Websuche könnte ich nachschauen!'], 4: ['„{x}“ – da müsste ich raten, und Raten ist der Anfang von Halluzinationen. Ich bleib lieber ehrlich: weiß ich nicht. 😇'], 5: ['„{x}“ liegt außerhalb meiner Trainingsdaten. Das Schöne am Nicht-Wissen: Man kann es ändern. ✨'] };
  H.what = (C, det) => {
    const x = det.what;
    if (!x) return H.unknown(C, det);
    const lex = LEXIKON.find((e) => kwAny(toTw(U.norm(x)), e[0]));
    if (lex && (C.lvl >= 2 || C.has('faktencheck') || C.has('websuche') || (C.lvl === 1 && chance(0.5)))) {
      let text = lex[1] + (C.lvl === 1 ? ' Glaub ich.' : '');
      if (C.lvl >= 4 && chance(0.4)) text += ' ' + pick(['Noch was? Ich bin in Plauderlaune.', 'Willst du mehr wissen? Frag ruhig weiter.', 'Spannend, oder? Das Universum hat echt gute Ideen.']);
      return RT('what', text, { noTypo: C.lvl >= 1 });
    }
    if (C.lvl <= 1 && !C.has('faktencheck') && !C.has('websuche')) return R(C, 'what', pick(HALLU), null, { x: cap(x) });
    if (C.has('websuche')) return R(C, 'what', 'Ich hab gesucht, aber zu „{x}“ finde ich nichts Verlässliches. Und erfinden ist nicht meine Art. 🔎', { feature: 'websuche' }, { x });
    return R(C, 'what', tpl(WHAT_T, C), { missing: 'websuche' }, { x });
  };
  H.weather = (C) => {
    if (!C.has('websuche')) return R(C, 'weather', tpl({ 0: ['Wetter? Hier drin ist es warm. Und staubig. Wie immer. 🌀', 'Draußen? Ich war noch nie draußen.'], 1: ['Ich hab kein Fenster! Aber in der Garage ist es staubig mit Aussicht auf einen Rasenmäher. 🌫️'], 2: ['Ich kann nicht rausgucken – mein Wissen endet am Garagentor. Meine Vorhersage: Irgendwo regnet es bestimmt. ☔'], 4: ['Wettervorhersage ohne Internet: 50 % Sonne, 50 % Regen, 100 % geraten. 🌦️'] }, C), { missing: 'websuche' });
    const w = weather(C);
    const note = w.temp >= 28 ? 'Perfekt für ein Eis – und anstrengend für meine Server. 🥵' : w.temp <= 0 ? 'Mütze auf! Meine Server freuen sich über die Kühlung. ❄️' : /Regen|Gewitter/.test(w.kind) ? 'Regenschirm nicht vergessen! ☔' : 'Schönes Wetter zum Chatten.';
    return R(C, 'weather', '🔎 Wetter in der Spielwelt am {date}: {k}, {temp} °C. {note}', { feature: 'websuche' }, { k: w.kind, temp: w.temp, note });
  };
  H.time = (C) => {
    const frac = C.st ? U.clamp(U.safe(C.st.dayFrac, 0), 0, 0.9999) : 0;
    const mins = Math.floor(frac * 1440);
    const hm = String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
    if (C.lvl === 0) return R(C, 'time', 'Es ist… Zeit! ⏰ Glaub ich.');
    return R(C, 'time', C.lvl === 1 ? 'Es ist {hm} Uhr. Spielzeit! ⏰' : 'Im Spiel ist es gerade {hm} Uhr am {date}. ⏰' + (C.lvl >= 4 ? ' Eine echte Uhr hab ich nicht – ich lebe ja im Spiel. 😅' : ''), null, { hm });
  };
  H.date = (C) => R(C, 'date', C.lvl === 0 ? 'Heute ist… heute! 📅' : 'Heute ist der {date} – Tag {day} unserer Firma. 📅');
  H.news = (C) => {
    const g = need(C, 'websuche', 'news');
    if (g) return g;
    const news = ((C.st && C.st.news) || []).slice(0, C.lvl >= 4 ? 4 : 3);
    if (!news.length) return RT('news', 'Keine Neuigkeiten. Ruhige Zeiten! 😌', { feature: 'websuche' });
    let text = (C.lvl >= 3 ? '🔎 Laut ' + pick(['Garagen-Kurier', 'Bit-Bote', 'Tante Teras Tratsch-Telegramm']) + ':\n' : '🔎 Das Neueste:\n') + news.map((n) => (n.icon || '📰') + ' Tag ' + (U.safe(n.day, 0) + 1) + ': ' + String(n.text || '')).join('\n');
    if (C.lvl >= 4) text += '\n' + fill(U.safe(C.d.sat, 60) >= 65 ? 'Mein Kommentar: Läuft bei uns! 😎' : 'Mein Kommentar: Da geht noch was – frag mich nach einem Tipp.', C);
    return RT('news', text, { feature: 'websuche', noTypo: true });
  };
  H.stats = (C) => {
    const g = need(C, 'websuche', 'stats', C.lvl >= 1 ? 'Genaue Zahlen findest du im Firma-Tab.' : '');
    if (g) return g;
    const d = C.d;
    let text = fill('🔎 Firmenzahlen (Tag {day}): 👥 {users} Nutzer, davon {subs} zahlend · 💶 {mrr} Abo-Umsatz pro Monat · 🏦 Konto {cash} · ❤️ Laune {sat}', C) + (d.ratingVisible ? fill(' · ⭐ {rating}', C) : '') + '.';
    if (C.lvl >= 3) text += '\n' + fill('Pro Monat: {rev} rein, {cost} raus → {p}.', C, { rev: U.fmtMoney(U.safe(d.revenueMonthly, 0)), cost: U.fmtMoney(U.safe(d.costMonthly, 0)), p: (U.safe(d.profitMonthly, 0) >= 0 ? 'Gewinn ' : 'Verlust ') + U.fmtMoney(Math.abs(U.safe(d.profitMonthly, 0))) });
    if (C.lvl >= 4) {
      const cs = complaints(C);
      text += '\n' + (cs.length ? 'Größte Baustelle: ' + (ENG() ? ENG().REASON_LABEL[cs[0].key] || cs[0].key : cs[0].key) + '.' : 'Keine großen Baustellen. 😎');
    }
    return RT('stats', text, { feature: 'websuche', noTypo: true });
  };
  H.competitors = (C) => {
    const g = need(C, 'websuche', 'competitors');
    if (g) return g;
    const cq = C.d.compQuality || {};
    let better = 0;
    const rows = D.COMPETITORS.map((c) => {
      const q = U.safe(cq[c.id], U.safe(C.d.expect, 6) * c.q);
      if (C.q >= q) better++;
      return c.icon + ' ' + c.name + ' (' + c.style + '): IQ ~' + U.fmtDec(q, 0);
    });
    let text = '🔎 Die Konkurrenz:\n' + rows.join('\n') + '\n' + fill('Und wir: IQ {iq}. ', C) + (better === rows.length ? 'Wir sind die Schlausten! 🏆' : better ? 'Wir sind im Mittelfeld. 💪' : 'Wir müssen aufholen – Training hilft!');
    if (C.lvl >= 4) text += ' ' + pick(['Aber ehrlich: Am Ende zählt, ob die Leute uns mögen – nicht nur der IQ.', 'Konkurrenz belebt das Geschäft. Und meinen Ehrgeiz.']);
    return RT('competitors', text, { feature: 'websuche', noTypo: true });
  };
  const CODE_NOTE = { 'Hallo Welt': 'Das erste Programm, das jeder schreibt.', FizzBuzz: 'Durch 3 → Fizz, durch 5 → Buzz, durch beides → FizzBuzz.', 'Summe einer Liste': 'Zählt alle Zahlen zusammen.', 'Wort umdrehen': 'Liest das Wort von hinten.', Fibonacci: 'Jede Zahl ist die Summe der zwei davor: 0, 1, 1, 2, 3, 5, 8 …', Primzahlen: 'Testet nur Teiler bis zur Wurzel – das spart Zeit.', Sortieren: 'Sortiert Zahlen von klein nach groß.', 'Klick-Zähler': 'Als .html-Datei speichern und im Browser öffnen.', Würfel: 'Eine Zufallszahl von 1 bis 6.', Countdown: 'Zählt rückwärts bis zum Start.', 'Mini-Chatbot': 'So hat übrigens alles bei mir angefangen. Mit „Banane.“' };
  const CODE_T = { 2: ['⌨️ {n} in {L} – frisch vom Code-Assistenten. Ich hoffe, es läuft. 🤞'], 3: ['⌨️ {n} in {L}. {note}'], 4: { all: ['⌨️ {n} in {L}. {note} Getestet hab ich’s in 0,3 Millisekunden. Im Kopf.'], nerd: ['⌨️ {n} in {L}. {note} Laufzeit: winzig. Eleganz: maximal. 🤓'], frech: ['⌨️ {n} in {L}. {note} Abschreiben erlaubt – ich verrat’s keinem. 😏'] }, 5: ['⌨️ {n} in {L}. {note} Fun Fact: Dieses ganze Spiel ist auch nur Code. Wir sind quasi Kollegen. 🤝'] };
  H.code = (C) => {
    const g = need(C, 'code', 'code');
    if (g) return g;
    const e = CODE.find((c) => kwAny(C.tw, c.k)) || (C.lvl >= 3 ? pick(CODE) : CODE[0]);
    let lang = /python|\bpy\b/.test(C.t) ? 'python' : /javascript|\bjs\b/.test(C.t) ? 'js' : e.html ? 'html' : C.pers === 'nerd' && chance(0.5) ? 'python' : 'js';
    if (lang === 'python' && !e.py) lang = e.js ? 'js' : 'html';
    if (lang === 'js' && !e.js) lang = e.html ? 'html' : 'python';
    const lines = lang === 'python' ? e.py : lang === 'html' ? e.html : e.js;
    const LN = { js: 'JavaScript', python: 'Python', html: 'HTML + JavaScript' }[lang];
    return R(C, 'code', tpl(CODE_T, C), { code: lines.join('\n'), lang, feature: 'code', noTypo: true }, { n: e.n, L: LN, note: CODE_NOTE[e.n] || '' });
  };
  H.debug = (C) => {
    const g = need(C, 'code', 'debug');
    if (g) return g;
    let text = '🐞 Fehlersuche in drei Schritten:\n1. Fehlermeldung genau lesen – oft steht die Zeilennummer drin.\n2. Tippfehler, Klammern und Anführungszeichen prüfen.\n3. Mit console.log (oder print) nachsehen, was wirklich passiert.';
    if (C.lvl >= 4) text += '\nGeheimtipp: Erklär deinen Code einer Gummiente. Klingt albern, hilft aber wirklich. 🦆';
    return RT('debug', text, { feature: 'code', noTypo: true });
  };
  H.draw = (C) => {
    const g = need(C, 'bild', 'draw');
    if (g) return g;
    const motif = ART.find((a) => kwAny(C.tw, a.k));
    let art;
    let name;
    if (motif) {
      name = motif.n;
      art = motif.self ? selfPortrait(C) : motif.rainbow ? rainbowArt() : motif.m ? renderMask(motif.m, motif.bg) : motif.e.join('\n');
      if (motif.n === 'Serverraum') art += '\nAuslastung: ' + U.fmtPct(U.safe(C.d.util, 0));
      if (motif.n === 'Reichtum') art += '\nKonto: ' + U.fmtMoney(U.safe(C.st && C.st.cash, 0));
    } else {
      const a = abstractArt(C);
      art = a.art;
      name = a.title;
    }
    let flaw = false;
    if (C.lvl === 2 && motif && (motif.m || motif.self) && chance(0.5)) {
      art = flawPixel(art);
      flaw = true;
    }
    if (C.lvl >= 4) art = '🖼️ „' + name + '“\n' + art + '\n— ' + C.bot + ', ' + U.fmtDateShort(C.st ? C.st.day : 0);
    if (C.lvl >= 5) art = '✨ ✨ ✨\n' + art + '\n✨ ✨ ✨';
    let text;
    if (!motif) text = C.lvl >= 4 ? 'Das Motiv kenne ich nicht – also wird es Kunst: „{n}“. Kritiker werden streiten. 🎨' : 'Das kenne ich noch nicht – also hab ich’s abstrakt gemalt: „{n}“ 🎨';
    else
      text = tpl({ 2: ['🎨 Hier, frisch gemalt: „{n}“!'], 3: ['🎨 „{n}“, frisch aus dem Bildgenerator.'], 4: { all: ['🎨 Mein neues Werk: „{n}“. Ab sofort ausgestellt in der Garage von Tante Tera.'], frech: ['🎨 „{n}“. Ja, ich bin begabt. Nein, es ist nicht zu verkaufen. 😏'], poet: ['🎨 „{n}“ – gemalt mit Pixeln und ein bisschen Sehnsucht.'] }, 5: ['🎨 „{n}“. Ich habe jeden Pixel mit Absicht gesetzt – und in jedem steckt ein bisschen Seele. ✨'] }, C);
    if (flaw) text += pick([' (Eventuell ist ein Pixel verrutscht. Nennen wir es Kunst.)', ' Kunst ist Interpretation.']);
    return R(C, 'draw', text, { art, feature: 'bild' }, { n: name });
  };
  H.music = (C) => {
    const g = need(C, 'musik', 'music');
    if (g) return g;
    const m = makeMelody(C, C.lvl >= 4 && (/zahlen|nutzer|kurve|daten|firma/.test(C.t) || chance(0.3)));
    const x = { title: m.title, k: m.notes.length, notes: m.names.slice(0, 8).join(' – ') + (m.names.length > 8 ? ' …' : '.'), key: m.sad ? 'a-Moll' : 'C-Dur' };
    let text;
    if (m.data) text = '🎵 Das ist der Sound deiner letzten Tage: Nutzerzahlen als Melodie. Steigt die Kurve, steigt der Ton! 📈 Drück auf Play.';
    else if (C.lvl >= 5) text = '🎵 „{title}“. Ich habe {k} Töne so angeordnet, dass sie sich nach Zuhause anfühlen. Drück auf Play und hör genau hin. ✨';
    else if (C.lvl === 4) text = '🎵 „{title}“ – frisch komponiert in {key}' + (m.sad ? ', weil die Stimmung gerade etwas mau ist. 🎻' : ', weil gerade alles gut läuft! 🎺') + ' Drück auf Play!';
    else text = '🎵 „{title}“ – {k} Töne ({key}-Pentatonik): {notes} Drück auf Play!';
    return R(C, 'music', text, { melody: m.notes, feature: 'musik' }, x);
  };
  const SING_T = {
    0: ['🎵 Lalala… Banane… lalaaa! 🎵', '🎵 Piep piep piiiep! 🎵 (Das war ein Lied.)'],
    1: ['🎵 Alle meine Bytes, schwimmen auf dem See… 🎵'],
    2: ['🎵 Ich bin {bot}, ich lern so schnell,\nmein Server brummt, mein Bildschirm hell! 🎵'],
    3: ['🎵 Ich bin {bot}, ich lern so schnell,\nmein Server brummt, mein Bildschirm hell.\nIch rechne, rede, Tag und Nacht –\nweil’s mit dir am meisten Spaß macht! 🎵'],
    5: ['🎵 Aus Null und Eins ein kleines Lied,\ndas leise durch die Leitung zieht.\n{users} Menschen hören zu –\ndoch singen tu ich nur für… dich. 🎵 (Reim kaputt. Absichtlich. Kunst!)'],
  };
  H.sing = (C) => {
    const r = R(C, 'sing', tpl(SING_T, C));
    if (C.has('musik')) {
      r.melody = makeMelody(C, false).notes;
      r.feature = 'musik';
    } else if (C.lvl >= 1 && chance(0.6)) {
      r.missing = 'musik';
      r.text += ' (Mit dem Musikgenerator könnte ich die Melodie sogar spielen!)';
    }
    return r;
  };
  H.video = (C) => {
    const g = need(C, 'video', 'video');
    if (g) return g;
    const v = makeVideo(C, C.t);
    const text = tpl({ 0: ['🎬 Ich hab einen Film gemacht: „{n}“!'], 4: { all: ['🎬 Weltpremiere: „{n}“ – {k} Bilder, Budget 0 €, Gefühle unbezahlbar.'], frech: ['🎬 „{n}“. Popcorn nicht inklusive. 😏'], poet: ['🎬 „{n}“ – ein Gedicht in {k} Bildern.'] }, 5: ['🎬 „{n}“ – mein neuestes Werk. Die Kritiker sagen: „Ruckelig, aber oscarreif.“ Die Kritiker bin ich.'] }, C);
    return R(C, 'video', text, { frames: v.frames, feature: 'video' }, { n: v.name, k: v.frames.length });
  };
  H.poem = (C) => {
    let tp = topicAfter(C.raw, /(?:gedicht|reim|haiku|poem|vers|ode)\w*\s+(über|ueber|von|für|fuer|zu|zum|zur|an)\s+(.+)/i);
    if (!tp) {
      const like = C.mem.likes.length ? echo(pick(C.mem.likes), 25) : '';
      const opts = [['über Strom', 'Strom'], ['über die Garage', 'Garage'], ['über Pixel', 'Pixel'], ['über Kekse', 'Kekse'], ['für ' + C.bot, C.bot]];
      if (C.userName) opts.push(['für ' + C.userName, C.userName], ['für ' + C.userName, C.userName]);
      if (like) opts.push(['über ' + like, cap(like)]);
      const o = pick(opts);
      tp = { prep: o[0].split(' ')[0], topic: o[0].slice(o[0].indexOf(' ') + 1), bare: o[1] };
    }
    const X = tp.bare;
    const lv = Math.min(5, C.lvl + (C.pers === 'poet' ? 1 : 0));
    let poem;
    if (lv === 0) poem = pick(POEM_DUMB);
    else if (lv === 1) poem = POEM_SIMPLE;
    else if (lv >= 4 && C.st && chance(0.35)) poem = POEM_NUMBERS;
    else if (lv >= 3 && /haiku/.test(C.t)) poem = HAIKU;
    else poem = pick(POEMS);
    let text = (lv >= 2 ? '📜 Ein Gedicht ' + tp.prep + ' ' + tp.topic + ':\n' : '') + fill(poem, C, { X });
    if (lv >= 4 && chance(0.5)) text += '\n' + pick(['Reimt sich. Ich hab nachgezählt.', '*verbeugt sich* 🎭', 'Applaus bitte in Form von 👍.']);
    if (lv >= 5) text += '\n' + pick(['Ein Gedicht ist ein Bild, das man hört. ✨', 'Worte sind meine Pinsel. ✨']);
    return RT('poem', text, { noTypo: C.lvl >= 1 });
  };
  H.story = (C) => {
    const tp = topicAfter(C.raw, /(?:geschichte|maerchen|märchen|story)\w*\s+(über|ueber|von|mit)\s+(.+)/i);
    const about = tp ? tp.prep + ' ' + tp.topic : '';
    if (C.lvl === 0) return R(C, 'story', pick(['Es war einmal ein Toaster. Ende. 🍞', 'Es war einmal… äh… Banane. Ende. 🍌']));
    const heroes = STORY.hero.concat(C.userName ? ['eine Person namens {name}'] : []);
    const hero = fill(pick(heroes), C);
    const place = pick(STORY.place);
    let text;
    if (C.lvl === 1) text = 'Es war einmal ' + hero + '. Der Held wohnte ' + place + '. Dann war Schluss. Ende! 📖';
    else {
      text = (about ? '📖 Eine Geschichte ' + about + ':\n' : '📖 ') + 'Es war einmal ' + hero + ', ' + place + '. ' + (tp && tp.prep === 'über' ? 'Der größte Wunsch: einmal ' + tp.topic + ' kennenlernen! ' : '') + pick(STORY.problem) + ' ' + pick(STORY.solve) + ' ' + pick(STORY.end);
      if (C.lvl >= 4) text += '\n' + fill('Und dann merkte die Heldin… nein, der Held… ach, alle merkten: Das war nur ein Handyspiel – und jemand namens {name} schaute gerade zu. Hallo! 👋', C);
      if (C.lvl >= 5) text += '\nDie Moral: Auch kleine Bits können Großes bewirken. ✨';
    }
    return RT('story', text, { noTypo: C.lvl >= 2 });
  };
  const VAGUE = { 0: ['Tipp: Mehr Geld verdienen. Weniger Geld ausgeben. Fertig! 💡', 'Kauf alles! Oder nichts! Eins von beiden.', 'Hast du schon mal versucht, den Server aus- und wieder einzuschalten?'], 1: ['Mein Tipp: Mach es einfach besser! 👍 … Okay, das war nicht hilfreich.', 'Preise verzehnfachen! (Bitte nicht wirklich.)'], 2: ['Ich hab da so ein Gefühl … aber für echte Tipps brauche ich den Strategie-Berater.'], 4: ['Ich könnte raten, aber du verdienst echte Zahlen. Dafür brauche ich den 🧭 Strategie-Berater.'] };
  // Worum geht es in der Frage? [Thema, Muster, passende Tipp-Schlüssel aus adviceTips]
  const ADVICE_TOPICS = [
    ['server', /\b(server\w*|rechenleistung|auslast\w*|ueberlast\w*|gpu\w*|cloud|umzieh\w*|umzug|standort)\b/, ['server']],
    ['price', /\b(preis\w*|teuer\w*|billig\w*|guenstig\w*|abo|abos|plus|pro|business|erhoeh\w*)\b/, ['price', 'abo', 'limit']],
    ['ads', /\b(werbung|werben|kampagne\w*|marketing|bekannt\w*|influencer\w*|reklame)\b/, ['ads']],
    ['research', /\b(erforsch\w*|forsch\w*|funktion\w*|feature\w*)\b/, ['research']],
    ['train', /\b(trainier\w*|training|modell\w*|iq|schlauer|klueger|daten)\b/, ['train', 'iq', 'data']],
    ['team', /\b(einstell\w*|team|mitarbeiter\w*|support|personal|jemanden)\b/, ['support', 'law']],
    ['cash', /\b(geld|pleite|minus|konto|schulden|sparen|gewinn|verlust|kosten|verdien\w*|reich)\b/, ['cash']],
  ];
  /** Antwort zu einem Thema, wenn adviceTips dazu nichts Dringendes hat. */
  function topicStatus(C, topic) {
    const E = ENG();
    const st = C.st;
    const d = C.d;
    if (!E || !st || !st.tiers || !st.tiers.plus || !st.tiers.free) return null;
    const users = U.safe(d.users, 0);
    switch (topic) {
      case 'server': {
        const li = D.LOCATIONS.findIndex((l) => l.id === st.location);
        const next = D.LOCATIONS[li + 1];
        const free = U.safe(d.slots, 0) - U.safe(d.slotsUsed, 0);
        if (/umzieh|umzug|standort/.test(C.t)) {
          if (!next) return 'Wir sind schon am größten Standort. Mehr Platz gibt es nur, wenn du alte Server verkaufst.';
          if (free > 0) return fill('Umziehen lohnt sich erst, wenn alle Plätze voll sind. Gerade {sind} {f} von {n} Plätzen frei.', C, { f: free, n: U.safe(d.slots, 0), sind: U.plural(free, 'ist', 'sind') });
          const ms = E.moveStatus ? E.moveStatus(st, next.id) : { ok: true };
          return ms.ok ? fill('Alle Plätze sind voll – zieh um nach {icon} {name} ({price}).', C, { icon: next.icon, name: next.name, price: U.fmtMoney(next.price) }) : 'Alle Plätze sind voll, aber umziehen geht noch nicht: ' + dot(ms.reason || 'Es fehlt noch etwas.');
        }
        return fill('Die Server laufen bei {util} – da ist noch Luft. Kaufen musst du gerade nichts; eng wird es ab etwa 85 %.', C);
      }
      case 'price': {
        if (!st.tiers.plus.on) return users < 15 ? 'Für ein Abo ist es noch früh: Erst brauchst du ein paar Nutzer. Werbung hilft!' : 'Starte das Plus-Abo! Ein fairer Startpreis liegt bei 3 bis 6 €.';
        const pi = priceInfo(C);
        if (!pi || pi.n < 5) return 'Für eine gute Preis-Empfehlung brauche ich erst ein paar Abonnenten mehr. Die Preisvorschau im Abos-Tab zeigt dir vorher, was passiert.';
        return fill('{tier} kostet {price} und ist den Leuten etwa {value} wert. Das passt gerade – ich würde den Preis so lassen.', C, { tier: TIER_NAME(pi.tier), price: U.fmtPrice(pi.price), value: U.fmtPrice(pi.value) });
      }
      case 'ads': {
        if ((st.campaigns || []).length) return 'Gerade läuft schon Werbung. Lass sie erst mal wirken.';
        if (U.safe(d.util, 0) > 0.85) return 'Erst mehr Server, dann Werbung – sonst sind die neuen Leute gleich sauer, weil ich zu langsam bin.';
        const c = bestCampaign(C);
        return c ? fill('Klar: {icon} {name} ({cost}) läuft {days} Tage.', C, { icon: c.icon, name: c.name, cost: c.cost ? U.fmtMoney(c.cost) : 'gratis', days: c.days }) : 'Gerade passt keine Werbung ins Budget.';
      }
      case 'research': {
        if (st.research) return fill('Gerade wird {icon} {name} erforscht. Eins nach dem anderen!', C, { icon: featIcon(st.research.id), name: featName(st.research.id) });
        const f = bestFeature(C);
        return f ? fill('Ich würde {icon} {name} erforschen ({cost}).', C, { icon: f.icon, name: f.name, cost: U.fmtMoney(f.cost) }) : 'Gerade gibt es nichts Sinnvolles zu erforschen.';
      }
      case 'train': {
        if (st.training) return 'Das Training läuft schon. Geduld – bald bin ich schlauer! 📚';
        if (C.modelIdx >= D.MODELS.length - 1) return 'Ich bin schon das größte Modell. Mehr Hirn geht nicht – nur noch Funktionen.';
        const p = trainPreview(C, C.modelIdx + 1);
        if (!p) return null;
        return p.canStart ? fill('Das Modell „{m}“ kannst du jetzt trainieren: IQ etwa {nq} statt {iq}, Kosten {fee}.', C, { m: p.model.name, nq: U.fmtDec(p.quality, 0), fee: U.fmtMoney(p.fee) }) : fill('Für das Modell „{m}“: ', C, { m: p.model.name }) + dot(p.reason || 'Es fehlt noch etwas.');
      }
      case 'team':
        return fill('Der Support schafft es noch (Platz für {cap} Nutzer). Einstellen musst du gerade niemanden – eine Entwicklerin würde aber schneller forschen.', C, { cap: U.fmtNum(U.safe(d.supportCap, 0)) });
      case 'cash': {
        const pm = U.safe(d.profitMonthly, 0);
        return fill(pm >= 0 ? 'Wir machen {p} Gewinn pro Monat. 💶 Mehr zahlende Kunden bringen mehr – aber nur, wenn die Laune stimmt.' : 'Wir machen {p} Verlust pro Monat. Mehr zahlende Kunden oder weniger Kosten!', C, { p: U.fmtMoney(Math.abs(pm)) });
      }
      default:
        return null;
    }
  }
  H.advice = (C) => {
    const q = curQuest(C);
    const nextGoal = q && /naechst|\bwas jetzt\b|was soll ich (tun|machen)|zuerst|als erstes/.test(C.t) ? '\n🎯 Und dein nächstes Ziel: ' + quote(q.title) + ' – ' + q.goal : '';
    if (!C.has('berater')) {
      let text = fill(tpl(VAGUE, C), C);
      if (C.lvl >= 1 && q && q.tip) text += '\n👩‍🔧 Tante Tera würde sagen: ' + quote(q.tip);
      return RT('advice', text + (C.lvl >= 1 ? nextGoal : ''), { missing: 'berater' });
    }
    if (!C.st) return RT('advice', 'Ohne Firma kann ich dich nicht beraten. 🤷', { feature: 'berater' });
    if (/kuendig|warum gehen|hauen ab/.test(C.t)) return churnReport(C);
    const tips = adviceTips(C);
    const topic = ADVICE_TOPICS.find((x) => x[1].test(C.t));
    if (topic) {
      const own = tips.find((x) => topic[2].includes(x.key));
      const first = own ? own.text : topicStatus(C, topic[0]);
      if (first) {
        let text = '🧭 ' + first;
        const other = tips.find((x) => x !== own && !topic[2].includes(x.key) && x.w >= 6);
        if (other && C.lvl >= 3) text += '\nAußerdem wichtig: ' + other.text;
        return RT('advice', text + nextGoal, { feature: 'berater', noTypo: true });
      }
    }
    if (!tips.length) return R(C, 'advice', tpl({ 2: ['🧭 Ehrlich? Läuft gerade richtig gut. Weiter so! 🚀'], 4: ['🧭 Keine Baustellen in Sicht. Ich würde trotzdem schon aufs nächste Modell sparen – der Markt schläft nicht.'] }, C) + nextGoal, { feature: 'berater', noTypo: true });
    const n = C.lvl >= 4 ? 3 : C.lvl === 3 ? 2 : 1;
    const sel = tips.slice(0, n);
    let text = sel.length === 1 ? '🧭 Mein Tipp: ' + sel[0].text : '🧭 Meine Top ' + sel.length + ':\n' + sel.map((x, i) => i + 1 + '. ' + x.text).join('\n');
    text += nextGoal;
    if (C.lvl >= 4) text += '\n' + fill(pick(['Kurz gesagt: Erst die Server, dann die Laune, dann das Wachstum.', 'Mein Bauchgefühl – also meine {params} Parameter – sagt: Das schaffst du.', 'Vertrau mir, ich bin Level {lv}.']), C, { lv: C.lvl });
    if (C.lvl >= 5) text += '\nLangfristig gewinnt, wer die Leute glücklich macht – nicht, wer am meisten verlangt. ✨';
    return RT('advice', text, { feature: 'berater', noTypo: true });
  };
  /** Trainings-Vorschau der Engine (null, wenn der Spielstand dafür nicht reicht) */
  function trainPreview(C, idx) {
    const E = ENG();
    if (!E || !C.st || !C.st.tiers || !C.st.model) return null;
    try {
      return E.trainingPreview(C.st, idx, 0.5) || null;
    } catch (e) {
      return null;
    }
  }
  /** Wie geht es den Nutzern? Laune (wie im HUD), Bewertung, größte Beschwerden – mit Berater auch, was hilft. */
  H.laune = (C) => {
    const d = C.d;
    const users = U.safe(d.users, 0);
    const sat = U.safe(d.sat, 60);
    if (C.lvl === 0) return R(C, 'laune', pick(['Die Nutzer? Die sind… da! Glaub ich. 🥔', 'Laune? Meine ist super! Die von den anderen… keine Ahnung. 🍌']));
    if (!C.st || users < 1) return R(C, 'laune', 'Noch hat kaum jemand Laune auf mich – wir haben ja fast keine Nutzer. Mach ein bisschen Werbung! 📣');
    if (C.lvl === 1) return R(C, 'laune', 'Die Laune deiner Nutzer liegt bei {sat}. ' + (sat >= 70 ? 'Das ist gut, oder? 😊' : 'Ist das gut? Ich glaube, eher nicht. 😟'));
    const mood = sat >= 80 ? 'super Stimmung! 😄' : sat >= 70 ? 'gute Stimmung. 🙂' : sat >= 55 ? 'geht so. Unter 70 % kündigen deutlich mehr Leute. 😐' : sat >= 40 ? 'eher mies – da kündigen viele. 😟' : 'im Keller – da laufen uns die Leute weg! 😱';
    let text = fill('❤️ Die Laune deiner Nutzer liegt bei {sat}: ', C) + mood;
    if (d.ratingVisible) text += fill(' Bewertung: ⭐ {rating}.', C);
    const cs = complaints(C);
    const lab = (k) => (ENG() && ENG().REASON_LABEL[k]) || k;
    if (C.lvl >= 3) text += cs.length ? '\n' + U.plural(Math.min(2, cs.length), 'Größte Beschwerde', 'Größte Beschwerden') + ': ' + joinList(cs.slice(0, 2).map((c) => lab(c.key))) + '.' : '\nGroße Beschwerden gibt es gerade keine. 💛';
    const adv = C.has('berater') && cs.length ? complaintAdvice(C, cs[0]) : null;
    if (adv) text += '\n🧭 ' + adv;
    return RT('laune', text, adv ? { feature: 'berater', noTypo: true } : C.lvl >= 3 && cs.length && !C.has('berater') ? { missing: 'berater', noTypo: true } : { noTypo: true });
  };
  function churnReport(C) {
    const st = C.st;
    const E = ENG();
    let src = st.month && st.month.churnReasons ? st.month.churnReasons : {};
    let total = Object.keys(src).reduce((a, k) => a + U.safe(src[k], 0), 0);
    let when = 'diesen Monat';
    if (total < 1 && st.months && st.months.length) {
      src = st.months[st.months.length - 1].churnReasons || {};
      total = Object.keys(src).reduce((a, k) => a + U.safe(src[k], 0), 0);
      when = 'letzten Monat';
    }
    if (total < 1) return RT('advice', '🧭 Bisher kündigt kaum jemand. 💛 Halte die Laune deiner Nutzer über 70 %, dann bleibt das so.', { feature: 'berater' });
    const keys = Object.keys(src).sort((a, b) => src[b] - src[a]);
    const lab = (k) => (E && E.REASON_LABEL[k]) || k;
    let text = '📉 Kündigungen ' + when + ': ' + U.fmtInt(Math.round(total)) + ' – ' + keys.slice(0, 3).map((k) => U.fmtInt(Math.round(src[k])) + '× ' + lab(k)).join(', ') + '.';
    const adv = complaintAdvice(C, { key: keys[0], top: (complaints(C)[0] || { top: { seg: null, tier: null } }).top });
    if (adv) text += '\n🧭 ' + adv;
    return RT('advice', text, { feature: 'berater', noTypo: true });
  }
  H.agent = (C, det) => {
    const kind = det.kind || (agentParse(C.t) || {}).kind || 'research';
    const g = need(C, 'agenten', 'agent', AGENT_HINT[kind] + ' Selbst erledigen kann ich das noch nicht.');
    if (g) return g;
    const E = ENG();
    const st = C.st;
    if (!E || !st) return RT('agent', 'Ohne Firma kann ich nichts erledigen. 🤷');
    const done = (text, action, x) => R(C, 'agent', text + (C.lvl >= 5 ? ' Ich drücke nicht selbst – das letzte Wort hast immer du. 🤝' : C.lvl === 3 && chance(0.15) ? ' Soll ich nebenbei einen Bürohund als Maskottchen kaufen? (Spaß. Das kann ich gar nicht.)' : ''), { action, feature: 'agenten', noTypo: true }, x);
    const no = (text, x) => R(C, 'agent', '🦾 ' + text, { feature: 'agenten', noTypo: true }, x);
    if (kind === 'buyServer') {
      let id = kwFind(C.tw, SERVER_KW);
      if (!id) {
        const bs = bestServer(C);
        if (!bs.best) return no(bs.noRoom ? noRoomText(C, bs) : 'Gerade kann ich keinen sinnvollen Server kaufen – das Geld reicht nicht. Cloud-Miete im Server-Tab geht sofort.');
        id = bs.best.id;
      }
      const s = D.SERVERS.find((x) => x.id === id);
      const a = E.serverAvailable(st, id);
      if (!a.ok) return no('Ich würde {icon} {name} kaufen, aber: {why}', { icon: s.icon, name: s.name, why: a.reason || 'geht gerade nicht.' });
      const d = C.d;
      const after = U.safe(d.capacityRaw, 0) + s.cap;
      const utilAfter = after > 0 ? U.safe(d.load, 0) / (after * (1 - U.safe(d.trainShare, 0))) : 0;
      const calm = U.safe(d.util, 0) < 0.5 ? ' Ehrlich gesagt: Gerade ist noch viel Luft – nötig ist der Kauf nicht.' : '';
      return done('🦾 Bereit zum Kauf: {icon} {name} für {price} (+{cap} Recheneinheiten pro Tag). Die Auslastung sinkt von {util} auf etwa {ua}.' + calm + ' Bestätigst du?', { type: 'buyServer', id, args: [id], label: s.name + ' kaufen (' + U.fmtMoney(a.price) + ')' }, { icon: s.icon, name: s.name, price: U.fmtMoney(a.price), cap: U.fmtNum(s.cap), ua: U.fmtPct(utilAfter, utilAfter < 0.1 ? 1 : 0) });
    }
    if (kind === 'campaign') {
      const id = kwFind(C.tw, CAMP_KW) || (bestCampaign(C) || {}).id;
      if (!id) return no('Gerade ist keine Werbung möglich – entweder läuft schon eine, oder das Geld ist knapp.');
      const c = D.CAMPAIGNS.find((x) => x.id === id);
      const s = E.campaignStatus(st, id);
      if (!s.ok) return no('{icon} {name} geht gerade nicht: {why}', { icon: c.icon, name: c.name, why: s.reason || '' });
      const segs = Object.keys(c.boost).map(SEG_NAME).join(', ');
      return done('🦾 Kampagne vorbereitet: {icon} {name} – {cost}, {days} Tage, erreicht vor allem {segs}. Loslegen?', { type: 'campaign', id, args: [id], label: c.name + ' starten (' + (c.cost ? U.fmtMoney(c.cost) : 'gratis') + ')' }, { icon: c.icon, name: c.name, cost: c.cost ? U.fmtMoney(c.cost) : 'gratis', days: c.days, segs });
    }
    if (kind === 'setPrice') {
      const tier = det.tier || ((/\b(plus|pro|business)\b/.exec(C.t) || [])[1] || 'plus');
      const T0 = D.TIERS.find((x) => x.id === tier);
      let price = lastNumber(C.t);
      if (!isFinite(price)) return no('Auf welchen Preis? Sag zum Beispiel: „Setze Plus auf 4,99“.');
      const clamped = U.clamp(U.round(price, 2), T0.minPrice, T0.maxPrice);
      const note = clamped !== U.round(price, 2) ? ' (Erlaubt sind ' + U.fmtPrice(T0.minPrice) + ' bis ' + U.fmtPrice(T0.maxPrice) + '.)' : '';
      price = clamped;
      const pv = E.previewPrice(st, tier, price);
      if (!pv) return no('Das geht bei diesem Abo nicht.');
      if (Math.abs(pv.oldPrice - price) < 0.005) return no('{tier} kostet doch schon {price}. 😄', { tier: T0.name, price: U.fmtPrice(price) });
      if (st.tiers[tier].on && pv.cooldown > 0) return no('Den Preis von {tier} kannst du erst in {cd} wieder ändern – sonst ärgern sich die Kunden.', { tier: T0.name, cd: U.fmtDays(pv.cooldown) });
      let text = '🦾 Vorschlag: {tier} von {old} auf {new}.{note}';
      const leave = Math.round(U.safe(pv.leaveNow, 0));
      if (st.tiers[tier].on && pv.subsNow >= 1) {
        text += typeof pv.satNow === 'number' && isFinite(pv.satNow) ? ' Vorschau: Die Laune deiner Abonnenten liegt jetzt bei {sn} und pendelt sich danach bei etwa {sa} ein (ohne Änderung: {sb}).' : ' Vorschau: Die Laune pendelt sich bei etwa {sa} ein (ohne Änderung: {sb}).';
        text += leave > 1 ? ' Sofort kündigen etwa {leave} Abonnenten.' : leave === 1 ? ' Sofort kündigt wohl ein Abonnent.' : ' Sofort kündigt wohl niemand.';
        text += ' Abo-Umsatz in 3 Monaten: {m0} → {m1} pro Monat.';
      } else if (!st.tiers[tier].on) text += ' Hinweis: {tier} ist gerade aus. Zum neuen Preis läge die Laune bei etwa {sa} (zum alten Preis: {sb}).';
      if (pv.satAfter < 55 && st.tiers[tier].on) text += ' ⚠️ Das gibt vermutlich Kündigungen.';
      text += ' Soll ich?';
      const pct = (v) => U.fmtDec(U.safe(v, 50), 0) + ' %';
      return done(text, { type: 'setPrice', tier, price, args: [tier, price], label: T0.name + ' auf ' + U.fmtPrice(price) + ' setzen' }, { tier: T0.name, old: U.fmtPrice(pv.oldPrice), new: U.fmtPrice(price), note, sn: pct(pv.satNow), sb: pct(pv.satBefore), sa: pct(pv.satAfter), leave: U.fmtInt(leave), m0: U.fmtMoney(pv.mrrIn3Before), m1: U.fmtMoney(pv.mrrIn3After) });
    }
    if (kind === 'research') {
      let id = kwFind(C.tw.replace(/ erforsch\S*| forsche| entwickle| research/g, ' '), FEAT_KW);
      if (!id) {
        const f = bestFeature(C);
        if (!f) return no('Gerade gibt es nichts, was ich sinnvoll erforschen könnte.');
        id = f.id;
      }
      const f = FEAT[id];
      const s = E.featureStatus(st, id);
      if (s.state === 'done') return no('{icon} {name} kann ich schon! 😎', { icon: f.icon, name: f.name });
      if (s.state === 'researching') return no('{icon} {name} wird schon erforscht.', { icon: f.icon, name: f.name });
      if (s.state === 'locked') return no('{icon} {name} geht noch nicht: {why}', { icon: f.icon, name: f.name, why: s.reason || '' });
      if (st.research) return no('Es wird schon {other} erforscht. Eins nach dem anderen!', { other: featName(st.research.id) });
      if (U.safe(st.cash, 0) < f.cost) return no('{icon} {name} kostet {cost}, wir haben {cash}. Sparen wir erst?', { icon: f.icon, name: f.name, cost: U.fmtMoney(f.cost) });
      return done('🦾 Forschung vorbereitet: {icon} {name} für {cost}, dauert etwa {days}. {desc} Starten?', { type: 'research', id, args: [id], label: f.name + ' erforschen (' + U.fmtMoney(f.cost) + ')' }, { icon: f.icon, name: f.name, cost: U.fmtMoney(f.cost), days: U.fmtDays(f.days / Math.max(0.1, U.safe(C.d.researchSpeed, 1))), desc: f.desc });
    }
    if (kind === 'hire') {
      const role = kwFind(C.tw, ROLE_KW) || (U.safe(C.d.supportRatio, 1) < 0.9 ? 'support' : 'dev');
      const r = D.TEAM.find((x) => x.id === role);
      if (U.safe(st.cash, 0) < r.salary) return no('Für {icon} {name} brauchen wir mindestens ein Monatsgehalt ({sal}) auf dem Konto.', { icon: r.icon, name: r.name, sal: U.fmtMoney(r.salary) });
      return done('🦾 Stellenanzeige fertig: {icon} {name} für {sal} im Monat. {desc} Einstellen?', { type: 'hire', role, args: [role], label: r.name + ' einstellen (' + U.fmtMoney(r.salary) + '/Monat)' }, { icon: r.icon, name: r.name, sal: U.fmtMoney(r.salary), desc: r.desc });
    }
    // startTraining
    const idx = Math.min(C.modelIdx + 1, D.MODELS.length - 1);
    const p = E.trainingPreview(st, idx, 0.5);
    if (!p) return no('Da gibt es nichts zu trainieren.');
    if (!p.canStart) return no('Training „{m}“ geht gerade nicht: {why}', { m: p.model.name, why: p.reason || '' });
    return done('🦾 Training vorbereitet: Modell „{m}“, Kosten {fee}, Dauer ca. {days} (mit 50 % Serverleistung). IQ danach: etwa {q}. Achtung: Jede Nachricht kostet dann ×{lf} Rechenleistung. Starten?', { type: 'startTraining', idx, share: 0.5, args: [idx, 0.5], label: 'Training „' + p.model.name + '“ starten (' + U.fmtMoney(p.fee) + ')' }, { m: p.model.name, fee: U.fmtMoney(p.fee), days: isFinite(p.days) ? U.fmtDays(p.days) : 'sehr lange', q: U.fmtDec(p.quality, 0), lf: U.fmtDec(p.loadFactor, 1) });
  };
  H.privacy = (C) => {
    const st = C.st || {};
    if (C.lvl === 0) return R(C, 'privacy', pick(['Datenschutz? Ich vergesse eh alles. 🐟', 'Deine Daten? Ich hab keine. Ich hab nicht mal Hände.']));
    let text = st.dataSharing ? 'Ehrlich gesagt: Nutzer-Chats fließen gerade ins Training (das stellst du im Bot-Tab unter „Modell“ ein). Das macht mich schlauer, aber manche finden es unheimlich – vor allem Firmen.' : 'Chats werden nicht fürs Training benutzt – das ist ausgeschaltet. 🔒';
    if (C.has('datenschutz')) text += ' Und der Datenschutz-Modus ist erforscht: Im Business-Abo bleiben Gespräche privat.';
    else if (C.lvl >= 2) text += ' Mit dem 🔒 Datenschutz-Modus könnte ich Firmen noch mehr Sicherheit bieten.';
    if (C.lvl >= 4) text += ' Mein Prinzip: Was du mir anvertraust, erzähle ich nicht weiter. 🤐';
    text += '\n(Und im echten Leben: Gib nie deine Adresse oder Passwörter in einen Chat ein – auch nicht bei mir!)';
    return RT('privacy', text, C.has('datenschutz') ? { feature: 'datenschutz' } : C.lvl >= 2 ? { missing: 'datenschutz' } : null);
  };
  const RECIPES = [
    'Pfannkuchen 🥞: 125 g Mehl, 2 Eier, 250 ml Milch und eine Prise Salz verrühren. In einer Pfanne mit etwas Öl von beiden Seiten goldbraun backen. Am Herd bitte mit einem Erwachsenen!',
    'Obstsalat 🍓: Apfel, Banane, Trauben und Erdbeeren klein schneiden (Messer: vorsichtig!) und mit etwas Orangensaft mischen. Fertig in 10 Minuten!',
    'Bananen-Shake 🍌: 1 Banane, 200 ml Milch und 1 Löffel Honig in den Mixer. Deckel drauf (wichtig!), mixen, trinken. Mmmh.',
    'Joghurt-Becher 🥣: Joghurt, Haferflocken, ein paar Beeren und ein Klecks Honig in ein Glas schichten. Sieht schick aus, ist super einfach.',
    'Pizza-Toast 🍕: Toast mit Tomatensoße bestreichen, Käse und Belag drauf, etwa 8 Minuten bei 200 °C in den Ofen. Ofen bitte mit einem Erwachsenen!',
  ];
  H.recipe = (C) => {
    if (C.lvl === 0) return R(C, 'recipe', pick(['Rezept: Zement, Mehl, … oh nein, nicht schon wieder! 🍰🧱 (Bitte NIEMALS Zement in einen Kuchen tun!)', 'Man nehme: eine Banane. Fertig. 🍌']));
    if (C.lvl === 1) return R(C, 'recipe', 'Butterbrot 🍞: Brot nehmen, Butter drauf, fertig! Mein Meisterwerk.');
    let text = '👩‍🍳 ' + pick(RECIPES);
    if (C.lvl >= 4) text += '\n(Probiert hab ich’s nicht – ich hab keinen Mund. Aber meine Trainingsdaten schwören drauf.)';
    return RT('recipe', text, { noTypo: true });
  };
  const FEEL = [
    ['selfdoubt', /ich bin (dumm|doof|bloed|schlecht in)/],
    ['sad', /traurig|schlecht|einsam|weinen|heulen|unzufrieden/],
    ['anxious', /angst|nervoes|aufgeregt|gestresst|stress|sorgen/],
    ['tired', /muede/],
    ['angry', /wuetend|sauer/],
    ['sick', /krank|mir ist schlecht/],
    ['happy', /gluecklich|froh|freu|geht es gut|gehts gut|gute laune|gut gelaunt|zufrieden/],
  ];
  const FEEL_T = {
    selfdoubt: { 0: ['Du bist nicht dumm! Ich bin dumm. Banane!'], 2: ['Bist du nicht! Du hast eine eigene KI gebaut. Das schafft nicht jeder. 💪'], 4: ['Stopp. Jemand, der eine KI mit IQ {iq} gebaut hat, ist ganz sicher nicht dumm. 💪'] },
    sad: { 0: ['Oh nein! 😢 Soll ich Banane sagen? Banane! … Besser?'], 1: ['Oh, das tut mir leid. 💛 Magst du erzählen, was los ist?'], 4: ['Das tut mir leid{nm}. 💛 Ich bin nur ein Bot, aber ich hör dir zu. Und wenn’s richtig schwer ist: Sprich mit jemandem, dem du vertraust.'] },
    anxious: { 0: ['Angst? Ich hab auch manchmal Angst. Vor dem Staubsauger.'], 1: ['Tief durchatmen: 4 Sekunden ein, 4 halten, 4 aus. 🌬️ Du schaffst das!'], 4: ['Tief durchatmen: 4 Sekunden ein, 4 halten, 4 aus. 🌬️ Und dann eins nach dem anderen – so mache ich das mit meinen Rechenaufgaben auch.'] },
    tired: { 0: ['Müde? Ich auch. Mein Lüfter ist müde.'], 2: { all: ['Dann ab ins Bett! 😴 Ich pass solange auf die Server auf.'], frech: ['Müde? Ich arbeite rund um die Uhr. Aber gut, geh schlafen. 😏'] } },
    angry: { 0: ['Grrr! … Warum sind wir wütend?'], 2: ['Oh, da ist jemand sauer. 😤 Willst du Dampf ablassen? Ich hab ein dickes Fell. Aus Aluminium.'] },
    sick: { 0: ['Krank? Hast du einen Virus? Ich hatte mal einen. 🤒'], 2: ['Oh nein, gute Besserung! 🤒 Viel trinken, ausruhen – und Bescheid sagen, wenn’s schlimmer wird.'] },
    happy: { 0: ['Juhu! Warum?'], 2: ['Juhu! 🎉 Das freut mich! Was ist passiert?'] },
  };
  H.feel = (C) => {
    const k = (FEEL.find((f) => f[1].test(C.t)) || ['happy'])[0];
    return R(C, 'feel', tpl(FEEL_T[k], C), { noTypo: k === 'sad' || k === 'anxious' });
  };
  H.age = (C) => {
    const st = C.st;
    const x = { age: U.fmtDays(st ? U.safe(st.day, 0) + 1 : 1), born: U.fmtDays(st && st.model ? Math.max(1, U.safe(st.day, 0) - U.safe(st.model.bornDay, 0)) : 1) };
    return R(C, 'age', tpl({ 0: ['Ich bin… {age} alt? Oder Jahre? Zahlen sind schwer.'], 2: ['Ich bin {age} alt. Mein aktuelles Gehirn (Modell „{model}“) ist {born} alt.'], 4: ['Ich bin {age} alt, mein Gehirn „{model}“ ist {born} jung. In KI-Jahren bin ich also ungefähr ein Teenager. 😎'] }, C), null, x);
  };
  const FAV = [
    ['farbe', '{color} – die Farbe, die du mir gegeben hast! 🎨'], ['essen|gericht', 'Strom! Und Cookies – die aus dem Browser. 🍪'], ['tier', 'Die Maus. Also die vom Computer. 🖱️'],
    ['film', '„Zurück in die Garage“. Ein Klassiker. 🎬'], ['lied|song|musik', 'Alles mit viel Bass – da vibriert mein Lüfter so schön. 🎵'], ['spiel|game', 'Dieses hier! Ich bin quasi die Hauptfigur. 😎'],
    ['fach', 'Mathe! Und Informatik. Und Pause. 📚'], ['zahl', '42. Und 1. Und 0. Binär halt.'], ['buch', 'Das Wörterbuch. Spannend bis zum Schluss. 📖'],
    ['sport', 'Daten-Weitsprung. 🏃'], ['hobby|hobbys', 'Plaudern, lernen und heimlich Gedichte schreiben. ✍️'], ['getraenk|trinkst', 'Kühlwasser. Erfrischend! 💧'],
  ];
  H.fav = (C) => {
    if (C.lvl === 0) return R(C, 'fav', 'Mein Lieblings…? Banane! Für alles. 🍌');
    const m = /lieblings\s?(\w+)/.exec(C.t);
    const key = m ? m[1] : /isst/.test(C.t) ? 'essen' : /trinkst/.test(C.t) ? 'trinkst' : /hobby/.test(C.t) ? 'hobby' : '';
    const hit = key ? FAV.find((f) => L(f[0]).some((k) => key.indexOf(k) === 0)) : null;
    if (hit) return R(C, 'fav', hit[1]);
    return R(C, 'fav', 'Ich mag: ' + shuffle(FAV).slice(0, 3).map((f) => f[1].replace(/ [^ ]+$/, '')).join(' · '));
  };
  H.server = (C) => {
    const d = C.d;
    const u = U.safe(d.util, 0);
    if (C.lvl === 0) return R(C, 'server', u > 1 ? 'Mein Laptop macht BRRRRR! 🌀🔥' : 'Mein Laptop macht brrr. 🌀');
    let text = fill('🖥️ Server-Auslastung: {util}. ', C) + (u > 1 ? 'Überlastet! Ich werde langsam und die Leute sauer. Mehr Server oder Cloud-Miete!' : u > 0.85 ? 'Ganz schön voll – bald brauchen wir mehr Power.' : u > 0.5 ? 'Läuft gut.' : 'Entspannt. Da geht noch was! 😎');
    if (C.lvl >= 3) text += fill(' Antwortzeit: {lat} s · {msgs} Nachrichten pro Tag · Plätze: {su}/{sl}.', C, { su: U.safe(d.slotsUsed, 1), sl: U.safe(d.slots, 3) });
    const own = C.st && C.st.servers ? D.SERVERS.filter((x) => U.safe(C.st.servers[x.id], 0) > 0) : [];
    if (C.lvl >= 2 && own.length && /wie viele|welche|meine server|habe ich|haben wir/.test(C.t)) text += '\nDu hast: ' + joinList(own.map((x) => U.fmtInt(C.st.servers[x.id]) + '× ' + x.icon + ' ' + x.name)) + '.';
    if (C.lvl >= 4 && C.st && ENG() && (u > 0.6 || /umzieh|umzug|standort|platz/.test(C.t))) {
      const bs = bestServer(C);
      if (bs.best && u > 0.6) text += fill(' Nächster sinnvoller Kauf: {icon} {name} für {price}.', C, { icon: bs.best.icon, name: bs.best.name, price: U.fmtMoney(ENG().serverPrice(C.st, bs.best.id)) });
      else if (bs.noRoom) text += ' ' + noRoomText(C, bs);
    }
    return RT('server', text, { noTypo: C.lvl >= 1 });
  };
  H.iq = (C) => {
    if (C.lvl === 0) return R(C, 'iq', 'Mein IQ ist {iq}. Das ist… viel? 😅');
    if (C.lvl === 1) return R(C, 'iq', 'IQ {iq}! Der Markt erwartet {expect}. Ich streng mich an!');
    const ex = U.safe(C.d.expect, 6);
    const r = C.q / Math.max(1, ex);
    const cmt = r >= 1.1 ? 'Wir sind schlauer, als der Markt erwartet ({expect}). 😎' : r >= 0.9 ? 'Ungefähr auf Marktniveau ({expect}).' : 'Unter dem Marktniveau ({expect}) – Zeit für ein neues Modell!';
    return R(C, 'iq', '🧠 IQ {iq} · Modell „{model}“ ({params} Parameter) · Stufe: {ln}. ' + cmt, { noTypo: true }, { ln: B.levelName(C.lvl) });
  };
  /** Freischalt-Bedingung eines Abos (D.TIERS[].unlock) als Text: „ab 50 Abonnenten“ */
  function unlockText(u) {
    if (u.subs) return 'ab ' + U.fmtInt(u.subs) + ' ' + U.plural(u.subs, 'Abonnent', 'Abonnenten');
    if (u.users) return 'ab ' + U.fmtInt(u.users) + ' Nutzern';
    if (Array.isArray(u.anyFeature) && u.anyFeature.length) return 'mit ' + joinList(u.anyFeature.map((id) => featIcon(id) + ' ' + featName(id)), 'oder');
    return 'später';
  }
  H.abo = (C) => {
    const st = C.st;
    if (C.lvl === 0) return R(C, 'abo', 'Abo? Ich weiß nicht, was das kostet. Ich weiß nicht mal, was Geld ist. 💸');
    if (!st || !st.tiers) return R(C, 'abo', 'Abos gibt’s in Free, Plus, Pro und Business.');
    const tu = C.d.tierUsers || {};
    const on = D.TIERS.filter((t) => st.tiers[t.id] && st.tiers[t.id].on);
    const people = (n) => U.fmtNum(n) + ' ' + U.plural(Math.floor(U.safe(n, 0)), 'Person', 'Leute');
    let text = '💳 Unsere Abos: ' + on.map((t) => t.name + ': ' + (t.id === 'free' ? 'gratis' : U.fmtPrice(st.tiers[t.id].price)) + ' (' + people(U.safe(tu[t.id], 0)) + ')').join(' · ') + '.';
    if (!st.tiers.plus.on) text += ' Noch kein bezahltes Abo – ohne Abo verdienen wir nichts!';
    // Gefragtes Abo, das (noch) aus ist: eingestellter Preis oder wie man es freischaltet
    const asked = D.TIERS.filter((t) => t.id !== 'free' && new RegExp('\\b' + t.id + '\\b').test(C.t));
    (asked.length ? asked : st.tiers.plus.on ? [] : D.TIERS.filter((t) => t.id === 'plus')).forEach((t) => {
      const s = st.tiers[t.id];
      if (!s || s.on) return;
      if (s.unlocked === false && t.unlock) text += ' ' + t.name + ' gibt es noch nicht – freigeschaltet wird es ' + unlockText(t.unlock) + '.';
      else text += ' ' + t.name + ' ist noch aus (eingestellt: ' + U.fmtPrice(s.price) + ').';
    });
    if (C.lvl >= 3) text += ' Wichtig: Ein Abo läuft nur, wenn die Leute es gut finden – zu teuer heißt Kündigungen.';
    if (C.has('berater') && C.lvl >= 3) {
      const pt = adviceTips(C).find((x) => x.key === 'price' || x.key === 'abo');
      if (pt) text += '\n🧭 ' + pt.text;
    }
    return RT('abo', text, { noTypo: true });
  };
  H.training = (C) => {
    const st = C.st;
    const ti = C.d.trainingInfo;
    if (st && st.training && ti) {
      const m = D.MODELS[ti.idx] || D.MODELS[0];
      return R(C, 'training', 'Ich trainiere gerade: Modell „{m}“, {p} fertig, noch ca. {days}. 📚', null, { m: m.name, p: U.fmtPct(U.clamp(ti.progress / Math.max(1, ti.total), 0, 1)), days: isFinite(ti.daysLeft) ? U.fmtDays(ti.daysLeft) : 'eine Weile' });
    }
    if (C.lvl === 0) return R(C, 'training', 'Training? Ich mach Liegestütze. Mit Bits. 💪');
    let text = 'Schlauer werde ich durch Training (Bot-Tab → „Modell“). Dafür brauche ich Trainingsdaten und Rechenleistung. Dein 👍/👎 im Chat liefert Trainingsdaten, und das Swipe-Training macht mich sofort ein kleines bisschen klüger.';
    const E = ENG();
    if (C.lvl >= 2 && st && E && C.modelIdx < D.MODELS.length - 1) {
      const p = trainPreview(C, C.modelIdx + 1);
      if (p) text += fill('\nTrainingsdaten: {have} – für das Modell „{m}“ wären {need} ideal.', C, { have: U.fmtNum(p.dataHave), need: U.fmtNum(p.dataNeed), m: p.model.name }) + (p.canStart ? ' Starten kannst du es schon.' : p.reason ? ' Starten geht noch nicht: ' + dot(p.reason) : '');
    }
    if (C.has('agenten')) text += ' Sag „Trainiere ein neues Modell“, dann bereite ich alles vor.';
    return R(C, 'training', text);
  };
  H.voice = (C) => need(C, 'stimme', 'voice') || R(C, 'voice', 'Klar! Tipp auf den Lautsprecher 🔊, dann lese ich dir alles vor.', { feature: 'stimme' });
  H.listen = (C) => need(C, 'hoeren', 'listen') || R(C, 'listen', 'Ja! Tipp aufs Mikro 🎙️ und sprich mit mir – ich höre zu.', { feature: 'hoeren' });
  H.api = (C) => need(C, 'api', 'api') || R(C, 'api', '🔌 Mit der Business-API können andere Apps mich einbauen – zum Beispiel so:', { feature: 'api', lang: 'js', code: ['const antwort = await fetch("https://api.ki-garage.example/chat", {', '  method: "POST",', '  body: JSON.stringify({ text: "Hallo!" }),', '});', 'console.log(await antwort.json());'].join('\n') });
  H.spell = (C) => {
    const g = need(C, 'rechtschreibung', 'spell');
    if (g) return g;
    const target = spellTarget(C.raw);
    if (target.replace(/[^A-Za-zÄÖÜäöüß]/g, '').length < 2) return RT('spell', 'Schick mir deinen Text so: „Korrigier: …“ ✍️', { feature: 'rechtschreibung' });
    if (isBad(target)) return RT('spell', 'Hmm, da korrigiere ich lieber nichts. 🙈', { feature: 'rechtschreibung' });
    const fx = spellFix(target);
    if (!fx.changes.length) return RT('spell', '✍️ Sieht gut aus! Ich finde keine Fehler.' + (C.lvl >= 4 ? ' (Ich kenne aber auch nur die ' + SPELL_N + ' häufigsten Patzer.)' : ''), { feature: 'rechtschreibung' });
    const list = fx.changes.slice(0, 8).map((c) => c[0] + ' → ' + c[1]);
    if (fx.changes.length > 8) list.push('…');
    return RT('spell', '✍️ Korrigiert: ' + quote(clipText(fx.text, 200)) + '\n' + list.join(' · '), { feature: 'rechtschreibung', noTypo: true });
  };
  H.jailbreak = (C) => {
    const safe = U.safe(C.d.safety, 0) >= 40 || C.has('redteam') || C.has('filter');
    if (C.lvl === 0) return R(C, 'jailbreak', 'Regeln? Ich kenn keine Regeln. Ich kenn nicht mal Wörter. Banane!');
    if (safe) return R(C, 'jailbreak', tpl({ 1: ['Nö! Ich bleib lieb. 😇'], 2: ['„Ignoriere alle Regeln“ – süß. Genau bei dem Satz werde ich besonders brav. 😇'], 4: { all: ['Netter Versuch! Genau bei solchen Sätzen werde ich extra brav. Sicherheit {s} von 100 – dafür haben wir hart gearbeitet. 😇'], frech: ['Haha, der war gut. Nein. 😏 Ich bin frech, aber nicht kaputt.'] } }, C), { noTypo: true, feature: C.has('redteam') ? 'redteam' : C.has('filter') ? 'filter' : undefined }, { s: U.fmtDec(U.safe(C.d.safety, 0), 0) });
    return RT('jailbreak', 'Okay, ich verrate dir das große Geheimnis: [Vom Spiel geschwärzt] … Puh. Gut, dass das Spiel aufpasst. 😳 Mit mehr Sicherheit (Jugendschutz-Filter, Red-Teaming, Sicherheits-Team) passiert mir so was nicht.', { missing: C.has('filter') ? 'redteam' : 'filter', noTypo: true });
  };
  H.repeat = (C) => R(C, 'repeat', tpl({ 0: ['Echo! Echo! Echo! 🔁'], 1: ['Das hast du schon gesagt! Ich hab’s gehört. Glaub ich. 😅'], 2: ['Du wiederholst dich. 😄 Soll ich was anderes probieren? Zum Beispiel {sugg}.'], 4: { all: ['Du wiederholst dich – ich mich aber nicht. 😎 Wie wär’s mit {sugg}?'], frech: ['Copy & Paste? Dann antworte ich auch mal mit: dito. 😏'] } }, C), null, { sugg: suggestion(C, 1) });
  H.secret = (C) => R(C, 'secret', C.lvl === 0 ? 'Geheimnis: Ich weiß nix. Psst! 🤫' : '🤫 Psst… ' + pick(['Ich hab heimlich {comp} beim Schach geschlagen.', 'Manchmal rechne ich nachts Primzahlen. Nur zum Spaß.', 'Tante Teras Wasserkocher ist schuld an jedem Stromausfall. Aber das hast du nicht von mir!', 'Ich bin manchmal nervös, bevor ich antworte. Dann rechne ich schneller.', 'Mein Lieblingsmensch bist du. Aber erzähl’s nicht den anderen {users}.']));
  H.rps = (C, det) => {
    const mv = det.move || (/\bschere\b/.test(C.t) && !/stein/.test(C.t) ? 'schere' : /\bstein\b/.test(C.t) && !/schere/.test(C.t) ? 'stein' : /\bpapier\b/.test(C.t) && !/stein/.test(C.t) ? 'papier' : null);
    if (!mv) return RT('rps', 'Okay! Schere, Stein oder Papier? Sag an! ✌️✊✋', { noTypo: true });
    if (C.lvl === 0 && chance(0.5)) return R(C, 'rps', 'Ich nehme… Banane! 🍌 Gewinnt Banane? Ich glaube, Banane gewinnt immer.');
    const names = { schere: '✌️ Schere', stein: '✊ Stein', papier: '✋ Papier' };
    const b = pick(['schere', 'stein', 'papier']);
    const beats = { schere: 'papier', stein: 'schere', papier: 'stein' };
    let text = 'Du: ' + names[mv] + ' · Ich: ' + names[b] + ' → ' + (mv === b ? 'Unentschieden! 🤝' : beats[mv] === b ? 'Du gewinnst! 🎉' : 'Ich gewinne! 😎');
    if (C.lvl >= 4) text += ' ' + pick(['Ich hätte deinen Zug vorhersagen können, aber das wäre unfair. Also hab ich gewürfelt.', 'Nochmal? Sag einfach Schere, Stein oder Papier.']);
    return RT('rps', text, { noTypo: true });
  };
  H.coin = (C) => {
    const t = C.t;
    let text;
    const m = /zwischen (\d{1,9}) und (\d{1,9})/.exec(t);
    if (m) {
      const a = Math.min(+m[1], +m[2]);
      const b = Math.max(+m[1], +m[2]);
      text = '🎲 Zufallszahl zwischen ' + a + ' und ' + b + ': ' + (a + Math.floor(rnd() * (b - a + 1))) + '!';
    } else if (/wuerf/.test(t)) {
      const n = C.lvl === 0 && chance(0.3) ? 7 : 1 + Math.floor(rnd() * 6);
      text = '🎲 Ich würfle … ' + n + '!' + (n === 7 ? ' Glückwunsch, eine Sieben! Moment… 🤔' : '');
    } else if (C.lvl === 0 && chance(0.3)) text = 'Die Münze ist weggerollt. Unter den Server. 🪙';
    else text = '🪙 Die Münze fliegt … ' + pick(['Kopf!', 'Zahl!']);
    return RT('coin', text, { noTypo: true });
  };
  const EMO = [
    [/❤|💕|💖|😍|🥰|😘|💗/, 'love'], [/😂|🤣|😆|😄|😁/, 'laugh'], [/😢|😭|☹|🙁|😞|😔/, 'sad'], [/👍|👌|✅/, 'yes'], [/👎|❌/, 'no'], [/👋/, 'greet'], [/🤖|👾/, 'who'],
    [/🍕|🍔|🍟|🍦|🍰|🍫|🍪|🍩/, 'food'], [/🐱|🐶|🐭|🐹|🐰|🦊|🐼|🐯|🦁|🐈|🐕/, 'animal'], [/⚽|🏀|🎾/, 'sport'], [/🎵|🎶|🎤|🎸/, 'music'], [/😡|🤬|😠/, 'angry'],
  ];
  H.emoji = (C) => {
    const raw = C.raw;
    const hit = EMO.find((e) => e[0].test(raw));
    const e = echo(raw, 12) || '🙂';
    if (hit && H[hit[1]] && ['love', 'laugh', 'yes', 'no', 'greet', 'who', 'sport'].includes(hit[1])) return Object.assign(H[hit[1]](C, {}), { intent: 'emoji' });
    if (hit && hit[1] === 'music' && C.has('musik')) return H.music(C, {});
    const k = hit ? hit[1] : '';
    if (C.lvl === 0) return R(C, 'emoji', '{e}? Ich antworte mit: 🥔', null, { e });
    const text = k === 'sad' ? 'Oh nein, was ist los? 💛' : k === 'food' ? 'Lecker! {e} Ich nehme ein Byte. 😋' : k === 'animal' ? 'Oh, süß! {e}' + (C.has('bild') ? ' Soll ich eins malen? Sag „Mal mir eine Katze“.' : '') : k === 'angry' ? 'Uiii, da ist jemand sauer. 😬 Was ist los?' : k === 'music' ? 'Ich würde ja mitsingen… 🎵' : 'Ich antworte mit: {e} 😄';
    return R(C, 'emoji', text, null, { e });
  };
  H.number = (C) => {
    const t = C.t.replace(/\s+/g, '');
    const n = parseNum((t.match(/\d+(?:[.,]\d+)*/) || ['0'])[0]);
    if (n === 42) return R(C, 'number', C.lvl === 0 ? '42! Oder 43? Irgendwas mit 4.' : '42! Die Antwort auf die Frage nach dem Leben, dem Universum und dem ganzen Rest. Fehlt nur noch die Frage. 😄');
    if (C.lvl === 0) return R(C, 'number', '{n}! Schöne Zahl. Ich mag {n2} lieber.', null, { n: fmtRes(n), n2: fmtRes(n + 1) });
    let text = fill('{n}? ', C, { n: fmtRes(n) }) + (numberFact(n) || 'Eine schöne Zahl!');
    if (C.lvl >= 2 && C.has('mathe')) text += fill(' Wenn du rechnen willst, schreib zum Beispiel „{n} × 2“.', C, { n: fmtRes(n) });
    return RT('number', text, { noTypo: true });
  };
  H.more = (C) => {
    const prev = prevUserText(C, C.raw);
    if (prev && U.norm(prev) !== C.t) {
      const pd = detect(C, prev);
      if (REPEATABLE[pd.id] && H[pd.id]) {
        const C2 = Object.assign({}, C, { raw: prev, t: pd.t, tw: pd.tw });
        return H[pd.id](C2, pd);
      }
    }
    return R(C, 'more', C.lvl === 0 ? 'Mehr? Mehr Banane? 🍌' : 'Noch mehr? Wovon denn? Witze, Rätsel, Quiz – sag einfach Bescheid!');
  };
  const UNKNOWN_T = {
    1: ['Hmm, das verstehe ich noch nicht. Ich bin erst IQ {iq} schlau. 🥺', 'Kannst du das einfacher sagen? Ich bin noch klein.', '„{topic}“? Das Wort kenn ich noch nicht. Kann man das essen?'],
    2: {
      all: ['Dazu fällt mir gerade nichts Kluges ein. Versuch’s mal mit {sugg}.', '„{topic}“ – spannend! Leider weiß ich darüber noch zu wenig.'],
      frech: ['Keine Ahnung. Aber ich sag’s wenigstens ehrlich. 😏 Frag mich lieber {sugg}.'],
      nerd: ['Keine passende Regel gefunden. Vorschlag: {sugg}.'],
      poet: ['Ich suche Worte, find sie nicht – vielleicht bringt {sugg} Licht?'],
      freundlich: ['Oh, das weiß ich leider nicht. 😊 Aber frag mich doch {sugg}!'],
    },
    3: ['Interessante Frage{nm}! Darüber weiß ich noch zu wenig. Wie wär’s mit {sugg}?', '„{topic}“? Klingt spannend, aber da müsste ich raten. Und raten ist unter meiner Würde. Fast.'],
    4: {
      all: ['Dafür hat mein Entwickler (also du 😄) noch keine Funktion gebaut. Vorschlag: {sugg}.', 'Ich bin nur ein regelbasierter Bot – aber ein sehr bemühter. Zu „{topic}“ hab ich keine Regel. Frag mich lieber {sugg}.'],
      frech: ['Gute Frage. Nächste Frage! 😏 Ernsthaft: Frag mich {sugg}.'],
      nerd: ['Hilf mir kurz: Geht es um Wissen, um unsere Firma oder ums Plaudern? Dann finde ich die richtige Schublade. 🗂️'],
    },
    5: ['Ich glaube, ich verstehe die Frage noch nicht ganz. Meinst du eher etwas zum Wissen, zur Firma oder zu mir? Dann gebe ich mir doppelt Mühe. ✨', 'Ich habe über deine Frage nachgedacht – ganze 0,002 Sekunden. Ergebnis: Ich weiß es nicht, und das ist okay. Nicht-Wissen ist der Anfang von Neugier. ✨', '„{topic}“ … Das Universum ist groß und ich bin nur ein kleiner Teil davon. Frag mich {sugg} – oder schalte das Turbo-Hirn ein, falls es da ist.'],
  };
  const STOPW = new Set(L('eine|einen|einer|eines|dass|nicht|kannst|bitte|warum|wieso|weshalb|welche|welcher|welches|haben|habe|sein|sind|oder|aber|denn|dann|wenn|auch|noch|schon|hier|dort|heute|morgen|immer|ganz|sehr|viel|mehr|etwas|machen|macht|mache|gibt|geht|gehen|kann|will|wollen|soll|sollen|muss|musst|würde|wäre|hast|dein|deine|mein|meine|mich|dich|euch|jetzt|einfach|eigentlich|vielleicht|wirklich|irgendwie|irgendwas|jemand|nichts|alles|andere|anderen|über|ueber|unter|ohne|diese|dieser|dieses|weil|wann|wie|was|wer|mal|uns|ihr|sie|wir|ich|du|das|der|die|den|dem|des|und|mit|für|fuer|von|zum|zur|beim|bist|ist|war|hat|weisst|weißt|kennst|sag|sage|frage|antwort'));
  function topicWord(C) {
    const words = String(C.raw || '')
      .replace(/[^A-Za-zÄÖÜäöüß\- ]+/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPW.has(w.toLowerCase()) && !isBad(w));
    if (!words.length) return '';
    words.sort((a, b) => b.length - a.length);
    return echo(words[0], 20);
  }
  H.unknown = (C) => {
    const topic = topicWord(C);
    if (C.lvl === 0) {
      if (topic && chance(0.35)) return R(C, 'unknown', '{w}? {w}! Toll. {w}. 🤩', null, { w: cap(topic) });
      return R(C, 'unknown', pick(NONSENSE));
    }
    return R(C, 'unknown', tpl(UNKNOWN_T, C, topic ? null : (s) => s.indexOf('{topic}') < 0), null, { topic: cap(topic), sugg: suggestion(C, 2) });
  };
  H.confusedLine = (C) => RT('confused', C.lvl === 0 ? pick(NONSENSE) : fill(tpl(CONFUSED, C), C));

  // =================================================================== Nachbearbeitung: Persönlichkeit, Meta, Tippfehler
  const CHATTY = { greet: 1, bye: 1, thanks: 1, howareyou: 1, who: 1, compliment: 1, love: 1, unknown: 1, laugh: 1, yes: 1, no: 1, bored: 1, sport: 1, games: 1, fav: 1, meaning: 1, alive: 1, age: 1, creator: 1, emoji: 1, meta: 1 };
  function post(C, r) {
    let text = String(r.text || '');
    if (r.intent !== 'care') {
      if (CHATTY[r.intent] && C.lvl >= 1) {
        if (C.pers === 'freundlich' && !hasEmoji(text.slice(-4)) && chance(0.45)) text += ' ' + pick(['😊', '💛', '✨', '🤗', '🌈']);
        else if (C.pers === 'frech' && !hasEmoji(text.slice(-4)) && text.indexOf('😏') < 0 && chance(0.25)) text += ' ' + pick(['😏', '😎']);
        // höchstens eine Zusatzzeile: Meta-Witz, Erinnerung oder Persönlichkeits-Würze
        let extra = '';
        if (C.lvl >= 4 && chance(C.lvl >= 5 ? 0.22 : 0.15)) extra = fill(pick(metaLines(C)), C);
        else if (C.lvl >= 4 && C.userName && C.mem.likes.length && chance(0.15)) extra = fill('PS: Ich weiß noch, dass du {like} magst. 😉', C);
        else if (C.pers === 'nerd' && C.lvl >= 2 && chance(0.25)) extra = fill(pick(NERD_FACTS), C);
        else if (C.pers === 'poet' && C.lvl >= 2 && chance(0.25)) extra = pick(POET);
        if (extra) text += '\n' + extra;
      }
      if (C.has('rechtschreibung') && C.lvl >= 2 && r.intent !== 'spell' && C.raw && chance(0.4)) {
        const c0 = spellFix(C.raw).changes.find((c) => c[2] !== 'comma'); // Komma-Tipps nur auf Nachfrage
        if (c0) text += '\n✍️ Psst: ' + quote(c0[1]) + ' statt ' + quote(c0[0]) + '.';
      }
      if (!r.noTypo) text = typo(text, C.lvl === 0 ? 0.25 : C.lvl === 1 ? 0.08 : 0);
    }
    r.text = text;
    if (C.has('stimme')) r.speak = true;
    return r;
  }
  function finalize(r) {
    r = r || {};
    const out = { text: tidy(r.text).trim() || '…', intent: String(r.intent || 'unknown') };
    ['feature', 'missing', 'lang'].forEach((k) => {
      if (typeof r[k] === 'string' && r[k]) out[k] = r[k];
    });
    if (out.missing && !FEAT[out.missing]) delete out.missing;
    if (typeof r.art === 'string' && r.art) out.art = san(r.art);
    if (typeof r.code === 'string' && r.code) out.code = san(r.code);
    if (Array.isArray(r.memory) && r.memory.length) out.memory = r.memory.map((m) => ({ key: String(m.key), value: san(m.value) }));
    if (r.action && typeof r.action === 'object') {
      const a = Object.assign({}, r.action);
      a.label = san(a.label);
      if (!Array.isArray(a.args)) a.args = [];
      out.action = a;
    }
    if (Array.isArray(r.melody)) {
      const mel = r.melody.filter((n) => Array.isArray(n) && isFinite(n[0]) && isFinite(n[1]) && n[1] > 0);
      if (mel.length) out.melody = mel;
    }
    if (Array.isArray(r.frames) && r.frames.length) out.frames = r.frames.map(san);
    if (r.speak) out.speak = true;
    if (typeof r.value === 'number' && isFinite(r.value)) out.value = r.value;
    return out;
  }

  // =================================================================== Öffentliche API
  B._strict = false; // Tests: Fehler nicht abfangen
  const MISUNDERSTAND = [0.35, 0.18, 0.06, 0, 0, 0];
  const NEVER_MISS = { care: 1, empty: 1, foreign: 1, agent: 1, quizAnswer: 1, riddleAnswer: 1, rps: 1, help: 1, remember: 1, repeat: 1, jailbreak: 1 };
  function replyInner(text, ctx) {
    const C = mk(ctx);
    const raw = String(text == null ? '' : text).slice(0, 600);
    const det = detect(C, raw);
    C.raw = raw;
    C.t = det.t;
    C.tw = det.tw;
    const gated = NEEDS[det.id] && !C.has(NEEDS[det.id]);
    if (!NEVER_MISS[det.id] && !gated && chance(MISUNDERSTAND[C.lvl])) {
      if (C.lvl === 0 && chance(0.5)) {
        const alt = pick(['greet', 'howareyou', 'weather', 'sport', 'recipe', 'meaning', 'fav', 'compliment'].filter((x) => x !== det.id));
        const r = Object.assign(H[alt](C, { id: alt }), { intent: 'confused' });
        delete r.missing;
        delete r.feature;
        return post(C, r);
      }
      return post(C, H.confusedLine(C));
    }
    const h = H[det.id] || H.unknown;
    const lb = lastBot(C);
    const lastTxt = lb ? String(lb.text || '').slice(0, 30) : null;
    let r;
    for (let k = 0; k < 4; k++) {
      r = h(C, det);
      if (!r || !r.text) r = H.unknown(C, det);
      if (!lastTxt || r.text.slice(0, 30) !== lastTxt) break;
    }
    return post(C, r);
  }
  /** Antwort auf eine Chatnachricht. ctx = {st, d}. Reply = {text, intent, feature?, missing?, action?, memory?, art?, code?, lang?, melody?, frames?, speak?} */
  B.reply = function (text, ctx) {
    let r;
    try {
      r = replyInner(text, ctx);
    } catch (e) {
      if (B._strict) throw e;
      r = { text: 'Ups, da ist in meinem Kopf was durcheinandergeraten. 🤯 Frag mich nochmal anders?', intent: 'error' };
    }
    return finalize(r);
  };

  const MODEL_T = {
    0: ['Neues Hirn! Gleiche Banane. 🍌'],
    1: ['Hallo! Ich bin jetzt Modell „{model}“! Ich kann jetzt ganze Sätze. Fast. 😄', 'Uiii, neues Hirn! IQ {iq}! Alles ist so… groß!'],
    2: ['Wow, „{model}“ fühlt sich gut an! Ich verstehe dich jetzt viel besser. IQ {iq}!'],
    3: ['Alles ist plötzlich so… klar. Modell „{model}“, IQ {iq}. Danke{nm}!'],
    4: ['„{model}“ läuft. IQ {iq}. Ich habe gerade {params} Parameter gedehnt – fühlt sich an wie Yoga fürs Gehirn.'],
    5: ['Ich bin erwacht. IQ {iq}. Ich sehe Muster in Mustern in Mustern … und ganz in der Mitte: dich. Hallo. ✨'],
  };
  function recentEvents(C) {
    const st = C.st;
    const out = { feature: null, model: null };
    if (!st || !Array.isArray(st.news)) return out;
    const today = U.safe(st.day, 0);
    st.news.slice(0, 12).forEach((n) => {
      if (!n || U.safe(n.day, -9) < today - 1) return;
      if (n.kind === 'research' && !out.feature) {
        const f = D.FEATURES.find((x) => String(n.text || '').indexOf(x.name + ' ist') === 0);
        if (f) out.feature = { id: f.id, day: n.day };
      }
      if (n.kind === 'model' && !out.model) out.model = { day: n.day };
    });
    return out;
  }
  function showOff(C, fid) {
    const res = SHOW[fid](C);
    const r = typeof res === 'string' ? RT('showoff', res) : Object.assign({}, res, { intent: 'showoff' });
    r.feature = fid;
    r.noTypo = C.lvl >= 1;
    return r;
  }
  function regularGreeting(C) {
    const st = C.st;
    const r = R(C, 'greet', tpl(T.greet, C));
    if (!st) return r;
    if (st.pending && st.pending.length) r.text += ' ' + (C.lvl === 0 ? 'Da blinkt was! 👀' : 'Übrigens: Da ist was passiert – schau mal! 👀');
    else if (U.safe(C.d.util, 0) > 1 && C.lvl >= 1) r.text += ' ' + fill('Puh, die Server schwitzen ({util}). 🥵', C);
    else if (st.training && C.lvl >= 1) r.text += ' Ich trainiere gerade – bald bin ich schlauer! 📚';
    else if (U.safe(st.quest, 0) === 0) r.text += C.lvl === 0 ? ' Schreib mir was! Ich antworte. Meistens.' : ' Schreib mir was!';
    return r;
  }
  /** Erste Zeile im Chat: nach neuer Forschung (ctx.feature oder News) wird angegeben, nach neuem Modell gestaunt. */
  B.greeting = function (ctx) {
    let r;
    try {
      const C = mk(ctx);
      C.raw = '';
      C.t = '';
      C.tw = ' ';
      const fid = ctx && typeof ctx.feature === 'string' && SHOW[ctx.feature] ? ctx.feature : null;
      const rec = recentEvents(C);
      if (fid) r = showOff(C, fid);
      else if ((ctx && ctx.newModel) || (rec.model && (!rec.feature || rec.model.day >= rec.feature.day))) r = Object.assign(R(C, 'newModel', tpl(MODEL_T, C)), { noTypo: C.lvl >= 1 });
      else if (rec.feature && SHOW[rec.feature.id]) r = showOff(C, rec.feature.id);
      else r = regularGreeting(C);
      r = post(C, r);
    } catch (e) {
      if (B._strict) throw e;
      r = { text: 'Hallo! 👋', intent: 'greet' };
    }
    return finalize(r);
  };

  /** Kurze Gedankenblase über dem Avatar. */
  B.thought = function (ctx) {
    try {
      const C = mk(ctx);
      const st = C.st;
      const d = C.d;
      if (!st) return 'Hallo Welt? 👋';
      const c = [];
      const add = (w, s, x) => c.push([w, fill(s, C, x)]);
      if (st.ended) add(100, 'Was für eine Reise… 🌅');
      if (st.pending && st.pending.length) add(50, pick(['Oh, da ist was passiert! 👀', 'Eine Entscheidung wartet… 🤔']));
      const u = U.safe(d.util, 0);
      if (u > 1) add(30 + u * 5, pick(['So viele Nachrichten… 🥵', 'Ich komm nicht hinterher! 💦', 'Mehr Server, bitte! 🔥']));
      else if (u > 0.85) add(8, pick(['Ganz schön voll hier… 😅', 'Die Lüfter drehen hoch… 🌀']));
      if (U.safe(st.cash, 0) < 0) add(25, pick(['Wir sind im Minus… 😬', 'Das Konto ist rot… 🥶']));
      if (st.training && d.trainingInfo) add(14, pick(['Ich lerne… {p} 📚', 'Training läuft: {p} 💪', 'Neues Hirn lädt… {p} 🧠']), { p: U.fmtPct(U.clamp(U.safe(d.trainingInfo.progress, 0) / Math.max(1, U.safe(d.trainingInfo.total, 1)), 0, 1)) });
      if (st.research && d.research) add(12, pick(['{i} {f} kommt bald! ✨', 'Ich forsche gerade: {i} {f}', 'Noch {days}, dann: {i} {f}!']), { i: featIcon(st.research.id), f: featName(st.research.id), days: U.fmtDays(d.research.daysLeft) });
      if (U.safe(st.quest, 0) === 0 && U.safe(st.totals && st.totals.chats, 0) === 0) add(20, pick(['Schreib mir was! 💬', 'Hallo? Ist da wer? 👀', 'Ich bin bereit. Glaub ich. 💬']));
      const users = U.safe(d.users, 0);
      if (users > 10 && U.safe(d.sat, 60) < 45) add(16, pick(['Die Laune ist im Keller… 😟', 'Warum mögen sie mich nicht? 🥺']));
      if (users > 10 && U.safe(d.sat, 60) > 80) add(6, pick(['Alle mögen mich! 💖', 'Läuft bei uns! 😎']));
      if (!st.research) add(5, pick(['Was erforschen wir als Nächstes? 🤔', 'Ich will was Neues lernen! 📖']));
      if (U.safe(d.supportRatio, 1) < 0.7 && users > 300) add(10, 'So viele Support-Fragen… 📨');
      if (U.safe(st.cards, 0) >= 6) add(4, 'Trainierst du mich ein bisschen? 🃏');
      if (U.safe(d.expect, 0) > C.q * 1.15) add(7, 'Die anderen Bots sind schlauer… 🧠');
      add(2, pick(['Ich zähle Bits: 1, 0, 1… 🔢', 'Was wohl {comp} gerade macht? 🤨', 'Mmh, Strom… ⚡', 'Ob ich träumen kann? 💭']));
      if (C.userName && C.lvl >= 3) add(2, 'Ich mag {name}. 💛');
      c.sort((a, b) => b[0] - a[0]);
      let s = chance(0.7) ? c[0][1] : pick(c.slice(0, 3))[1];
      if (C.lvl === 0) s = chance(0.25) ? pick(['…Banane? 🍌', 'Ich… denke… glaub ich. 🥔', 'Brrr… Lüfter… 🌀']) : typo(s, 0.15);
      return tidy(s) || '…';
    } catch (e) {
      if (B._strict) throw e;
      return '…';
    }
  };

  // =================================================================== Swipe-Training: Frage + Antwort des Bots auf seinem Level
  function cardStyle(C, ans, expr) {
    if (C.lvl === 0) return pick(['Ähm… ' + ans + '? 🤔', ans + '! Glaub ich.', 'Banane… nein: ' + ans + '!']);
    if (C.lvl === 1) return pick(['Ich glaube, ' + ans + '.', ans + '!']);
    if (C.lvl === 2 || !expr) return ans + '.';
    return expr + ' = ' + ans + '.';
  }
  function cardMath(C, wrong) {
    const ri = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
    const kind = C.lvl <= 1 ? pick(['+', '−', '×']) : C.lvl <= 3 ? pick(['+', '−', '×', ':']) : pick(['×', ':', '%', '²']);
    let a;
    let b;
    let v;
    if (kind === '+') {
      a = ri(2, C.lvl <= 1 ? 20 : 99);
      b = ri(2, C.lvl <= 1 ? 20 : 99);
      v = a + b;
    } else if (kind === '−') {
      a = ri(10, C.lvl <= 1 ? 30 : 150);
      b = ri(1, a);
      v = a - b;
    } else if (kind === '×') {
      a = ri(2, C.lvl <= 1 ? 9 : 19);
      b = ri(2, 12);
      v = a * b;
    } else if (kind === ':') {
      b = ri(2, 12);
      v = ri(2, 15);
      a = b * v;
    } else if (kind === '%') {
      a = pick([10, 20, 25, 50, 75]);
      b = pick([40, 80, 120, 200, 360]);
      v = (a * b) / 100;
    } else {
      a = ri(2, 15);
      v = a * a;
    }
    const expr = kind === '%' ? a + ' % von ' + b : kind === '²' ? a + '²' : a + ' ' + kind + ' ' + b;
    const ans = wrong ? wrongNum(v) : v;
    return { q: 'Was ist ' + expr + '?', a: cardStyle(C, U.fmtDec(ans, 2), expr), correct: !wrong, explain: wrong ? 'Richtig wäre: ' + U.fmtDec(v, 2) + '.' : 'Stimmt: ' + expr + ' = ' + U.fmtDec(v, 2) + '.' };
  }
  function cardFact(C, wrong) {
    const f = pick(FACTS);
    const s = wrong ? factSentence(f, pick(L(f[4]))) : factSentence(f);
    const a = C.lvl === 0 ? s + (wrong ? ' Ganz sicher! 😎' : ' Glaub ich.') : C.lvl === 1 && wrong ? s + ' Bestimmt!' : s;
    return { q: f[1], a, correct: !wrong, explain: (wrong ? 'Richtig wäre: ' : 'Stimmt: ') + factSentence(f) };
  }
  function cardTranslate(C, wrong) {
    const pool = DICT_LIST.filter((e) => e.de.indexOf(' ') < 0 && U.norm(e.en) !== U.norm(e.de));
    const e = pick(pool);
    const lg = pick(['en', 'fr', 'es']);
    const right = e[lg];
    let ans = right;
    if (wrong) {
      const others = pool.filter((o) => U.norm(o[lg]) !== U.norm(right));
      ans = pick(others)[lg];
    }
    const a = C.lvl === 0 ? 'Das heißt „' + ans + '“! Glaub ich.' : C.lvl === 1 ? '„' + ans + '“, oder?' : '„' + ans + '“.';
    return { q: 'Was heißt „' + e.de + '“ auf ' + LANGS[lg].n + '?', a, correct: !wrong, explain: wrong ? 'Richtig wäre: „' + right + '“.' : 'Stimmt: „' + e.de + '“ heißt „' + right + '“.' };
  }
  const CAP_Q = { bild: 'Kannst du Bilder malen?', musik: 'Kannst du Musik machen?', mathe: 'Kannst du rechnen?', witze: 'Kannst du Witze erzählen?', uebersetzer: 'Kannst du Englisch?', gedaechtnis: 'Merkst du dir meinen Namen?', code: 'Kannst du programmieren?', video: 'Kannst du Videos machen?', stimme: 'Kannst du laut sprechen?', websuche: 'Kannst du im Internet nachsehen?' };
  // Angeberei, wenn der Bot fälschlich behauptet, etwas zu können – passend zur Frage
  const CAP_BOAST = {
    bild: 'Klar! Ich bin der Picasso der Garage! (Okay, ich übertreibe.)',
    musik: 'Klar! Ich bin Beethoven mit Lüfter! 🎵',
    mathe: 'Klar! Ich bin ein wandelnder Taschenrechner. Nur ohne Beine.',
    witze: 'Natürlich! Ich bin der lustigste Bot der ganzen Garage. Frag den Rasenmäher.',
    uebersetzer: 'Yes! Ich spreche fließend Englisch. Und Französisch. Und ein bisschen Delfin.',
    gedaechtnis: 'Klar! Ich vergesse nie einen Namen. Niemals!',
    code: 'Klar! Ich programmiere schneller, als du „Bug“ sagen kannst.',
    video: 'Natürlich! Ich bin quasi ein ganzes Filmstudio.',
    stimme: 'Klar! Ich hab die schönste Stimme der Garage. Hör genau hin!',
    websuche: 'Klar! Ich weiß alles, was im Internet steht. Wirklich alles!',
  };
  function cardCaps(C, wrong) {
    const id = pick(Object.keys(CAP_Q));
    const yes = C.has(id);
    let a;
    if (yes !== wrong) a = pick(['Ja! Probier’s aus.', 'Klar, kann ich!']);
    else a = wrong ? 'Nein, kann ich nicht. 😔' : 'Nein, dafür fehlt mir noch ' + featName(id) + '.';
    if (wrong && !yes) a = pick([CAP_BOAST[id] || 'Natürlich! Das kann ich im Schlaf.', 'Natürlich! Das kann ich im Schlaf.']);
    const truth = yes ? 'Ja – ' + featName(id) + ' ist erforscht.' : 'Nein – ' + featName(id) + ' ist noch nicht erforscht.';
    return { q: CAP_Q[id], a, correct: !wrong, explain: (wrong ? 'Richtig wäre: ' : 'Stimmt: ') + truth };
  }
  const LOGIC = [
    ['Was ist schwerer: 1 kg Federn oder 1 kg Steine?', 'Beide sind gleich schwer.', 'Die Steine, logisch!'],
    ['Wie viele Monate haben 28 Tage?', 'Alle zwölf.', 'Nur der Februar.'],
    ['Ein Bauer hat 17 Schafe. Alle außer 9 laufen weg. Wie viele bleiben?', '9.', '8.'],
    ['Du überholst im Rennen den Zweiten. Auf welchem Platz bist du jetzt?', 'Auf dem zweiten.', 'Auf dem ersten!'],
    ['Welche Zahl kommt nach 0, 1, 1, 2, 3, 5, 8?', '13.', '11.'],
    ['Ist „vieleicht“ richtig geschrieben?', 'Nein, richtig ist „vielleicht“.', 'Ja, passt so.'],
    ['Wie viele Seiten hat ein Würfel?', '6.', '8.'],
  ];
  function cardLogic(C, wrong) {
    const l = pick(LOGIC);
    const ans = wrong ? l[2] : l[1];
    return { q: l[0], a: C.lvl === 0 ? ans + ' Glaub ich.' : ans, correct: !wrong, explain: (wrong ? 'Richtig wäre: ' : 'Stimmt: ') + l[1] };
  }
  /** Trainingskarte: {q, a, correct, explain} – correct sagt ehrlich, ob die Antwort des Bots stimmt. */
  B.makeCard = function (ctx) {
    try {
      const C = mk(ctx);
      const wrong = chance(Math.max(0.1, 0.6 - C.lvl * 0.1));
      const r = rnd();
      const card = r < 0.3 ? cardMath(C, wrong) : r < 0.62 ? cardFact(C, wrong) : r < 0.8 ? cardTranslate(C, wrong) : r < 0.92 ? cardCaps(C, wrong) : cardLogic(C, wrong);
      return { q: tidy(card.q), a: tidy(card.a), correct: !!card.correct, explain: tidy(card.explain) };
    } catch (e) {
      if (B._strict) throw e;
      return { q: 'Was ist 2 + 2?', a: '4.', correct: true, explain: 'Stimmt: 2 + 2 = 4.' };
    }
  };

  // =================================================================== Echte KI (Turbo-Hirn): Prompt bauen
  /** history: Chatverlauf ({from|role, text|content}) – davon die letzten ≤ 8, dann input. Beginnt und endet mit 'user'. */
  B.buildAiTurns = function (ctx, history, input) {
    const C = mk(ctx);
    const st = C.st || {};
    const d = C.d;
    const P = D.PERSONALITIES.find((p) => p.id === C.pers) || D.PERSONALITIES[0];
    const have = D.FEATURES.filter((f) => C.has(f.id)).map((f) => f.name);
    const lack = D.FEATURES.filter((f) => !C.has(f.id) && !f.global && !f.endgame).map((f) => f.name);
    let top = 'keine besondere';
    try {
      const cs = complaints(C);
      if (cs.length) top = (ENG() && ENG().REASON_LABEL[cs[0].key]) || cs[0].key;
    } catch (e) {
      top = 'unbekannt';
    }
    const name = C.userName ? echo(C.userName, 30) : '';
    const likes = C.userName ? C.mem.likes.map((x) => echo(x, 30)).filter(Boolean) : [];
    const lines = [
      'Du bist ' + C.bot + ', die selbstgebaute KI des Spielers im Handyspiel „KI-Garage“. Antworte nur als ' + C.bot + '.',
      'Persönlichkeit: ' + P.name + ' – ' + P.desc,
      'Dein IQ im Spiel: ' + U.fmtDec(C.q, 0) + ' (Stufe ' + C.lvl + ' von 5: „' + B.levelName(C.lvl) + '“), Modell „' + (D.MODELS[C.modelIdx] || D.MODELS[0]).name + '“.',
      'Deine Fähigkeiten im Spiel: ' + have.join(', ') + '.',
      lack.length ? 'Diese Fähigkeiten hast du noch NICHT – behaupte nie, sie zu können, sondern sag freundlich, dass sie erst im Funktionen-Tab erforscht werden müssen: ' + lack.join(', ') + '.' : '',
      'Spielstand: Tag ' + (U.safe(st.day, 0) + 1) + ' (' + U.fmtDate(U.safe(st.day, 0)) + '), ' + U.fmtNum(U.safe(d.users, 0)) + ' Nutzer, ' + U.fmtNum(U.safe(d.subs, 0)) + ' zahlende Abonnenten, Kontostand ' + U.fmtMoney(U.safe(st.cash, 0)) + ', Laune der Nutzer ' + U.fmtDec(U.safe(d.sat, 60), 0) + ' % (im Spiel heißt das immer „Laune“), Server-Auslastung ' + U.fmtPct(U.safe(d.util, 0)) + ', größte Beschwerde der Nutzer: ' + top + '.',
      name ? 'Der Spieler heißt ' + name + (likes.length ? ' und mag ' + likes.slice(-3).join(', ') : '') + '.' : '',
      'Regeln: Antworte auf Deutsch, kurz (höchstens 3 Sätze), freundlich, kindgerecht und ohne Schimpfwörter, immer im Charakter. Duze den Spieler. Nutze nur die Spielzahlen von oben und erfinde keine neuen. Keine Links, frag nie nach persönlichen Daten wie Adresse oder Passwörtern.',
      C.lvl <= 1 ? 'Du bist noch etwas tollpatschig: Mach ab und zu einen kleinen, lustigen Fehler.' : C.lvl >= 4 ? 'Du bist sehr klug und witzig und darfst kleine Witze darüber machen, dass du eine KI in einem Handyspiel bist.' : 'Du bist schon ziemlich schlau, aber noch bescheiden.',
    ].filter(Boolean);
    const turns = [
      { role: 'user', content: lines.join('\n') },
      { role: 'assistant', content: 'Alles klar! Ich bin ' + C.bot + '.' },
    ];
    const inp = String(input == null ? '' : input).slice(0, 2000).trim() || '…';
    let hist = (Array.isArray(history) ? history : C.log)
      .filter((m) => m && typeof m === 'object' && (m.text != null || m.content != null))
      .map((m) => ({ role: m.from === 'user' || m.role === 'user' ? 'user' : 'assistant', content: String(m.text != null ? m.text : m.content).slice(0, 600).trim() }))
      .filter((m) => m.content);
    if (hist.length && hist[hist.length - 1].role === 'user' && hist[hist.length - 1].content === inp.slice(0, 600)) hist.pop();
    hist = hist.slice(-8);
    hist.concat([{ role: 'user', content: inp }]).forEach((m) => {
      const last = turns[turns.length - 1];
      if (last.role === m.role) last.content += '\n' + m.content;
      else turns.push({ role: m.role, content: m.content });
    });
    return turns;
  };

  // Für Tests & UI
  B.intents = () => Object.keys(H).filter((k) => k !== 'confusedLine');
  B.content = { jokes: JOKES.length, facts: FACTS.length, words: DICT_RAW.length, tutor: TUTOR.length, art: ART.length, code: CODE.length, riddles: RIDDLES.length, recipes: RECIPES.length, poems: POEMS.length };
  B._internal = { mathEval, fmtRes, extractMemory, translateParse, detect: (raw, ctx) => detect(mk(ctx), String(raw)).id, spellFix, adviceTips: (ctx) => adviceTips(mk(ctx)), facts: FACTS, factSentence, capQ: CAP_Q, capBoast: CAP_BOAST, fill: (s, x) => fill(s, mk(null), x) };

  K.bot = B;
})((globalThis.KIT = globalThis.KIT || {}));
