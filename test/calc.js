/* Calcolatore della pensione – capitolo 9 della guida Crew-Economy.
   Motore e interfaccia. Il motore funziona anche in Node (usato da build.py per la tabella del paragrafo 9.3).
   Tabelle retributive: Accordo integrativo ITA, settembre 2026 (Allegato A), medio raggio per i piloti. */
(function (root) {
  'use strict';

  // ---------- dati: tutti i valori vengono dall'archivio _sorgenti/dati.json (in pagina: dati.js) ----------
  var DATI = root.DATI || (typeof require !== 'undefined' ? require('./dati.js') : null);
  var T = {};
  Object.keys(DATI.contratto.tabelle).forEach(function (q) {
    var t = DATI.contratto.tabelle[q];
    T[q] = { base: t.stipendio_base, ivmg: t.ivmg, r: t.ivo_tariffa, r0: t.ivo_tariffa_31_32, pilota: !!t.ivo_tariffa_31_32 };
  });
  var MAXANZ = T.FO.base.length - 1;

  // carriere: qualifica in ciascun tratto, con il passaggio espresso come quota della carriera
  var CARRIERE = {
    'AV': { nome: 'AV', tratti: [['AV', 0]] },
    'AV-CC': { nome: 'AV → CC', tratti: [['AV', 0], ['CC', 0.25]] },
    'AV-CC-CCS': { nome: 'AV → CC → CCS', tratti: [['AV', 0], ['CC', 0.25], ['CCS', 0.50]] },
    'FO': { nome: 'FO', tratti: [['FO', 0]] },
    'FO-CPT': { nome: 'FO → CPT', tratti: [['FO', 0], ['CPT', 0.40]] }
  };
  var PER_RUOLO = { condotta: ['FO', 'FO-CPT'], cabina: ['AV', 'AV-CC', 'AV-CC-CCS'] };

  // parametri fissi
  function pc(x) { return x / 100; }
  function coef(o) { var r = {}; Object.keys(o).forEach(function (k) { if (k[0] !== '_') r[+k] = pc(o[k]); }); return r; }
  var I = DATI.inps, F_ = DATI.fondaereo, DI = DATI.diarie, PI = DATI.pensione_integrativa;
  var P = {
    inps: pc(I.trattenuta_lavoratore), computo: pc(I.aliquota_computo), massimale: I.massimale, rivalINPS: pc(I.rivalutazione_montante), addiz: pc(DATI.irpef.addizionali),
    diariaGiorno: DI.media_giornaliera, giorni: DI.giorni_al_mese, quotaDiarieImponibile: pc(DI.quota_imponibile), speseFuoriBase: DI.spese_fuori_base_mese,
    limiteDed: F_.limite_deduzione, respGiorno: DATI.contratto.indennita_responsabile_giorno, eta90: DATI.calcolatore.eta_fine_prelievo,
    impCedole: pc(PI.imposta_titoli_stato), impETF: pc(PI.imposta_etf),
    fLav: pc(F_.contributo_lavoratore), fAz: pc(F_.contributo_azienda), fAz50: pc(F_.contributo_azienda_dai_50), fAnzMin: F_.anzianita_minima_mesi_per_4 / 12,
    fImpMax: pc(F_.imposta_prestazione_massima), fImpMin: pc(F_.imposta_prestazione_minima), fRid: pc(F_.riduzione_per_anno_oltre_15),
    tfrDiv: DATI.tfr.divisore, tfrContr: pc(DATI.tfr.contributo_inps),
    coefINPS: coef(DATI.coefficienti_trasformazione), coefVit: coef(PI.coefficienti_vitalizio),
    bonusMax: DATI.fondo_volo.anticipo_massimo_anni, bonusOgni: DATI.fondo_volo.anni_di_volo_per_anno
  };
  var etaC = Object.keys(P.coefINPS).map(Number), etaMinC = Math.min.apply(null, etaC), etaMaxC = Math.max.apply(null, etaC);
  var etaV = Object.keys(P.coefVit).map(Number), etaMinV = Math.min.apply(null, etaV), etaMaxV = Math.max.apply(null, etaV);

  function irpef(x) {
    var o = 0, da = 0;
    DATI.irpef.scaglioni.forEach(function (a) { var fino = a[0] == null ? 1e18 : a[0]; o += Math.max(0, Math.min(x, fino) - da) * pc(a[1]); da = fino; });
    return o;
  }
  function detrLav(r) {
    var d = DATI.irpef.detrazioni_lavoro, b = 0, u = 0;
    if (r <= d.fino_a) b = d.piena; else if (r <= d.soglia_media) b = d.base + d.maggiorazione * (d.soglia_media - r) / (d.soglia_media - d.fino_a);
    else if (r <= d.azzeramento) b = d.base * (d.azzeramento - r) / (d.azzeramento - d.soglia_media);
    if (r > d.ulteriore_da && r <= d.ulteriore_piena_fino) u = d.ulteriore; else if (r > d.ulteriore_piena_fino && r < d.ulteriore_fino) u = d.ulteriore * (d.ulteriore_fino - r) / (d.ulteriore_fino - d.ulteriore_piena_fino);
    return b + u;
  }
  function detrPens(r) {
    var d = DATI.irpef.detrazioni_pensione;
    if (r <= d.fino_a) return d.piena; if (r <= d.soglia_media) return d.base + d.maggiorazione * (d.soglia_media - r) / (d.soglia_media - d.fino_a);
    if (r <= d.azzeramento) return d.base * (d.azzeramento - r) / (d.azzeramento - d.soglia_media); return 0;
  }
  function nettoPensione(lordo) { var i = Math.max(0, irpef(lordo) - detrPens(lordo)); return lordo - i - P.addiz * lordo; }

  /* Percorso dalla situazione di oggi: qs = qualifiche da oggi in poi, cambi = anni (da oggi) dei passaggi.
     L'anzianità è quella della busta paga e cresce di un anno ogni anno; alla nomina a comandante si applica il taglio. */
  function percorsoOggi(qs, anz, cambi, anni) {
    var out = [], taglio = 0, nomina = -1;
    for (var y = 0; y < anni; y++) {
      var j = 0; for (var i = 1; i < qs.length; i++) if (y >= cambi[i - 1]) j = i;
      var q = qs[j], base = anz + y, a = base;
      if (q === 'CPT' && qs[0] !== 'CPT') {
        if (nomina < 0) { nomina = y; taglio = Math.min(3, Math.round(0.25 * base)); }
        var t = y - nomina, rec = t < 5 ? 0 : Math.min(taglio, Math.round(taglio * (t - 4) / 3));
        a = base - taglio + rec;
      }
      out.push({ q: q, anz: Math.max(0, a) });
    }
    return out;
  }
  // Montante INPS già maturato, stimato dall'anzianità: carriera tipica (comandante dal 15° anno, capo cabina dal 9°, senior dal 18°)
  function montantePassato(q, anni, ore) {
    var tr = { FO: [['FO', 0]], CPT: [['FO', 0], ['CPT', 15]], AV: [['AV', 0]], CC: [['AV', 0], ['CC', 9]], CCS: [['AV', 0], ['CC', 9], ['CCS', 18]] }[q];
    tr = tr.map(function (x) { return [x[0], Math.min(x[1], Math.max(0, anni - 1))]; });
    var m = 0;
    if (anni < 1) return 0;
    percorso(null, anni, tr).forEach(function (x) { m = m * (1 + P.rivalINPS) + P.computo * anno(x.q, x.anz, ore, {}).prevCap; });
    return m;
  }
  function ivo(q, anz, ore) {
    var t = T[q], k = Math.min(anz, MAXANZ), h = Math.max(0, ore), o = 0, bande;
    if (t.pilota) bande = [[30, 32, t.r0[k]], [32, 50, t.r[k]], [50, 70, 1.5 * t.r[k]], [70, 1e9, 2 * t.r[k]]];
    else bande = [[30, 40, t.r[k]], [40, 60, 2 * t.r[k]], [60, 70, 3 * t.r[k]], [70, 80, 4 * t.r[k]], [80, 1e9, 8 * t.r[k]]];
    bande.forEach(function (b) { o += Math.max(0, Math.min(h, b[1]) - b[0]) * b[2]; });
    return o;
  }

  // anno per anno: qualifica e anzianità retributiva (nomina a CPT: anzianità al 75%, taglio max 3 anni, recuperato dal 6° all'8° anno)
  // tr: [[qualifica, quota di carriera]] oppure, con anniEspliciti, [[qualifica, anno di carriera]]
  function percorso(carriera, anni, tratti) {
    var tr = tratti || CARRIERE[carriera].tratti, out = [];
    var cambi = tr.map(function (x) { return tratti ? x[1] : Math.round(x[1] * anni); });
    var taglio = 0, nomina = -1;
    for (var y = 0; y < anni; y++) {
      var j = 0; for (var i = 0; i < tr.length; i++) if (y >= cambi[i]) j = i;
      var q = tr[j][0], anz = y;
      if (q === 'CPT') {
        if (nomina < 0) { nomina = y; taglio = Math.min(3, Math.round(0.25 * y)); }
        var t = y - nomina, rec = t < 5 ? 0 : Math.min(taglio, Math.round(taglio * (t - 4) / 3));
        anz = y - taglio + rec;
      }
      out.push({ q: q, anz: Math.max(0, anz) });
    }
    return out;
  }

  /* Stipendio effettivo in un anno della carriera: netto in busta meno 500 € di diarie spese per i pasti e meno l'accantonamento.
     Divide il netto dell'anno fra i 12 mesi normali e le due mensilità aggiuntive (13ª e 14ª: stipendio base e IVMG, senza IVO né diarie).
     Le mensilità aggiuntive pagano IRPEF all'aliquota marginale e niente addizionali, che si trattengono nei mesi normali. */
  function effettivo(q0, anz0, eta, p) {
    var x = { q: q0, anz: anz0 }, a = anno(x.q, x.anz, p.ore, { eta: eta, anzAzienda: x.anz, fondaereo: p.fondaereo });
    var t = T[x.q], k = Math.min(x.anz, MAXANZ), lordoX = t.base[k] + t.ivmg[k], prevX = t.base[k] + 0.5 * t.ivmg[k];
    var inpsX = a.inps * prevX / a.impPrev, lavX = a.lav / 14, impX = prevX - inpsX - lavX;
    var irpX = (irpef(a.impIrpef) - irpef(a.impIrpef - 2 * impX)) / 2, nettoX = lordoX - inpsX - lavX - irpX;
    var bustaMese = (a.netto + 12 * P.speseFuoriBase - 2 * nettoX) / 12, q = p.pctAccantona;
    return { q: x.q, anz: x.anz, bustaMese: bustaMese, nettoX: nettoX, pasti: P.speseFuoriBase, accMese: q * (bustaMese - P.speseFuoriBase), accX: q * nettoX,
      normale: (1 - q) * (bustaMese - P.speseFuoriBase), conAggiuntiva: (1 - q) * (bustaMese - P.speseFuoriBase + nettoX), media: (1 - q) * a.netto / 12 };
  }

  /* Un anno di retribuzione. o: { eta, anzAzienda (anni), fondaereo (bool) } */
  function anno(q, anz, ore, o) {
    o = o || {};
    var t = T[q], k = Math.min(anz, MAXANZ);
    var fisso = 14 * (t.base[k] + t.ivmg[k]), ivoA = 12 * ivo(q, anz, ore);
    var diarie = 12 * P.diariaGiorno * P.giorni, diarieImp = diarie * P.quotaDiarieImponibile;
    var resp = 12 * P.giorni * (P.respGiorno[q] || 0); // indennità giornaliera da responsabile di cabina, imponibile al 50%
    var lordo = fisso + ivoA + diarie + resp;
    var impPrev = 14 * t.base[k] + 0.5 * (14 * t.ivmg[k] + ivoA + resp) + diarieImp;
    var prevCap = Math.min(impPrev, P.massimale), inps = P.inps * prevCap;
    var lav = 0, az = 0;
    if (o.fondaereo) { lav = P.fLav * fisso; az = ((o.eta || 0) >= 50 && (o.anzAzienda == null ? anz : o.anzAzienda) >= P.fAnzMin ? P.fAz50 : P.fAz) * fisso; }
    var eccedenza = Math.max(0, lav + az - P.limiteDed);
    var impIrpef = impPrev - inps - lav + eccedenza;
    var irpefN = Math.max(0, irpef(impIrpef) - detrLav(impIrpef)), addiz = P.addiz * impIrpef;
    var netto = lordo - inps - lav - irpefN - addiz - 12 * P.speseFuoriBase;
    var tfr = fisso / P.tfrDiv - P.tfrContr * prevCap;
    return { q: q, anz: k, base: t.base[k], ivmgMese: t.ivmg[k], fisso: fisso, ivoA: ivoA, diarie: diarie, resp: resp, lordo: lordo, impPrev: impPrev, prevCap: prevCap,
      inps: inps, lav: lav, az: az, eccedenza: eccedenza, impIrpef: impIrpef, irpefN: irpefN, addiz: addiz, netto: netto, tfr: tfr };
  }
  // imposte (IRPEF + addizionali) risparmiate deducendo v euro da un anno già calcolato
  function risparmioDeduzione(a, v) { var i2 = a.impIrpef - v; return (a.irpefN + a.addiz) - (Math.max(0, irpef(i2) - detrLav(i2)) + P.addiz * i2); }

  /* p: { etaInizio, etaPensione, carriera, ore, pctAccantona (0..1), rendF (Fondaereo), rendA (investimenti alternativi), fondaereo (bool) } */
  function calcola(p) {
    var anni = Math.max(1, p.etaPensione - p.etaInizio), tratti = null;
    if (p.passaggi) { // età dei passaggi scelte dall'utente: { linea: 'condotta'|'cabina', eta: [..] }
      var qs = p.passaggi.linea === 'condotta' ? ['FO', 'CPT'] : ['AV', 'CC', 'CCS'];
      tratti = [[qs[0], 0]];
      p.passaggi.eta.forEach(function (e, i) { if (e < p.etaPensione) tratti.push([qs[i + 1], Math.max(0, e - p.etaInizio)]); });
    }
    var pc;
    if (p.oggi) { // dalla situazione di oggi: etaInizio è l'età attuale
      var O = p.oggi;
      pc = percorsoOggi(O.qs, O.anz, O.qs.slice(1).map(function (q, i) { return Math.max(0, O.eta[i] - p.etaInizio); }), anni);
    } else pc = percorso(p.carriera, anni, tratti);
    var PERC = pc;
    var montINPS = p.oggi ? p.oggi.montINPS : 0, F = p.oggi ? p.oggi.F : 0, A = p.oggi ? (p.oggi.A || 0) : 0, CF = 0, CA = 0, VOL = 0, RISP = 0, ultimo = null, rF = p.rendF, rA = p.rendA;
    pc.forEach(function (x, y) {
      var eta = p.etaInizio + y, a = anno(x.q, x.anz, p.ore, { eta: eta, anzAzienda: p.oggi ? 99 : y, fondaereo: p.fondaereo });
      var lordo = a.lordo, prevCap = a.prevCap, lav = a.lav, az = a.az, impIrpef = a.impIrpef, irpefN = a.irpefN, addiz = a.addiz, netto = a.netto;
      var acc = p.pctAccantona * netto, vol = 0, risp = 0;
      if (p.volFondo) {
        // l'accantonamento va prima in Fondaereo, fino al limite di deducibilità. Il versamento si deduce:
        // a parità di sacrificio (acc), si versa anche l'imposta risparmiata, quindi vol = quota netta + risparmio.
        var spazio = Math.max(0, P.limiteDed - lav - az);
        var sv = function (v) { var i2 = impIrpef - v; return (irpefN + addiz) - (Math.max(0, irpef(i2) - detrLav(i2)) + P.addiz * i2); };
        if (spazio > 0) {
          if (spazio - sv(spazio) <= acc) { vol = spazio; risp = sv(spazio); }
          else { vol = acc; for (var it = 0; it < 30; it++) vol = Math.min(spazio, acc + sv(vol)); risp = vol - acc; }
        }
      }
      montINPS = montINPS * (1 + P.rivalINPS) + P.computo * prevCap;
      var accF = vol - risp; // parte del sacrificio netto finita in Fondaereo
      var tfrF = p.oggi ? a.tfr : 0; // nel simulatore «dalla situazione di oggi» il TFR va in Fondaereo
      F = F * (1 + rF) + lav + az + vol + tfrF; CF += lav + az + vol + tfrF;
      A = A * (1 + rA) + acc - accF; CA += acc - accF;
      VOL += vol; RISP += risp;
      ultimo = { q: x.q, anz: x.anz, lordoMese: lordo / 12, nettoMese: (netto - acc) / 12, nettoPrimaMese: netto / 12, accMese: acc / 12 };
    });
    var bonus = p.oggi ? P.bonusMax : Math.min(P.bonusMax, Math.floor(anni / P.bonusOgni)), etaCoef = Math.max(etaMinC, Math.min(etaMaxC, p.etaPensione + bonus));
    var pensLorda = montINPS * P.coefINPS[etaCoef];
    var pensNetta = nettoPensione(pensLorda);
    var tFondo = p.oggi ? P.fImpMin : Math.max(P.fImpMin, P.fImpMax - P.fRid * Math.max(0, anni - 15));
    return {
      percorso: PERC,
      anni: anni, bonus: bonus, etaCoef: etaCoef, ultimo: ultimo,
      pensINPSLordaMese: pensLorda / 12, pensINPSMese: pensNetta / 12,
      F: F, A: A, CF: CF, CA: CA, M: F + A, tFondo: tFondo, rend: rA, etaPensione: p.etaPensione,
      accMedioMese: (CA + VOL - RISP) / (anni * 12), volMedioMese: VOL / (anni * 12), rispMedioMese: RISP / (anni * 12),
      tassoINPS: (pensNetta / 12) / ultimo.nettoMese
    };
  }

  /* uso del montante (paragrafo 9.5): quote di vitalizio, prelievo fino a 90 anni, cedole.
     La ripartizione è uguale sui due salvadanai (Fondaereo e accantonamento). rB: rendimento lordo delle obbligazioni. */
  function uso(res, q, rB, etaFine) {
    rB = rB == null ? pc(DATI.calcolatore.rendimento_obbligazioni) : rB; etaFine = etaFine || P.eta90;
    var eta = res.etaPensione, n = Math.max(1, etaFine - eta), cv = P.coefVit[Math.min(etaMaxV, Math.max(etaMinV, eta))];
    var tot = q.vit + q.pre + q.ced || 1, a = { vit: q.vit / tot, pre: q.pre / tot, ced: q.ced / tot };
    // 1. vitalizio Fondaereo: la parte che viene dai contributi dedotti è tassata all'aliquota del fondo
    var vit = res.F * a.vit * cv * (1 - res.tFondo) + res.A * a.vit * cv;
    // 2 e 3: si incassa il capitale. La parte di Fondaereo è tassata all'aliquota del fondo;
    // gli ETF dell'accantonamento si vendono e si paga il 26% sui guadagni.
    function capitaleNetto(s) {
      var f = res.F * s, aa = res.A * s, guad = Math.max(0, aa - res.CA * s);
      return f * (1 - res.tFondo) + aa - P.impETF * guad;
    }
    var X2 = capitaleNetto(a.pre), pre = X2 / n;           // prelievo: capitale diviso per gli anni fino a 90
    var X3 = capitaleNetto(a.ced), ced = X3 * rB * (1 - P.impCedole); // cedole: si vive degli interessi
    var base = res.ultimo.nettoMese, inps = res.pensINPSMese;
    function tasso(annuo) { return (inps + annuo / 12) / base; }
    return {
      quote: a, n: n, coefVit: cv,
      vitMese: vit / 12, preMese: pre / 12, cedMese: ced / 12, capitaleIntegro: X3,
      totMese: (vit + pre + ced) / 12,
      tassoVit: tasso(vit), tassoPre: tasso(pre), tassoCed: tasso(ced), tassoTot: tasso(vit + pre + ced),
      avvisoFondo: res.F > 0 && a.vit < 0.5
    };
  }

  // solo il montante intero in una sola opzione (per i confronti)
  function opzioniPure(res, rB, etaFine) {
    return {
      vit: uso(res, { vit: 1, pre: 0, ced: 0 }, rB, etaFine),
      pre: uso(res, { vit: 0, pre: 1, ced: 0 }, rB, etaFine),
      ced: uso(res, { vit: 0, pre: 0, ced: 1 }, rB, etaFine)
    };
  }

  var API = { DATI: DATI, T: T, MAXANZ: MAXANZ, CARRIERE: CARRIERE, PER_RUOLO: PER_RUOLO, P: P, irpef: irpef, detrLav: detrLav, anno: anno, effettivo: effettivo, montantePassato: montantePassato, percorsoOggi: percorsoOggi, risparmioDeduzione: risparmioDeduzione, calcola: calcola, uso: uso, opzioniPure: opzioniPure };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.CrewCalc = API;

  // ---------------------------------- interfaccia ----------------------------------
  if (typeof document === 'undefined') return;
  function eur(x) { return Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €'; }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function $(id) { return document.getElementById(id); }
  // ---------- stato condiviso: le scelte fatte in un calcolatore vengono riprese dagli altri ----------
  var CHIAVE = 'crew-calc';
  function leggiStato() { try { return JSON.parse(localStorage.getItem(CHIAVE)) || {}; } catch (e) { return {}; } }
  function scriviStato(o) { try { var s = leggiStato(); Object.keys(o).forEach(function (k) { s[k] = o[k]; }); localStorage.setItem(CHIAVE, JSON.stringify(s)); } catch (e) { } }
  function lineaDi(q) { return (q === 'FO' || q === 'CPT') ? 'condotta' : 'cabina'; }
  function qualificaA(linea, eta, v) { // qualifica a una certa età, secondo i passaggi del capitolo 9
    if (linea === 'condotta') return eta >= v[0] ? 'CPT' : 'FO';
    return eta >= v[1] ? 'CCS' : eta >= v[0] ? 'CC' : 'AV';
  }
  function eur2(x) { var n = Math.abs(x).toFixed(2).split('.'); return (x < -0.004 ? '−' : '') + n[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + n[1] + ' €'; }

  function init() {
    var box = $('calc9'); if (!box) return;
    var ruolo = $('c-ruolo'), sl = $('c-slider'), h1 = $('c-p1'), h2 = $('c-p2'), toccato = false;
    var QUOTE = { condotta: [0.40], cabina: [0.25, 0.50] };
    var NOMI = { FO: 'Primo ufficiale', CPT: 'Comandante', AV: 'Assistente di volo', CC: 'Capo cabina', CCS: 'Capo cabina senior' };
    // due simulazioni: da inizio carriera (st1) e dalla situazione di oggi (st2), ciascuna con i suoi passaggi
    var st1 = { ei: 25, ep: 62, v: [40, 62], t: false }, st2 = { ei: 45, ep: 62, v: [50, 62], t: false }, st = st1, oggi = false;
    var S0 = leggiStato();
    if (S0.q && T[S0.q]) ruolo.value = S0.q; else if (S0.linea) ruolo.value = S0.linea === 'condotta' ? 'FO' : 'AV';
    function linea() { return lineaDi(ruolo.value); }
    var lineaPrima = linea(), qPrima = ruolo.value;
    if (S0.ei) $('c-inizio').value = S0.ei;
    if (S0.ep) $('c-pensione').value = S0.ep;
    if (S0.ore) $('c-ore').value = S0.ore;
    if (S0.eta) $('c-eta').value = S0.eta;
    if (S0.anz != null) $('c-anz').value = S0.anz;
    if (S0.v && S0.v.length === 2 && S0.vLinea === linea()) { st1.v = S0.v.slice(); st1.t = true; }
    if (S0.v2 && S0.v2.length === 2 && S0.v2Q === ruolo.value) { st2.v = S0.v2.slice(); st2.t = true; }
    if (S0.fondo0 != null) $('c-fondo0').value = S0.fondo0;
    if (S0.acc0 != null) $('c-acc0').value = S0.acc0;
    if (S0.inps0 != null) $('c-inps0').value = S0.inps0;
    if (S0.inpsStima) $('c-inpsstima').checked = true;
    function cab() { return linea() === 'cabina'; }
    function qs() { var f = cab() ? ['AV', 'CC', 'CCS'] : ['FO', 'CPT']; return oggi ? f.slice(Math.max(0, f.indexOf(ruolo.value))) : f; }
    function nH() { return qs().length - 1; }
    function limiti(ei, ep) {
      st.ei = ei; st.ep = ep; var n = nH();
      if (!st.t) {
        if (oggi) { st.v[0] = Math.round(ei + (n === 2 ? 0.25 : 0.35) * (ep - ei)); st.v[1] = n === 2 ? Math.round(ei + 0.6 * (ep - ei)) : ep; }
        else { var q = QUOTE[linea()]; st.v[0] = Math.round(ei + q[0] * (ep - ei)); st.v[1] = q[1] ? Math.round(ei + q[1] * (ep - ei)) : ep; }
      }
      st.v[0] = Math.max(ei + 1, Math.min(ep, st.v[0])); st.v[1] = Math.max(ei + 1, Math.min(ep, st.v[1]));
      if (n < 1) st.v[0] = ep;
      if (n < 2) st.v[1] = ep; else if (st.v[1] < st.v[0]) st.v[1] = st.v[0];
    }
    function pos(e) { return (e - st.ei) / (st.ep - st.ei) * 100; }
    function disegna() {
      var Q = qs(), n = Q.length - 1, et = [st.ei].concat(st.v.slice(0, n), [st.ep]);
      for (var i = 0; i < 3; i++) {
        var seg = $('cs-s' + i);
        if (i >= Q.length) { seg.hidden = true; continue; }
        var a = pos(et[i]), b = pos(et[i + 1]);
        seg.hidden = b - a <= 0; seg.style.left = a + '%'; seg.style.width = (b - a) + '%';
        seg.className = 'cs-seg q-' + Q[i]; seg.textContent = b - a >= 9 ? Q[i] : '';
        seg.title = NOMI[Q[i]];
        seg.style.borderRadius = (a === 0 ? '7px ' : '0 ') + (b >= 100 ? '7px 7px ' : '0 0 ') + (a === 0 ? '7px' : '0');
      }
      h1.style.left = pos(st.v[0]) + '%'; h2.style.left = pos(st.v[1]) + '%'; h1.hidden = n < 1; h2.hidden = n < 2;
      [h1, h2].forEach(function (h, k) {
        if (k >= n) return;
        h.setAttribute('aria-valuemin', st.ei + 1); h.setAttribute('aria-valuemax', st.ep); h.setAttribute('aria-valuenow', st.v[k]);
        h.setAttribute('aria-valuetext', st.v[k] >= st.ep ? 'nessun passaggio' : st.v[k] + ' anni');
        h.setAttribute('aria-label', 'Età del passaggio a ' + NOMI[Q[k + 1]]);
      });
      var txt = [];
      for (var k = 0; k < Q.length; k++) { var e = et[k]; if (e < st.ep && (k === 0 || e < et[k + 1] || k === Q.length - 1)) txt.push(NOMI[Q[k]] + ' dai ' + e + ' anni'); }
      var fine = oggi ? ' fino alla pensione' : ' per tutta la carriera';
      $('c-slider-t').textContent = txt.length === 1 ? NOMI[Q[0]] + fine : txt.join(' · ');
    }
    function imposta(k, e) {
      e = Math.max(st.ei + 1, Math.min(st.ep, Math.round(e))); st.v[k] = e; st.t = true;
      if (nH() === 2) { if (k === 0 && st.v[1] < e) st.v[1] = e; if (k === 1 && st.v[0] > e) st.v[0] = e; }
      upd();
    }
    function etaDa(x) { var r = sl.getBoundingClientRect(); return st.ei + (x - r.left) / r.width * (st.ep - st.ei); }
    var trascina = -1;
    [h1, h2].forEach(function (h, k) {
      h.addEventListener('pointerdown', function (ev) { trascina = k; h.setPointerCapture(ev.pointerId); ev.preventDefault(); ev.stopPropagation(); });
      h.addEventListener('pointermove', function (ev) { if (trascina === k) imposta(k, etaDa(ev.clientX)); });
      h.addEventListener('pointerup', function () { trascina = -1; });
      h.addEventListener('keydown', function (ev) {
        var d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 }[ev.key];
        if (ev.key === 'Home') d = st.ei + 1 - st.v[k]; if (ev.key === 'End') d = st.ep - st.v[k];
        if (d) { imposta(k, st.v[k] + d); ev.preventDefault(); }
      });
    });
    sl.addEventListener('pointerdown', function (ev) { // clic sulla barra: sposta il segnalino più vicino
      var n = nH(); if (n < 1) return;
      var e = etaDa(ev.clientX), k = n === 2 && Math.abs(e - st.v[1]) < Math.abs(e - st.v[0]) ? 1 : 0;
      if (n === 2 && st.v[0] === st.v[1]) k = e > st.v[0] ? 1 : 0;
      imposta(k, e); trascina = k; (k ? h2 : h1).setPointerCapture(ev.pointerId); (k ? h2 : h1).focus();
    });
    function scheda(o) {
      oggi = o; st = o ? st2 : st1;
      $('t-inizio').setAttribute('aria-selected', !o); $('t-oggi').setAttribute('aria-selected', o);
      document.querySelectorAll('.solo-oggi').forEach(function (e) { e.hidden = !o || (e.id === 'l-inps0' && $('c-inpsstima').checked); });
      // l'età di inizio carriera: in cima nella prima scheda, sotto la spunta della stima INPS nella seconda
      var li = $('l-inizio');
      if (o) $('l-stima').after(li); else $('c-eta').closest('label').before(li);
      vediInizio();
      scriviStato({ tab: o ? 'oggi' : 'inizio' }); upd();
    }
    $('t-inizio').addEventListener('click', function () { scheda(false); });
    $('t-oggi').addEventListener('click', function () { scheda(true); });
    function vediInizio() { $('l-inizio').hidden = oggi && !$('c-inpsstima').checked; $('l-inizio-s').hidden = !oggi; }
    $('c-inpsstima').addEventListener('change', function () { $('l-inps0').hidden = this.checked; vediInizio(); });
    function num(id, def) { var x = parseFloat(String($(id).value).replace(',', '.')); return isFinite(x) ? x : def; }
    function upd() {
      var ei, ep = Math.round(num('c-pensione', 62)), oreS = Math.max(30, Math.min(100, num('c-ore', 60))), salva;
      if (oggi) {
        ei = Math.max(18, Math.min(66, Math.round(num('c-eta', 45)))); ep = Math.max(Math.max(62, ei + 1), Math.min(67, ep));
        limiti(ei, ep); disegna();
        var anzO = Math.max(0, Math.min(45, Math.round(num('c-anz', 15))));
        salva = { linea: linea(), q: ruolo.value, eta: ei, ei: Math.round(num('c-inizio', 25)), anz: anzO, ep: ep, v2: st.v.slice(), v2Q: ruolo.value, ore: oreS, fondo0: num('c-fondo0', 0), acc0: num('c-acc0', 0), inps0: num('c-inps0', 0), inpsStima: $('c-inpsstima').checked };
      } else {
        ei = Math.max(18, Math.min(50, Math.round(num('c-inizio', 25)))); ep = Math.max(Math.max(62, ei + 5), Math.min(67, ep));
        limiti(ei, ep); disegna();
        salva = { linea: linea(), q: ruolo.value, ei: ei, ep: ep, v: st.v.slice(), vLinea: linea(), ore: oreS };
      }
      scriviStato(salva);
      var pass = { linea: linea(), eta: cab() ? [st.v[0], st.v[1]] : [st.v[0]] };
      var p = { etaInizio: ei, etaPensione: ep, carriera: linea() === 'condotta' ? 'FO-CPT' : 'AV-CC-CCS', passaggi: pass, ore: Math.max(30, Math.min(100, num('c-ore', 60))),
        pctAccantona: Math.max(0, Math.min(50, num('c-acc', 10))) / 100, rendF: Math.max(0, Math.min(10, num('c-rendF', 3))) / 100, rendA: Math.max(0, Math.min(10, num('c-rendA', 4))) / 100, fondaereo: $('c-fondo').checked, volFondo: $('c-vol').checked };
      if (oggi) {
        var iniz = Math.max(18, Math.min(ei, Math.round(num('c-inizio', 25)))), mI = !$('c-inpsstima').checked ? Math.max(0, num('c-inps0', 0)) : montantePassato(ruolo.value, ei - iniz, p.ore);
        $('o-inps0').textContent = !$('c-inpsstima').checked ? '' : 'Montante INPS stimato da ' + (ei - iniz) + ' anni di contributi: ' + eur(mI) + '. È una stima approssimativa: ricostruisce gli anni passati con una carriera tipica e con gli stipendi del contratto di oggi, quindi può discostarsi molto dal valore reale, anche di decine di migliaia di euro. Per un risultato affidabile serve il dato dell\u2019INPS.';
        p.oggi = { qs: qs(), anz: anzO, eta: st.v.slice(0, nH()), montINPS: mI, F: Math.max(0, num('c-fondo0', 0)), A: Math.max(0, num('c-acc0', 0)) };
      }
      $('l-anni').textContent = oggi ? 'Anni alla pensione' : 'Anni di carriera';
      $('l-media').textContent = oggi ? 'media fino alla pensione' : 'media della carriera';
      $('l-ruolo').textContent = oggi ? 'la qualifica di oggi; da lì si sceglie con i segnalini quando avvengono i passaggi successivi' : 'per la carriera conta solo condotta o cabina; la qualifica serve allo stipendio effettivo, più sotto';
      var res = calcola(p), zero = calcola(Object.assign({}, p, { pctAccantona: 0 }));
      var ea = $('c-effanz'); if (ea) {
        if (!ea.dataset.ok) { var Sa = leggiStato(); if (Sa.anz != null) ea.value = Sa.anz; ea.dataset.ok = 1; }
        var qE = ruolo.value, aE = Math.max(0, Math.min(MAXANZ, Math.round(+ea.value || 0))), etaE = leggiStato().eta || (ei + aE);
        var ef = effettivo(qE, aE, etaE, p);
        $('o-eff1').textContent = eur(ef.normale);
        $('o-eff1d').textContent = 'netto in busta ' + eur(ef.bustaMese) + ', meno ' + eur(ef.pasti) + ' di diarie per i pasti e ' + eur(ef.accMese) + ' di accantonamento';
        $('o-eff2').textContent = eur(ef.conAggiuntiva);
        $('o-eff2d').textContent = 'in più: ' + eur(ef.nettoX) + ' netti, meno ' + eur(ef.accX) + ' di accantonamento';
        $('o-eff3').textContent = eur(ef.media);
        if (document.activeElement === ea) scriviStato({ anz: aE });
      }
      $('o-anni').textContent = res.anni + ' anni';
      $('o-ultimo').textContent = eur(res.ultimo.nettoPrimaMese);
      $('o-acc').textContent = eur(res.accMedioMese);
      $('o-vive').textContent = eur(res.ultimo.nettoMese);
      $('o-inps').textContent = eur(res.pensINPSMese);
      $('o-tinps').textContent = pct(res.tassoINPS);
      $('o-tinps0').textContent = pct(zero.tassoINPS);
      $('o-vol').textContent = eur(res.volMedioMese); $('o-risp').textContent = eur(res.rispMedioMese);
      $('r-vol').hidden = $('r-risp').hidden = !p.volFondo;
      $('o-mf').textContent = eur(res.F); $('o-ma').textContent = eur(res.A); $('o-mt').textContent = eur(res.M);
      $('o-coef').textContent = (res.bonus ? ' (età considerata ' + res.etaCoef + ' anni grazie alla regola del Fondo Volo)' : '');
      // paragrafo 9.5
      var rB = Math.max(0, Math.min(10, num('c-rendB', 3))) / 100, fine = Math.max(res.etaPensione + 1, Math.min(110, Math.round(num('c-fine', 90)))), op = opzioniPure(res, rB, fine);
      [['vit', 'Vit'], ['pre', 'Pre'], ['ced', 'Ced']].forEach(function (k) {
        var u = op[k[0]];
        $('p-' + k[0] + '-r').textContent = eur(u[k[0] + 'Mese']);
        $('p-' + k[0] + '-tot').textContent = eur(u[k[0] + 'Mese'] + res.pensINPSMese);
        $('p-' + k[0] + '-t').textContent = pct(u['tasso' + k[1]]);
      });
      $('p-ced-cap').textContent = eur(op.ced.capitaleIntegro);
      $('p-anni90').textContent = op.pre.n;
      var q = { vit: Math.max(0, num('q-vit', 50)), pre: Math.max(0, num('q-pre', 25)), ced: Math.max(0, num('q-ced', 25)) };
      var u = uso(res, q, rB, fine), s = q.vit + q.pre + q.ced;
      $('q-somma').textContent = s === 100 ? '' : 'Le quote sommano a ' + s + '%: il calcolo le riporta a 100.';
      $('q-r').textContent = eur(u.totMese); $('q-tot').textContent = eur(u.totMese + res.pensINPSMese);
      Array.prototype.forEach.call(document.querySelectorAll('#calc95 td.inps'), function (td) { td.textContent = eur(res.pensINPSMese); });
      $('q-t').textContent = pct(u.tassoTot);
      $('q-cap').textContent = eur(u.capitaleIntegro);
      $('q-avv').hidden = !u.avvisoFondo;
      var semaf = $('o-semaforo'); semaf.textContent = res.tassoINPS >= 0.7 ? 'già sopra il 70% con la sola pensione INPS' : '';
    }
    ruolo.addEventListener('change', function () { if (linea() !== lineaPrima) st1.t = false; if (ruolo.value !== qPrima) st2.t = false; lineaPrima = linea(); qPrima = ruolo.value; upd(); });
    ['c-inizio', 'c-pensione', 'c-eta'].forEach(function (id) { $(id).addEventListener('change', function () { if (!(oggi && id === 'c-inizio')) st.t = false; }); });
    $('c-anz').addEventListener('input', function () { var e = $('c-effanz'); if (e) e.value = this.value; });
    box.addEventListener('input', upd); box.addEventListener('change', upd);
    ['calc95', 'calc95b', 'calc94b'].forEach(function (id) { var b5 = $(id); if (b5) { b5.addEventListener('input', upd); b5.addEventListener('change', upd); } });
    scheda(S0.tab === "oggi");
  }
  // ---------- paragrafi 6.2 (TFR) e 7.1 (Fondaereo): qualifica e anzianità, collegati al capitolo 9 ----------
  function initPiccoli() {
    var boxes = ['calc62', 'calc71'].map($).filter(Boolean); if (!boxes.length) return;
    function campi(box) { return { q: box.querySelector('[data-k=q]'), anz: box.querySelector('[data-k=anz]'), eta: box.querySelector('[data-k=eta]') }; }
    function carica(box) {
      var S = leggiStato(), c = campi(box);
      if (S.q && T[S.q]) c.q.value = S.q; else if (S.linea) c.q.value = S.linea === 'condotta' ? 'FO' : 'AV';
      if (S.anz != null) c.anz.value = S.anz;
      if (c.eta && S.eta) c.eta.value = S.eta;
    }
    function salva(box) {
      var c = campi(box), q = c.q.value, anz = Math.max(0, Math.min(MAXANZ, Math.round(+c.anz.value || 0))), S = leggiStato();
      var eta = c.eta ? Math.max(18, Math.min(67, Math.round(+c.eta.value || 0))) : S.eta;
      var o = { q: q, anz: anz, linea: lineaDi(q) };
      if (c.eta) o.eta = eta;
      if (eta) { // riporta le scelte nel capitolo 9: inizio carriera e passaggi coerenti con qualifica ed età
        var ep = S.ep || DATI.calcolatore.eta_pensione, ei = Math.max(18, Math.min(50, eta - anz)), v = (S.linea === o.linea && S.v) ? S.v.slice() : [Math.round(ei + 0.4 * (ep - ei)), ep];
        if (o.linea === 'cabina' && !(S.linea === o.linea && S.v)) { v = [Math.round(ei + 0.25 * (ep - ei)), Math.round(ei + 0.5 * (ep - ei))]; }
        var dopo = Math.min(ep, eta + 1);
        if (q === 'FO' || q === 'AV') { if (v[0] <= eta) v[0] = dopo; if (v[1] < v[0]) v[1] = v[0]; }
        if (q === 'CPT' || q === 'CC') { if (v[0] > eta) v[0] = eta; }
        if (q === 'CC' && v[1] <= eta) v[1] = dopo;
        if (q === 'CCS') { if (v[1] > eta) v[1] = eta; if (v[0] > v[1]) v[0] = v[1]; }
        if (o.linea === 'condotta') v[1] = ep;
        o.ei = ei; o.v = v;
      }
      scriviStato(o);
      return { q: q, anz: anz, eta: eta, ore: S.ore || DATI.calcolatore.ore_volo };
    }
    function scrivi(box, righe) { box.querySelector('.calc-out').innerHTML = righe.map(function (r) { return '<div class="row' + (r[3] ? ' tot' : '') + '"><span>' + r[0] + (r[2] ? '<small>' + r[2] + '</small>' : '') + '</span><b>' + r[1] + '</b></div>'; }).join(''); }
    function tfr(box) {
      var x = salva(box), a = anno(x.q, x.anz, x.ore, {});
      scrivi(box, [
        ['Stipendio base mensile', eur2(a.base)],
        ['IVMG mensile', eur2(a.ivmgMese), lineaDi(x.q) === 'condotta' ? 'medio raggio' : ''],
        ['Retribuzione utile annua', eur2(a.fisso), '(stipendio base + IVMG) × 14'],
        ['Quota lorda', eur2(a.fisso / P.tfrDiv), 'retribuzione utile ÷ ' + String(P.tfrDiv).replace('.', ',')],
        ['Contributo 0,50% sull\u2019imponibile previdenziale', eur2(-P.tfrContr * a.prevCap), 'con ' + x.ore + ' ore di volo al mese e le diarie medie'],
        ['TFR maturato nell\u2019anno', eur2(a.tfr), 'in media ' + eur2(a.tfr / 12) + ' al mese', true]
      ]);
    }
    function fondo(box) {
      var x = salva(box), s0 = anno(x.q, x.anz, x.ore, {}), a = anno(x.q, x.anz, x.ore, { fondaereo: true, eta: x.eta, anzAzienda: x.anz });
      var rispIrpef = (s0.irpefN + s0.addiz) - (a.irpefN + a.addiz), costo = a.lav - rispIrpef, pAz = a.az / a.fisso * 100;
      var spazio = Math.max(0, P.limiteDed - a.lav - a.az), lim = eur2(P.limiteDed).replace(',00', '');
      var r = [
        ['Base di calcolo', eur2(a.fisso), '(stipendio base + IVMG) × 14'],
        ['Contributo del lavoratore (' + (P.fLav * 100) + '%)', eur2(a.lav)],
        ['Contributo dell\u2019azienda (' + pAz.toFixed(0) + '%)', eur2(a.az), pAz > P.fAz * 100 + 0.5 ? 'aumentato dai 50 anni di età' : ''],
        ['Totale nella posizione Fondaereo', eur2(a.lav + a.az), '', true]
      ];
      var rispDed = risparmioDeduzione(s0, a.lav), marg = a.impIrpef > 50000 ? 43 : a.impIrpef > 28000 ? 33 : 23;
      var notaDed = rispDed > a.lav * (marg + 3.5) / 100 ? 'più dell\u2019aliquota marginale: con meno imponibile aumentano anche le detrazioni da lavoro' : 'aliquota marginale ' + marg + '% più addizionali';
      r.push(['IRPEF e addizionali in meno', eur2(rispDed), notaDed]);
      if (a.eccedenza > 0) r.push(['IRPEF e addizionali in più', eur2(rispDed - rispIrpef), eur2(a.eccedenza) + ' di contributo dell\u2019azienda superano il limite di ' + lim + ': non si deducono e sono tassati come stipendio']);
      r.push(['Costo netto per il lavoratore', eur2(costo), a.eccedenza > 0 ? 'contributo del lavoratore, meno le imposte risparmiate, più quelle in più' : 'contributo del lavoratore meno le imposte risparmiate']);
      r.push(['Euro nel fondo per ogni euro di costo netto', (costo > 0 ? ((a.lav + a.az) / costo).toFixed(2).replace('.', ',') : '—')]);
      r.push(['Spazio di deduzione ancora libero', eur2(spazio), spazio > 0 ? 'versamenti volontari deducibili fino a ' + lim + ' in tutto' : 'il limite di ' + lim + ' è già raggiunto']);
      scrivi(box, r);
    }
    boxes.forEach(function (box) {
      carica(box);
      var f = box.id === 'calc62' ? tfr : fondo;
      box.addEventListener('input', function () { f(box); }); box.addEventListener('change', function () { f(box); });
      f(box);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPiccoli); else initPiccoli();
})(typeof window !== 'undefined' ? window : globalThis);
