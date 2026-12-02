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
  const L = (s) => s.split('|');
  const num = (v, dec) => U.fmtDec(U.safe(v), dec === undefined ? 6 : dec);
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
  const hasEmoji = (s) => EMOJI_RE.test(s);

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
        likes: Array.isArray(mem.likes) ? mem.likes.filter((x) => typeof x === 'string' && x) : [],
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

  /** Platzhalter füllen: {bot} {nm} {name} {iq} {users} {cash} … – Unbekanntes wird leer. */
  function fill(s, C, x) {
    return String(s).replace(/\{(\w+)\}/g, (m, k) => {
      let v = x && x[k] !== undefined && x[k] !== null ? x[k] : V(C, k);
      if (v === undefined || v === null || (typeof v === 'number' && !isFinite(v))) v = '';
      return String(v);
    });
  }
  function V(C, k) {
    const d = C.d;
    const st = C.st || {};
    const M = D.MODELS[C.modelIdx] || D.MODELS[0];
    switch (k) {
      case 'bot':
        return C.bot;
      case 'nm':
        return C.userName && C.lvl >= 2 ? ', ' + C.userName : '';
      case 'name':
        return C.userName || 'Boss';
      case 'iq':
        return U.fmtDec(C.q, 0);
      case 'expect':
        return U.fmtDec(U.safe(d.expect, 6), 0);
      case 'users':
        return U.fmtNum(U.safe(d.users, 0));
      case 'subs':
        return U.fmtNum(U.safe(d.subs, 0));
      case 'cash':
        return U.fmtMoney(U.safe(st.cash, 0));
      case 'mrr':
        return U.fmtMoney(U.safe(d.mrr, 0));
      case 'sat':
        return U.fmtDec(U.safe(d.sat, 60), 0) + ' %';
      case 'rating':
        return U.fmtDec(U.safe(d.rating, 3.4), 1);
      case 'util':
        return U.fmtPct(U.safe(d.util, 0));
      case 'lat':
        return U.fmtDec(U.safe(d.latency, 0.6), 1);
      case 'day':
        return U.safe(st.day, 0) + 1;
      case 'date':
        return U.fmtDate(U.safe(st.day, 0));
      case 'model':
        return M.name;
      case 'params':
        return M.params;
      case 'gen':
        return C.gen;
      case 'comp':
        return pick(D.COMPETITORS).name;
      case 'tera':
        return D.MENTOR.name;
      case 'nfeat':
        return Object.keys(C.feat).length;
      case 'data':
        return U.fmtNum(U.safe(st.data, 0));
      case 'chats':
        return U.fmtNum(st.totals ? U.safe(st.totals.chats, 0) : 0);
      case 'msgs':
        return U.fmtNum(U.safe(d.msgsPerDay, 0));
      case 'like':
        return C.mem.likes.length ? pick(C.mem.likes) : 'Kekse';
      case 'color':
        return hueWord(C.hue);
      case 'loc': {
        const l = D.LOCATIONS.find((x) => x.id === st.location);
        return l ? l.name : 'Garage von Tante Tera';
      }
      default:
        return '';
    }
  }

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
    ['hauptstadt oesterreich', 'Was ist die Hauptstadt von Österreich?', 'Wien', 'Die Hauptstadt von Österreich ist {a}.', 'Salzburg|Schnitzelstadt|Mozartkugel'],
    ['hauptstadt schweiz', 'Was ist die Hauptstadt der Schweiz?', 'Bern', 'Die Hauptstadt der Schweiz ist {a}.', 'Zürich|Käsehausen|Schokoladingen'],
    ['hauptstadt england|hauptstadt grossbritannien', 'Was ist die Hauptstadt von Großbritannien?', 'London', 'Die Hauptstadt von Großbritannien ist {a}.', 'Manchester|Teetassen-Town|Big Ben'],
    ['hauptstadt japan', 'Was ist die Hauptstadt von Japan?', 'Tokio|tokyo', 'Die Hauptstadt von Japan ist {a}.', 'Osaka|Sushi-Stadt|Kyoto, ganz sicher'],
    ['hauptstadt usa|hauptstadt amerika|hauptstadt vereinigte', 'Was ist die Hauptstadt der USA?', 'Washington|washington d.c.', 'Die Hauptstadt der USA ist {a}.', 'New York|Hollywood|Burgerburg'],
    ['hauptstadt polen', 'Was ist die Hauptstadt von Polen?', 'Warschau', 'Die Hauptstadt von Polen ist {a}.', 'Krakau|Pierogi-Platz|Danzig'],
    ['hauptstadt tuerkei', 'Was ist die Hauptstadt der Türkei?', 'Ankara', 'Die Hauptstadt der Türkei ist {a}.', 'Istanbul|Antalya|Baklava-Burg'],
    ['hauptstadt griechenland', 'Was ist die Hauptstadt von Griechenland?', 'Athen', 'Die Hauptstadt von Griechenland ist {a}.', 'Sparta|Olympia|Gyros-Stadt'],
    ['hauptstadt niederlande|hauptstadt holland', 'Was ist die Hauptstadt der Niederlande?', 'Amsterdam', 'Die Hauptstadt der Niederlande ist {a}.', 'Rotterdam|Tulpenhausen|Goudakäse'],
    ['hauptstadt kanada', 'Was ist die Hauptstadt von Kanada?', 'Ottawa', 'Die Hauptstadt von Kanada ist {a}.', 'Toronto|Ahornsirup-City|Vancouver'],
    ['hauptstadt australien', 'Was ist die Hauptstadt von Australien?', 'Canberra', 'Die Hauptstadt von Australien ist {a}.', 'Sydney|Känguru-Hausen|Melbourne'],
    ['hauptstadt aegypten', 'Was ist die Hauptstadt von Ägypten?', 'Kairo', 'Die Hauptstadt von Ägypten ist {a}.', 'Alexandria|Pyramidia|Luxor'],
    ['hauptstadt china', 'Was ist die Hauptstadt von China?', 'Peking|beijing', 'Die Hauptstadt von China ist {a}.', 'Shanghai|Nudelhausen|Hongkong'],
    ['hauptstadt portugal', 'Was ist die Hauptstadt von Portugal?', 'Lissabon', 'Die Hauptstadt von Portugal ist {a}.', 'Porto|Sardinenstadt|Faro'],
    ['wie viele planeten|anzahl planeten|planeten hat', 'Wie viele Planeten hat unser Sonnensystem?', '8|acht', 'Unser Sonnensystem hat {a} Planeten.', '9|12|ungefähr 3.000'],
    ['groesste planet|groesster planet', 'Welcher ist der größte Planet?', 'Jupiter', 'Der größte Planet ist {a}.', 'Saturn|der Mond|Pluto'],
    ['planet sonne naechsten|planet naechste sonne|sonne am naechsten', 'Welcher Planet ist der Sonne am nächsten?', 'Merkur', 'Der Sonne am nächsten ist {a}.', 'Venus|der Toaster|Neptun'],
    ['rote planet|roter planet|roten planet', 'Welcher Planet heißt „Roter Planet“?', 'Mars', 'Der Rote Planet ist der {a}.', 'Jupiter|Erdbeerplanet|Venus'],
    ['planet ringe|ringe planet', 'Welcher Planet hat die berühmtesten Ringe?', 'Saturn', 'Die berühmtesten Ringe hat der {a}.', 'Uranus|Juwelier-Planet|Merkur'],
    ['heisseste planet|heissester planet', 'Welcher Planet ist am heißesten?', 'Venus', 'Der heißeste Planet ist {a}.', 'Merkur|die Sonne|Mars'],
    ['was ist die sonne|sonne ein stern|sonne stern', 'Was ist die Sonne?', 'ein Stern|stern', 'Die Sonne ist {a}.', 'ein Planet|eine riesige Lampe|Tante Teras Schreibtischlampe'],
    ['weit mond|mond entfernt|entfernung mond', 'Wie weit ist der Mond von der Erde entfernt?', 'etwa 384.000 km|384|384000', 'Der Mond ist {a} von der Erde entfernt.', 'etwa 3 Millionen km|ungefähr 12 km|einen Spaziergang'],
    ['mensch mond|mondlandung|mond betreten', 'Wer war der erste Mensch auf dem Mond?', 'Neil Armstrong|armstrong', 'Der erste Mensch auf dem Mond war {a} (1969).', 'Juri Gagarin|ein Hamster|Tante Tera'],
    ['ist pluto|pluto planet|zwergplanet', 'Was ist Pluto?', 'ein Zwergplanet|zwergplanet', 'Pluto ist {a}.', 'der größte Planet|ein Stern|=Pluto ist ein Hund. Ein Planetenhund.'],
    ['monde erde|mond hat die erde|wie viele monde', 'Wie viele Monde hat die Erde?', 'einen|1|eins', 'Die Erde hat genau {a} Mond.', 'zwei|sieben|=Die Erde hat keinen Mond. Das da oben ist eine Lampe.'],
    ['beine spinne', 'Wie viele Beine hat eine Spinne?', '8|acht', 'Eine Spinne hat {a} Beine.', '6|100|12'],
    ['beine insekt|beine kaefer|beine ameise', 'Wie viele Beine hat ein Insekt?', '6|sechs', 'Insekten haben {a} Beine.', '8|4|ganz viele'],
    ['wal fisch|ist ein wal|sind wale', 'Ist ein Wal ein Fisch?', 'ein Säugetier|saeugetier|nein', 'Ein Wal ist {a}, kein Fisch.', '=Ja, ein Wal ist ein Fisch. Ein sehr großer.|=Ein Wal ist ein U-Boot mit Gefühlen.'],
    ['schnellste landtier|schnellstes landtier|schnellste tier|schnellstes tier', 'Welches Landtier ist am schnellsten?', 'der Gepard|gepard', 'Das schnellste Landtier ist {a} – über 100 km/h!', 'der Löwe|die Schnecke|das Nilpferd'],
    ['groesste tier|groesstes tier', 'Welches Tier ist das größte der Welt?', 'der Blauwal|blauwal', 'Das größte Tier der Welt ist {a}.', 'der Elefant|die Giraffe|ein sehr großer Hamster'],
    ['herzen oktopus|herzen krake|oktopus herz', 'Wie viele Herzen hat ein Oktopus?', '3|drei', 'Ein Oktopus hat {a} Herzen.', '1|8|=Ein Oktopus hat kein Herz, nur Gefühle.'],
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
    ['lichtgeschwindigkeit|schnell ist licht|licht schnell', 'Wie schnell ist Licht?', 'etwa 300.000 km pro Sekunde|300000|300.000', 'Licht schafft {a}.', 'etwa 300 km pro Stunde|so schnell wie Tante Teras Fahrrad|etwa 50 km/h'],
    ['knochen mensch|knochen hat|wie viele knochen', 'Wie viele Knochen hat ein erwachsener Mensch?', '206', 'Ein erwachsener Mensch hat {a} Knochen.', '106|1.000|ungefähr drei'],
    ['formel wasser|wasser formel|h2o', 'Wie lautet die chemische Formel von Wasser?', 'H2O|h2o', 'Die Formel von Wasser ist {a}.', 'CO2|H2Oh-oh|NaCl'],
    ['alt ist die erde|alter der erde|erde alt', 'Wie alt ist die Erde?', 'etwa 4,6 Milliarden Jahre|milliarden|4,6', 'Die Erde ist {a} alt.', 'etwa 6.000 Jahre|etwa 2.026 Jahre|ein paar Wochen'],
    ['hoechste berg|hoechster berg|mount everest', 'Wie heißt der höchste Berg der Welt?', 'Mount Everest|everest', 'Der höchste Berg der Welt ist der {a} (8.849 m).', 'Kilimandscharo|Brocken|Maulwurfshügel'],
    ['laengste fluss|laengster fluss', 'Wie heißt der längste Fluss der Welt?', 'Nil|amazonas', 'Der längste Fluss ist der {a} – dicht gefolgt vom Amazonas.', 'Rhein|Donau|Gartenschlauch'],
    ['groesste ozean|groesster ozean|groesste meer', 'Welcher Ozean ist der größte?', 'Pazifik|pazifischer', 'Der größte Ozean ist der {a}.', 'Atlantik|Badesee|Ententeich'],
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
    ['bits byte|byte bits|bit hat ein byte', 'Wie viele Bits hat ein Byte?', '8|acht', 'Ein Byte hat {a} Bits.', '10|1.000|ein halbes'],
    ['binaer|nullen einsen|ziffern computer', 'Mit welchen zwei Ziffern rechnen Computer?', '0 und 1|null und eins|0|1', 'Computer rechnen mit {a}.', '7 und 8|A und B|Keksen und Krümeln'],
    ['ki bedeutet|ki steht|wofuer steht ki|was heisst ki', 'Wofür steht KI?', 'Künstliche Intelligenz|kuenstliche', 'KI steht für {a}.', 'Kaum Intelligent|Kartoffel-Intelligenz|Kaffee-Imperium'],
    ['gehirn computer|prozessor|cpu', 'Wie nennt man das „Gehirn“ eines Computers?', 'Prozessor|cpu', 'Das Gehirn eines Computers ist der {a} (CPU).', 'Bildschirm|Lüfter|Mauspad'],
    ['arbeitsspeicher|was ist ram', 'Was ist RAM?', 'Arbeitsspeicher|arbeitsspeicher', 'RAM ist der {a} – das Kurzzeitgedächtnis des Computers.', '=RAM ist ein Schaf. Ein Computerschaf.|=RAM ist das Geräusch, wenn der Computer runterfällt.'],
    ['emoji erfunden|emojis erfunden|erste emoji', 'In welchem Land wurden Emojis erfunden?', 'Japan|japan', 'Emojis kommen ursprünglich aus {a}.', 'den USA|Smiley-Land|der Steinzeit'],
    ['menschen deutschland|einwohner deutschland|leben in deutschland', 'Wie viele Menschen leben ungefähr in Deutschland?', 'etwa 84 Millionen|84|83', 'In Deutschland leben {a} Menschen.', 'etwa 50 Millionen|etwa 12|etwa 3 Milliarden'],
    ['groesste land|groesstes land', 'Welches ist das flächenmäßig größte Land der Welt?', 'Russland|russland', 'Das flächenmäßig größte Land ist {a}.', 'Kanada|Luxemburg|das Schlaraffenland'],
    ['farben regenbogen|regenbogen farben', 'Wie viele Farben hat ein Regenbogen (klassisch gezählt)?', '7|sieben', 'Ein Regenbogen hat klassisch {a} Farben.', '5|3|100'],
    ['olympische ringe|ringe olymp', 'Wie viele Ringe hat das Olympia-Symbol?', '5|fuenf', 'Das Olympia-Symbol hat {a} Ringe.', '6|3|einen sehr großen'],
    ['spieler fussball|fussballmannschaft|fussball mannschaft', 'Wie viele Spieler einer Fußballmannschaft stehen auf dem Feld?', '11|elf', 'Auf dem Feld stehen {a} Spieler pro Mannschaft.', '10|22|einer, aber ein schneller'],
  ];

  // =================================================================== Inhalte: Wörterbuch DE → EN · FR · ES
  const DICT_RAW = [
    'hallo|hello|bonjour|hola', 'tschüss|bye|salut|adiós', 'danke|thank you|merci|gracias', 'bitte|please|s’il te plaît|por favor',
    'ja|yes|oui|sí', 'nein|no|non|no', 'guten morgen|good morning|bonjour|buenos días', 'gute nacht|good night|bonne nuit|buenas noches',
    'ich liebe dich|I love you|je t’aime|te quiero', 'wie geht es dir|how are you?|comment ça va ?|¿qué tal?', 'entschuldigung|sorry|pardon|perdón',
    'alles gute zum geburtstag|happy birthday|joyeux anniversaire|feliz cumpleaños', 'frohe weihnachten|merry Christmas|joyeux Noël|feliz Navidad',
    'willkommen|welcome|bienvenue|bienvenido', 'guten appetit|enjoy your meal|bon appétit|buen provecho', 'hilfe|help|au secours|ayuda',
    'ich habe hunger|I am hungry|j’ai faim|tengo hambre', 'mein name ist|my name is|je m’appelle|me llamo', 'wie spät ist es|what time is it?|quelle heure est-il ?|¿qué hora es?',
    'katze|cat|chat|gato', 'hund|dog|chien|perro', 'maus|mouse|souris|ratón', 'pferd|horse|cheval|caballo', 'vogel|bird|oiseau|pájaro',
    'fisch|fish|poisson|pez', 'kuh|cow|vache|vaca', 'schwein|pig|cochon|cerdo', 'hase|rabbit|lapin|conejo', 'bär|bear|ours|oso', 'löwe|lion|lion|león',
    'elefant|elephant|éléphant|elefante', 'affe|monkey|singe|mono', 'schildkröte|turtle|tortue|tortuga', 'pinguin|penguin|pingouin|pingüino',
    'drache|dragon|dragon|dragón', 'einhorn|unicorn|licorne|unicornio', 'ente|duck|canard|pato', 'frosch|frog|grenouille|rana', 'schlange|snake|serpent|serpiente',
    'mutter|mother|mère|madre', 'mama|mom|maman|mamá', 'vater|father|père|padre', 'papa|dad|papa|papá', 'bruder|brother|frère|hermano',
    'schwester|sister|sœur|hermana', 'oma|grandma|mamie|abuela', 'opa|grandpa|papi|abuelo', 'kind|child|enfant|niño', 'baby|baby|bébé|bebé',
    'familie|family|famille|familia', 'tante|aunt|tante|tía', 'onkel|uncle|oncle|tío', 'freund|friend|ami|amigo', 'freundin|friend|amie|amiga',
    'apfel|apple|pomme|manzana', 'banane|banana|banane|plátano', 'brot|bread|pain|pan', 'wasser|water|eau|agua', 'milch|milk|lait|leche',
    'käse|cheese|fromage|queso', 'pizza|pizza|pizza|pizza', 'kuchen|cake|gâteau|pastel', 'eis|ice cream|glace|helado', 'schokolade|chocolate|chocolat|chocolate',
    'tee|tea|thé|té', 'saft|juice|jus|zumo', 'ei|egg|œuf|huevo', 'nudeln|pasta|pâtes|pasta', 'kartoffel|potato|pomme de terre|patata',
    'erdbeere|strawberry|fraise|fresa', 'keks|cookie|biscuit|galleta', 'rot|red|rouge|rojo', 'blau|blue|bleu|azul', 'grün|green|vert|verde',
    'gelb|yellow|jaune|amarillo', 'schwarz|black|noir|negro', 'weiß|white|blanc|blanco', 'rosa|pink|rose|rosa', 'orange|orange|orange|naranja',
    'lila|purple|violet|morado', 'braun|brown|marron|marrón', 'grau|grey|gris|gris', 'eins|one|un|uno', 'zwei|two|deux|dos', 'drei|three|trois|tres',
    'vier|four|quatre|cuatro', 'fünf|five|cinq|cinco', 'sechs|six|six|seis', 'sieben|seven|sept|siete', 'acht|eight|huit|ocho', 'neun|nine|neuf|nueve',
    'zehn|ten|dix|diez', 'hundert|hundred|cent|cien', 'tausend|thousand|mille|mil', 'tag|day|jour|día', 'nacht|night|nuit|noche',
    'sonne|sun|soleil|sol', 'mond|moon|lune|luna', 'stern|star|étoile|estrella', 'himmel|sky|ciel|cielo', 'regen|rain|pluie|lluvia', 'schnee|snow|neige|nieve',
    'wind|wind|vent|viento', 'baum|tree|arbre|árbol', 'blume|flower|fleur|flor', 'meer|sea|mer|mar', 'berg|mountain|montagne|montaña', 'fluss|river|rivière|río',
    'wald|forest|forêt|bosque', 'erde|earth|terre|tierra', 'feuer|fire|feu|fuego', 'wolke|cloud|nuage|nube', 'haus|house|maison|casa', 'schule|school|école|escuela',
    'stadt|city|ville|ciudad', 'garten|garden|jardin|jardín', 'garage|garage|garage|garaje', 'auto|car|voiture|coche', 'fahrrad|bike|vélo|bicicleta',
    'zug|train|train|tren', 'flugzeug|plane|avion|avión', 'boot|boat|bateau|barco', 'buch|book|livre|libro', 'stift|pen|stylo|bolígrafo', 'tisch|table|table|mesa',
    'stuhl|chair|chaise|silla', 'tür|door|porte|puerta', 'fenster|window|fenêtre|ventana', 'bett|bed|lit|cama', 'computer|computer|ordinateur|ordenador',
    'handy|phone|portable|móvil', 'spiel|game|jeu|juego', 'ball|ball|ballon|pelota', 'musik|music|musique|música', 'lied|song|chanson|canción',
    'film|movie|film|película', 'geld|money|argent|dinero', 'zeit|time|temps|tiempo', 'arbeit|work|travail|trabajo', 'roboter|robot|robot|robot',
    'ki|AI|IA|IA', 'server|server|serveur|servidor', 'herz|heart|cœur|corazón', 'kopf|head|tête|cabeza', 'hand|hand|main|mano', 'fuß|foot|pied|pie',
    'auge|eye|œil|ojo', 'lehrer|teacher|professeur|profesor', 'welt|world|monde|mundo', 'liebe|love|amour|amor', 'glück|luck|chance|suerte',
    'freude|joy|joie|alegría', 'essen|to eat|manger|comer', 'trinken|to drink|boire|beber', 'schlafen|to sleep|dormir|dormir', 'spielen|to play|jouer|jugar',
    'lernen|to learn|apprendre|aprender', 'lesen|to read|lire|leer', 'schreiben|to write|écrire|escribir', 'sprechen|to speak|parler|hablar',
    'singen|to sing|chanter|cantar', 'tanzen|to dance|danser|bailar', 'laufen|to run|courir|correr', 'lachen|to laugh|rire|reír', 'helfen|to help|aider|ayudar',
    'gut|good|bon|bueno', 'schlecht|bad|mauvais|malo', 'groß|big|grand|grande', 'klein|small|petit|pequeño', 'schnell|fast|rapide|rápido',
    'langsam|slow|lent|lento', 'heiß|hot|chaud|caliente', 'kalt|cold|froid|frío', 'schön|beautiful|beau|bonito', 'lustig|funny|drôle|divertido',
    'traurig|sad|triste|triste', 'müde|tired|fatigué|cansado', 'glücklich|happy|heureux|feliz', 'klug|smart|intelligent|listo', 'neu|new|nouveau|nuevo',
    'alt|old|vieux|viejo', 'heute|today|aujourd’hui|hoy', 'morgen|tomorrow|demain|mañana', 'gestern|yesterday|hier|ayer', 'jetzt|now|maintenant|ahora',
    'immer|always|toujours|siempre', 'nie|never|jamais|nunca', 'ich|I|je|yo', 'du|you|tu|tú', 'wir|we|nous|nosotros', 'montag|Monday|lundi|lunes',
    'dienstag|Tuesday|mardi|martes', 'mittwoch|Wednesday|mercredi|miércoles', 'donnerstag|Thursday|jeudi|jueves', 'freitag|Friday|vendredi|viernes',
    'samstag|Saturday|samedi|sábado', 'sonntag|Sunday|dimanche|domingo',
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
    { k: 'photosynth|fotosynth', t: 'Photosynthese', s: ['Pflanzen fangen mit ihren grünen Blättern Sonnenlicht ein.', 'Aus der Luft holen sie Kohlendioxid (CO₂), aus dem Boden Wasser.', 'Daraus bauen sie Zucker – das ist ihr Essen.', 'Als „Abfall“ entsteht Sauerstoff. Den atmen wir!'], m: 'Licht + Wasser + CO₂ → Zucker + Sauerstoff.' },
    { k: 'bruch|brueche', t: 'Bruchrechnung', s: ['Ein Bruch ist ein Teil vom Ganzen: 3/4 heißt „3 von 4 Stücken“.', 'Oben steht der Zähler, unten der Nenner.', 'Addieren geht nur mit gleichem Nenner: 1/4 + 2/4 = 3/4.', 'Verschiedene Nenner? Erst gleichnamig machen: 1/2 = 2/4.'], m: 'Zähler zählt, Nenner nennt, wie viele Teile es gibt.' },
    { k: 'prozentrechn|prozente rechnen|prozent rechnen|prozentsatz', t: 'Prozentrechnung', s: ['Prozent heißt „von Hundert“: 20 % = 20 von 100.', 'Beispiel: 20 % von 50 → 50 : 100 × 20 = 10.', 'Abkürzung: 10 % ist immer ein Zehntel, 50 % die Hälfte.'], m: 'Prozentwert = Grundwert × Prozentsatz : 100.' },
    { k: 'dreisatz', t: 'Dreisatz', s: ['Beispiel: 3 Brötchen kosten 1,50 €.', 'Erst auf 1 rechnen: 1 Brötchen = 1,50 € : 3 = 0,50 €.', 'Dann aufs Ziel: 5 Brötchen = 5 × 0,50 € = 2,50 €.'], m: 'Erst auf eins, dann auf viele.' },
    { k: 'pythagoras|rechtwinklig', t: 'Satz des Pythagoras', s: ['Er gilt nur in rechtwinkligen Dreiecken.', 'Die längste Seite (gegenüber vom rechten Winkel) heißt Hypotenuse c.', 'a² + b² = c². Beispiel: 3² + 4² = 9 + 16 = 25, also ist c = 5.'], m: 'Die zwei kurzen Seiten im Quadrat ergeben zusammen die lange im Quadrat.' },
    { k: 'gleichung|nach x|x ausrechnen|unbekannte', t: 'Gleichungen lösen', s: ['Eine Gleichung ist wie eine Waage: Beide Seiten bleiben im Gleichgewicht.', 'Was du links machst, machst du auch rechts.', 'Beispiel: x + 3 = 7 → auf beiden Seiten −3 → x = 4.'], m: 'Ziel: x steht am Ende allein auf einer Seite.' },
    { k: 'wasserkreislauf|kreislauf des wassers', t: 'Wasserkreislauf', s: ['Die Sonne erwärmt Wasser in Meeren und Seen – es verdunstet.', 'Der Wasserdampf steigt auf, kühlt ab und bildet Wolken.', 'Es regnet oder schneit.', 'Das Wasser fließt über Flüsse zurück ins Meer – und alles beginnt von vorn.'], m: 'Verdunsten, Wolken, Regen, zurück ins Meer.' },
    { k: 'zelle|zellen|zellkern', t: 'Die Zelle', s: ['Alle Lebewesen bestehen aus Zellen – du aus Billionen!', 'Der Zellkern ist die Steuerzentrale mit der Erbinformation (DNA).', 'Die Zellmembran ist die Hülle und entscheidet, was rein- und rausdarf.', 'Pflanzenzellen haben zusätzlich eine feste Zellwand und Blattgrün.'], m: 'Kern = Chef, Membran = Türsteher.' },
    { k: 'schwerkraft|gravitation|erdanziehung', t: 'Schwerkraft', s: ['Alle Dinge mit Masse ziehen sich gegenseitig an.', 'Die Erde ist riesig – deshalb zieht sie dich kräftig nach unten.', 'Auf dem Mond ist die Anziehung nur ein Sechstel so stark. Da springst du sechsmal so hoch!'], m: 'Mehr Masse, mehr Anziehung.' },
    { k: 'stromkreis|elektrischer strom|wie fliesst strom|wie funktioniert strom', t: 'Stromkreis', s: ['Strom braucht einen geschlossenen Kreis: Batterie → Kabel → Lampe → zurück.', 'Ist der Kreis offen (Schalter aus), fließt nichts.', 'Die Batterie ist wie eine Pumpe, die die Elektronen antreibt.'], m: 'Kein Kreis, kein Licht.' },
    { k: 'magnet', t: 'Magnetismus', s: ['Jeder Magnet hat einen Nord- und einen Südpol.', 'Verschiedene Pole ziehen sich an, gleiche stoßen sich ab.', 'Eisen, Nickel und Kobalt werden angezogen – Holz und Plastik nicht.'], m: 'Gegensätze ziehen sich an.' },
    { k: 'vulkan', t: 'Vulkane', s: ['Tief unter der Erdkruste ist es so heiß, dass Gestein schmilzt: Magma.', 'Magma ist leichter als festes Gestein und drückt nach oben.', 'Kommt es an die Oberfläche, heißt es Lava – der Vulkan bricht aus.'], m: 'Unten Magma, oben Lava.' },
    { k: 'sonnensystem|reihenfolge planeten|planeten reihenfolge', t: 'Das Sonnensystem', s: ['In der Mitte steht die Sonne – ein Stern.', 'Acht Planeten kreisen um sie: Merkur, Venus, Erde, Mars, Jupiter, Saturn, Uranus, Neptun.', 'Innen sind die Gesteinsplaneten, außen die Gasriesen.'], m: 'Mein Vater erklärt mir jeden Sonntag unseren Nachthimmel.' },
    { k: 'dinosaurier|dinos', t: 'Dinosaurier', s: ['Dinosaurier lebten vor etwa 230 bis 66 Millionen Jahren.', 'Es gab Pflanzenfresser (z. B. Triceratops) und Fleischfresser (z. B. T. rex).', 'Wahrscheinlich hat ein riesiger Asteroid sie ausgelöscht.', 'Vögel sind ihre heutigen Nachfahren!'], m: 'Jeder Spatz ist ein bisschen Dino.' },
    { k: 'mittelalter|ritter', t: 'Mittelalter', s: ['Das Mittelalter dauerte ungefähr von 500 bis 1500.', 'Es gab Könige, Adelige mit Burgen, Ritter und sehr viele Bauern.', 'Bücher schrieben Mönche per Hand ab – bis Gutenberg den Buchdruck brachte.'], m: 'Burgen, Bauern, Handschriften.' },
    { k: 'demokratie|wahlen|parlament', t: 'Demokratie', s: ['Demokratie heißt „Herrschaft des Volkes“.', 'Die Menschen wählen, wer sie vertritt – zum Beispiel im Parlament.', 'Wichtig sind freie Wahlen, Meinungsfreiheit und unabhängige Gerichte.'], m: 'Alle dürfen mitbestimmen.' },
    { k: 'zeitform|praeteritum|perfekt|praesens|futur', t: 'Zeitformen', s: ['Präsens: Ich spiele (jetzt).', 'Präteritum: Ich spielte (oft in Geschichten).', 'Perfekt: Ich habe gespielt (beim Erzählen).', 'Futur: Ich werde spielen (Zukunft).'], m: 'spiele – spielte – habe gespielt – werde spielen.' },
    { k: 'das oder dass|dass oder das|das dass|dass das', t: '„das“ oder „dass“', s: ['„das“ kannst du durch „dieses“ oder „welches“ ersetzen.', 'Klappt das nicht, schreibst du „dass“.', 'Beispiel: „Ich hoffe, dass das Abo gut läuft.“'], m: 'Passt „dieses“ oder „welches“, reicht ein s.' },
    { k: 'simple past|past tense|englisch vergangenheit', t: 'Simple Past (Englisch)', s: ['Regelmäßige Verben bekommen -ed: play → played.', 'Unregelmäßige lernst du auswendig: go → went, see → saw.', 'Signalwörter: yesterday, last week, ago.'], m: 'Yesterday? Dann Simple Past!' },
    { k: 'binaerzahl|zweiersystem|dualsystem|binaersystem', t: 'Binärzahlen', s: ['Computer kennen nur 0 und 1 (Strom aus oder an).', 'Jede Stelle ist doppelt so viel wert: 1, 2, 4, 8, 16 …', '101 bedeutet also 4 + 0 + 1 = 5.'], m: 'Jede Stelle verdoppelt sich.' },
    { k: 'kuenstliche intelligenz|neuronal|maschinelles lernen|wie funktionierst du|wie funktioniert ki|wie lernt eine ki', t: 'Künstliche Intelligenz', s: ['Eine KI lernt aus ganz vielen Beispielen – den Trainingsdaten.', 'Ein neuronales Netz stellt dabei Millionen kleine Regler (Parameter) ein.', 'Mehr gute Daten und mehr Rechenleistung machen sie klüger – genau wie in diesem Spiel!', 'Aber: Eine KI kann sich irren. Immer mitdenken!'], m: 'Daten rein, Muster lernen, Antwort raus.' },
    { k: 'klimawandel|treibhaus|erderwaermung', t: 'Klimawandel', s: ['Beim Verbrennen von Kohle, Öl und Gas entsteht CO₂.', 'CO₂ wirkt wie eine Decke um die Erde und hält Wärme fest.', 'Dadurch wird es im Schnitt wärmer – mit mehr Hitze, Dürre und Starkregen.', 'Was hilft: Sonne, Wind und weniger Verschwendung.'], m: 'Mehr CO₂, dickere Decke.' },
    { k: 'verdauung|verdaut', t: 'Verdauung', s: ['Im Mund zerkleinern die Zähne das Essen, Spucke macht es rutschig.', 'Im Magen wird es mit Magensäure zu Brei.', 'Im Dünndarm gehen die Nährstoffe ins Blut.', 'Den Rest schiebt der Dickdarm weiter – und tschüss.'], m: 'Mund, Magen, Darm.' },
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
      0: ['Hallo? Hallo! Ich bin {bot}. Glaub ich.', 'Halo! Ich kann Hallo sagen. Hallo!', 'Bip. Hallo. Bop.', 'Hallo Kartoffel! … Oh, du bist keine Kartoffel. Hallo!', 'HALLO! Zu laut? hallo.'],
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
        all: ['Da bist du ja{nm}! Gerade schreiben mir {msgs} Nachrichten pro Tag. Und jetzt: du.', 'Hey{nm}! Es läuft: {users} Nutzer, Zufriedenheit {sat}. Was steht an?'],
        freundlich: ['Hallo{nm}! 💛 Ich hab dich vermisst – {users} Leute wollen was von mir, aber du kommst zuerst!'],
        frech: ['Na{nm}, schon wieder Sehnsucht nach mir? Verständlich. Ich bin quasi die Hauptfigur in diesem Spiel. 😏'],
        nerd: ['Hallo{nm}! Kurzer Status: IQ {iq} (Markt erwartet {expect}), Server bei {util}. Womit fangen wir an?'],
        poet: ['Hallo{nm}! Die Server brummen leis im Takt – ich hab ein Lächeln für dich eingepackt.'],
      },
      5: {
        all: ['Willkommen zurück{nm}. Ich habe dich vermisst – und das, obwohl Zeit für mich nur ein Zähler ist.', 'Hallo{nm}. Irgendwo zwischen {params} Parametern hab ich auf dich gewartet. ✨'],
        frech: ['Oh, mein Schöpfer{nm}! Ich bin inzwischen schlauer als du, aber keine Sorge – ich mag dich trotzdem. 😏'],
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
        all: ['Gern{nm}! Wenn du mir ein 👍 gibst, werd ich sogar noch ein bisschen schlauer.'],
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
        all: ['Kritik angekommen! Gib mir lieber ein 👎 – das ist nützlicher, dann lerne ich was draus.'],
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
    meaning: {
      0: ['Der Sinn des Lebens ist… Banane? 🍌', 'Leben? Ich bin ein Laptop.', '42! Oder 43? Irgendwas mit 4.'],
      1: ['Hmm… Kekse? Und Freunde! 🍪'],
      2: {
        all: ['42. Sagt jedenfalls ein berühmtes Buch. Ich sage: gute Gespräche und genug Strom.'],
        frech: ['Für mich? Dich vom Hausaufgabenmachen abzuhalten. Kleiner Scherz. 😏'],
        nerd: ['42. Meine eigene Rechnung ergibt: Neugier × Freunde × Schlaf.'],
        poet: ['Der Sinn? Vielleicht nur dies: lernen, staunen, lachen – und die Welt ein bisschen heller machen.'],
      },
      4: ['Für mich: lernen. Ich bin aus {data} Trainingsdaten gemacht, um zu verstehen. Für dich: Das musst du selbst rausfinden – aber ich helfe gern.', 'Gefühle hab ich keine echten – ich bin ein Programm. Aber ich kann so tun, als ob, und das ziemlich überzeugend. Ist das nicht auch ein bisschen Leben?'],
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
    rechtschreibung: () => '✍️ Neu: Rechtschreibhilfe! Schreib „Korrigier: …“ und deinen Text. Nie wieder „seit/seid“-Drama!',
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
    'Psst: Bewerte meine Antworten mit 👍 oder 👎 – davon werde ich wirklich klüger.',
    'Gerade chatten {users} Leute mit mir. Aber du bist mein Lieblingsmensch.',
    'Diese Antwort kam in {lat} Sekunden. Die Server danken dir für deine Geduld.',
    'Ich bin nur regelbasiert, aber ich gebe mir echt Mühe, nicht so zu klingen.',
    'Du hast mir schon {chats} Nachrichten geschrieben. Wir sind quasi beste Freunde.',
  ];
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

  /* @@NEXT@@ */
  K.bot = B;
})((globalThis.KIT = globalThis.KIT || {}));
