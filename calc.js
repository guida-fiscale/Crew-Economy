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
  // contratto in vigore fino ad agosto 2026: serve solo a ricostruire gli anni passati
  var TP = {}, CP = DATI.contratto.contratto_precedente;
  Object.keys(CP.tabelle).forEach(function (q) { var t = CP.tabelle[q]; TP[q] = { base: t.stipendio_base, ivmg: t.ivmg, r: t.ivo_tariffa, pilota: T[q].pilota }; });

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
    fLav: pc(F_.contributo_lavoratore), fAz: pc(F_.contributo_azienda), fAz50: pc(F_.contributo_azienda_dai_50), fAzPrima: pc(F_.contributo_azienda_fino_al_2026), fAnzMin: F_.anzianita_minima_mesi_per_4 / 12,
    fImpMax: pc(F_.imposta_prestazione_massima), fImpMin: pc(F_.imposta_prestazione_minima), fRid: pc(F_.riduzione_per_anno_oltre_15),
    tfrDiv: DATI.tfr.divisore, tfrContr: pc(DATI.tfr.contributo_inps),
    coefINPS: coef(DATI.coefficienti_trasformazione), coefVit: coef(PI.coefficienti_vitalizio),
    infl: pc(DATI.calcolatore.inflazione),
    bonusMax: DATI.fondo_volo.anticipo_massimo_anni, bonusOgni: DATI.fondo_volo.anni_di_volo_per_anno
  };
  var etaC = Object.keys(P.coefINPS).map(Number), etaMinC = Math.min.apply(null, etaC), etaMaxC = Math.max.apply(null, etaC);
  var etaV = Object.keys(P.coefVit).map(Number), etaMinV = Math.min.apply(null, etaV), etaMaxV = Math.max.apply(null, etaV);

  // la carriera è simulata tutta con le regole di oggi e in euro di oggi: dai rendimenti indicati (inflazione compresa) si toglie l'inflazione
  function reale(r) { return (1 + r) / (1 + P.infl) - 1; }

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
  /* Anni passati, dal primo contributo a oggi: qualifiche del cursore, con l'anzianità spostata in modo che l'ultimo anno
     porti a quella di busta paga di oggi. Se gli anni lavorati sono più dell'anzianità, i primi stanno alla riga 0 della tabella. */
  function percorsoPassato(anni, tr, anzOggi) {
    if (anni < 1) return [];
    var pp = percorso(null, anni, tr.map(function (x) { return [x[0], Math.min(x[1], Math.max(0, anni - 1))]; }));
    var d = anzOggi == null ? 0 : anzOggi - 1 - pp[pp.length - 1].anz;
    return pp.map(function (x) { return { q: x.q, anz: Math.max(0, x.anz + d) }; });
  }
  /* quota della posizione Fondaereo di oggi fatta di contributi dedotti e TFR (il resto sono rendimenti, già tassati, e contributi non dedotti),
     stimata ricostruendo gli anni passati con la carriera del cursore e il rendimento indicato */
  function quotaImponibileF(anni, ore, tr, etaIniz, rF, conTFR, anzOggi) {
    if (anni < 1) return 1;
    var F = 0, B = 0; // anni passati: importi e rendimenti come sull'estratto conto, inflazione compresa
    percorsoPassato(anni, tr, anzOggi).forEach(function (x, y) {
      var a = anno(x.q, x.anz, ore, { eta: etaIniz + y, anzAzienda: y, fondaereo: true, precedente: true, aliquotaAzienda: P.fAzPrima }), v = a.lav + a.az + (conTFR ? a.tfr : 0);
      F = F * (1 + rF) + v; B += v - a.eccedenza;
    });
    return F > 0 ? Math.max(0, Math.min(1, B / F)) : 1;
  }

  /* «Sono in linea?»: quanto ci sarebbe oggi in Fondaereo e nell'accantonamento se dall'inizio della carriera si fosse messa da parte
     la stessa quota del netto, con gli stessi rendimenti. Carriera del cursore, riportata all'anzianità di busta paga di oggi;
     contratto e contributo dell'azienda (2%) in vigore fino al 2026; importi e rendimenti nominali, come sull'estratto conto. */
  function attesiOggi(p, anni, anzOggi, tr, etaIniz) {
    var F = 0, A = 0, rF = p.rendF, rA = p.rendA;
    if (anni < 1) return { F: 0, A: 0 };
    percorsoPassato(anni, tr, anzOggi).forEach(function (x, y) {
      var o = { eta: etaIniz + y, anzAzienda: y, aliquotaAzienda: P.fAzPrima, precedente: true }, z = x.anz;
      var a = anno(x.q, z, p.ore, Object.assign({ fondaereo: p.fondaereo }, o)), a0 = p.fondaereo ? anno(x.q, z, p.ore, { precedente: true }) : a;
      var vv = volontario(a, p.pctAccantona * (a0.netto + 12 * P.speseFuoriBase), p.volFondo);
      F = F * (1 + rF) + a.lav + a.az + vv.vol + (p.conTFR ? a.tfr : 0);
      A = A * (1 + rA) + vv.fuori + vv.risp;
    });
    return { F: F, A: A };
  }

  // Montante INPS già maturato. Senza trScelti: carriera tipica (comandante dal 15° anno, capo cabina dal 9°, senior dal 18°)
  function montantePassato(q, anni, ore, trScelti, anzOggi) {
    var tr = trScelti || { FO: [['FO', 0]], CPT: [['FO', 0], ['CPT', 15]], AV: [['AV', 0]], CC: [['AV', 0], ['CC', 9]], CCS: [['AV', 0], ['CC', 9], ['CCS', 18]] }[q];
    var m = 0;
    if (anni < 1) return 0;
    percorsoPassato(anni, tr, anzOggi).forEach(function (x) { m = m * (1 + P.rivalINPS) * (1 + P.infl) + P.computo * anno(x.q, x.anz, ore, { precedente: true }).prevCap; });
    return m;
  }
  function ivo(q, anz, ore, prec) {
    var t = (prec ? TP : T)[q], k = Math.min(anz, t.r.length - 1), h = Math.max(0, ore), o = 0, bande;
    if (prec) bande = t.pilota ? [[0, 25, t.r[k] / 2], [25, 50, t.r[k]], [50, 70, 1.5 * t.r[k]], [70, 1e9, 2 * t.r[k]]]
      : [[0, 40, t.r[k]], [40, 60, 2 * t.r[k]], [60, 70, 3 * t.r[k]], [70, 80, 4 * t.r[k]], [80, 1e9, 8 * t.r[k]]];
    else if (t.pilota) bande = [[30, 32, t.r0[k]], [32, 50, t.r[k]], [50, 70, 1.5 * t.r[k]], [70, 1e9, 2 * t.r[k]]];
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
    var x = { q: q0, anz: anz0 }, t = T[x.q], k = Math.min(x.anz, MAXANZ), lordoX = t.base[k] + t.ivmg[k], prevX = t.base[k] + 0.5 * t.ivmg[k];
    // busta del mese ordinario e netto della 13ª/14ª, per un anno di retribuzione a
    function busta(a) {
      var inpsX = a.inps * prevX / a.impPrev, lavX = a.lav / 14, impX = prevX - inpsX - lavX;
      var irpX = (irpef(a.impIrpef) - irpef(a.impIrpef - 2 * impX)) / 2, nettoX = lordoX - inpsX - lavX - irpX;
      return { mese: (a.netto + 12 * P.speseFuoriBase - 2 * nettoX) / 12, x: nettoX };
    }
    var o = { eta: eta, anzAzienda: x.anz }, a = anno(x.q, x.anz, p.ore, Object.assign({ fondaereo: p.fondaereo }, o)), a0 = anno(x.q, x.anz, p.ore, Object.assign({ fondaereo: false }, o));
    var b = busta(a), b0 = busta(a0), q = p.pctAccantona;
    // l'accantonamento è una quota del netto senza alcun versamento a Fondaereo (2% compreso), ripartito sulle 14 buste come la trattenuta
    var vv = volontario(a, q * (a0.netto + 12 * P.speseFuoriBase), p.volFondo);
    var lavM = a.lav / 14, volM = vv.vol / 14, rispM = vv.risp / 14, accM = q * b0.mese, accX = q * b0.x;
    var fuoriM = Math.max(0, accM - lavM - volM), fuoriX = Math.max(0, accX - lavM - volM);
    var normale = b.mese - P.speseFuoriBase - fuoriM - volM + rispM, extra = b.x - fuoriX - volM + rispM;
    return { q: x.q, anz: x.anz, bustaMese: b0.mese, nettoX: b0.x, pasti: P.speseFuoriBase, accMese: accM, accX: accX,
      fondoMese: lavM + volM, lavMese: lavM, volMese: volM, rispMese: rispM, fuoriMese: fuoriM,
      aliquota: (a.lav + vv.vol) / a.fisso, normale: normale, conAggiuntiva: normale + extra, media: normale + 2 * extra / 12 };
  }

  /* Accantonamento annuo acc (quota del netto in busta, 2% compreso): va prima in Fondaereo, 2% compreso, fino al limite di
     deducibilità (2% + azienda + volontario); il resto fuori dal fondo. L'imposta risparmiata sul volontario resta nel netto. */
  function volontario(a, acc, conVol) {
    var spazio = Math.max(0, P.limiteDed - a.lav - a.az);
    var vol = conVol ? Math.min(spazio, Math.max(0, acc - a.lav)) : 0;
    var risp = vol > 0 ? risparmioDeduzione(a, vol) : 0;
    return { vol: vol, risp: risp, fuori: Math.max(0, acc - a.lav - vol) };
  }

  /* Indennità ferie fruite di un anno: tutti i giorni di ferie × 2,5 ore di IVO alla tariffa del primo scaglione. Imponibile al 100%. */
  function ferieAnno(q, anz, eta, prec) {
    var f = DATI.contratto.ferie, t = (prec ? TP : T)[q], k = Math.min(anz, t.r.length - 1), gg = f.giorni;
    if (!prec) f.per_eta.forEach(function (x) { if ((eta || 0) > x[0]) gg = x[1]; });
    return gg * f.ore_ivo_al_giorno * (t.pilota ? (prec ? t.r[k] / 2 : t.r0[k]) : t.r[k]);
  }
  /* Giornate di aula e simulatore di un anno: IVG (imponibile al 50%) e diaria nazionale a ore (esente). Dal contratto di settembre 2026. */
  function addestramentoAnno(q, prec) {
    var d = DATI.contratto.addestramento, g = T[q].pilota ? 'piloti' : 'cabina';
    return prec ? { ivg: 0, diaria: 0 } : { ivg: d.ivg_giorno[q] * d.giornate_anno[g], diaria: d.ore_anno[g] * d.diaria_oraria };
  }

  /* Un anno di retribuzione. o: { eta, anzAzienda (anni), fondaereo (bool), k (crescita reale degli stipendi rispetto alle tabelle di oggi: moltiplica tutte le voci, non scaglioni e limiti) } */
  function anno(q, anz, ore, o) {
    o = o || {};
    var prec = !!o.precedente, t = (prec ? TP : T)[q], k = Math.min(anz, t.base.length - 1), mI = prec ? CP.mensilita_ivmg : 14; // precedente: contratto fino ad agosto 2026
    var kS = o.k == null ? 1 : o.k, B = t.base[k] * kS, I = t.ivmg[k] * kS;
    var fisso = 14 * B + mI * I, ivoA = 12 * ivo(q, anz, ore, prec) * kS;
    var gg = o.giorni == null ? P.giorni : o.giorni, dg = (o.diaria == null ? P.diariaGiorno : o.diaria) * kS;
    var diarie = 12 * dg * gg, diarieImp = diarie * P.quotaDiarieImponibile;
    var resp = 12 * gg * (prec ? 0 : P.respGiorno[q] || 0) * kS; // indennità giornaliera da responsabile di cabina, imponibile al 50%
    var ferie = ferieAnno(q, anz, o.eta, prec) * kS, add = addestramentoAnno(q, prec); add.ivg *= kS; add.diaria *= kS;
    var lordo = fisso + ivoA + diarie + resp + ferie + add.ivg + add.diaria;
    var impPrev = 14 * B + 0.5 * (mI * I + ivoA + resp + add.ivg) + diarieImp + ferie;
    var prevCap = Math.min(impPrev, P.massimale), inps = P.inps * prevCap;
    var lav = 0, az = 0;
    if (o.fondaereo) { lav = P.fLav * fisso; az = o.aliquotaAzienda != null ? o.aliquotaAzienda * fisso : ((o.eta || 0) >= 50 && (o.anzAzienda == null ? anz : o.anzAzienda) >= P.fAnzMin ? P.fAz50 : P.fAz) * fisso; }
    var eccedenza = Math.max(0, lav + az - P.limiteDed);
    var impIrpef = impPrev - inps - lav + eccedenza;
    var irpefN = Math.max(0, irpef(impIrpef) - detrLav(impIrpef)), addiz = P.addiz * impIrpef;
    var netto = lordo - inps - lav - irpefN - addiz - 12 * P.speseFuoriBase;
    var tfr = fisso / P.tfrDiv - P.tfrContr * prevCap;
    return { q: q, anz: k, base: B, ivmgMese: I, fisso: fisso, ivoA: ivoA, diarie: diarie, resp: resp, ferie: ferie, ivg: add.ivg, diariaAdd: add.diaria, lordo: lordo, impPrev: impPrev, prevCap: prevCap,
      inps: inps, lav: lav, az: az, eccedenza: eccedenza, impIrpef: impIrpef, irpefN: irpefN, addiz: addiz, netto: netto, tfr: tfr };
  }
  /* Busta paga stimata di un mese ordinario e della mensilità aggiuntiva (13ª o 14ª: stipendio base e IVMG), dall'anno di retribuzione.
     o: { giorni, diaria, fondaereo, eta } */
  function bustaPaga(q, anz, ore, o) {
    o = o || {};
    var a = anno(q, anz, ore, { giorni: o.giorni, diaria: o.diaria, fondaereo: o.fondaereo, eta: o.eta, anzAzienda: anz });
    var t = T[q], k = Math.min(anz, MAXANZ), base = t.base[k], ivmg = t.ivmg[k];
    var prevX = base + 0.5 * ivmg, inpsX = a.inps * prevX / a.impPrev, lavX = a.lav / 14, impX = prevX - inpsX - lavX;
    var irpX = (irpef(a.impIrpef) - irpef(a.impIrpef - 2 * impX)) / 2;
    var gg = o.giorni == null ? P.giorni : o.giorni;
    var M = { base: base, ivmg: ivmg, ivo: a.ivoA / 12, oreIvo: Math.max(0, ore - 30), diarie: a.diarie / 12, diarieImp: a.diarie * P.quotaDiarieImponibile / 12, giorni: gg, resp: a.resp / 12, ferie: a.ferie / 12, ivg: a.ivg / 12, diariaAdd: a.diariaAdd / 12,
      prev: (a.impPrev - 2 * prevX) / 12, inps: (a.inps - 2 * inpsX) / 12, lav: lavX, imp: (a.impIrpef - 2 * impX) / 12, irpef: (a.irpefN - 2 * irpX) / 12, addiz: a.addiz / 12 };
    M.lordo = base + ivmg + M.ivo + M.diarie + M.resp + M.ferie + M.ivg + M.diariaAdd;
    M.netto = M.lordo - M.inps - M.lav - M.irpef - M.addiz;
    var X = { lordo: base + ivmg, prev: prevX, inps: inpsX, lav: lavX, imp: impX, irpef: irpX };
    X.netto = X.lordo - X.inps - X.lav - X.irpef;
    return { mese: M, extra: X, anno: { lordo: a.lordo, al50: 14 * ivmg + a.ivoA + a.resp + a.ivg, prev: a.impPrev, inps: a.inps, lav: a.lav, imp: a.impIrpef, irpef: a.irpefN, addiz: a.addiz, netto: a.netto + 12 * P.speseFuoriBase, diarieEsenti: a.diarie * (1 - P.quotaDiarieImponibile) + a.diariaAdd } };
  }

  // imposte (IRPEF + addizionali) risparmiate deducendo v euro da un anno già calcolato
  function risparmioDeduzione(a, v) { var i2 = a.impIrpef - v; return (a.irpefN + a.addiz) - (Math.max(0, irpef(i2) - detrLav(i2)) + P.addiz * i2); }

  /* p: { etaInizio, etaPensione, carriera, ore, pctAccantona (0..1), rendF (Fondaereo), rendA (investimenti alternativi), crescita (degli stipendi, facoltativa), tutti con l'inflazione compresa, fondaereo (bool) } */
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
    var TRAJ = [];
    var montINPS = p.oggi ? p.oggi.montINPS : 0, F = p.oggi ? p.oggi.F : 0, A = p.oggi ? (p.oggi.A || 0) : 0, CA = 0, CL = 0, VOL = 0, RISPT = 0, RISP = 0, ultimo = null, rF = reale(p.rendF), rA = reale(p.rendA);
    // basi fiscali (versato): le imposte colpiscono valori nominali, quindi in euro di oggi il versato perde ogni anno l'inflazione
    var BF = p.oggi ? p.oggi.F * (p.oggi.quotaF == null ? 1 : p.oggi.quotaF) : 0, BA = A;
    var gS = p.crescita == null ? 0 : reale(p.crescita); // crescita reale: gli stipendi salgono con i contratti, scaglioni e limiti con i prezzi
    pc.forEach(function (x, y) {
      var kS = Math.pow(1 + gS, y), eta = p.etaInizio + y, a = anno(x.q, x.anz, p.ore, { k: kS, eta: eta, anzAzienda: p.oggi ? 99 : y, fondaereo: p.fondaereo });
      var lordo = a.lordo, prevCap = a.prevCap, lav = a.lav, az = a.az, impIrpef = a.impIrpef, irpefN = a.irpefN, addiz = a.addiz, netto = a.netto;
      var netto0 = p.fondaereo ? anno(x.q, x.anz, p.ore, { k: kS, eta: eta, anzAzienda: p.oggi ? 99 : y, fondaereo: false }).netto : netto;
      var acc = p.pctAccantona * (netto0 + 12 * P.speseFuoriBase); // quota del netto senza alcun versamento a Fondaereo, 2% compreso
      var vv = volontario(a, acc, p.volFondo), vol = vv.vol, risp = vv.risp, fuori = vv.fuori;
      montINPS = montINPS * (1 + P.rivalINPS) + P.computo * prevCap;
      var tfrF = p.conTFR ? a.tfr : 0; // nel calcolatore del 9.4 il TFR va in Fondaereo (non nella tabella del 9.3)
      F = F * (1 + rF) + lav + az + vol + tfrF; BF = BF / (1 + P.infl) + lav + az + vol + tfrF - a.eccedenza;
      // l'imposta risparmiata con il versamento volontario si considera reinvestita negli investimenti alternativi,
      // così il confronto dei montanti con e senza spunta è a parità di netto speso (lo specchietto invece la lascia nello stipendio)
      A = A * (1 + rA) + fuori + risp; CA += fuori + risp; BA = BA / (1 + P.infl) + fuori + risp; CL += lav;
      VOL += vol; RISP += risp; RISPT += risp + (lav > 0 ? -risparmioDeduzione(a, -lav) : 0);
      TRAJ.push({ eta: eta + 1, F: F, A: A, base: netto0 + 12 * P.speseFuoriBase });
      ultimo = { q: x.q, anz: x.anz, lordoMese: lordo / 12, nettoMese: (netto - fuori - vol) / 12, nettoPrimaMese: netto0 / 12, accMese: (lav + vol + fuori) / 12 };
    });
    var anniTot = anni + (p.oggi ? p.oggi.anniPrima : 0); // dal primo contributo al Fondo Volo alla pensione: anni di iscrizione a Fondaereo
    var bonus = P.bonusMax /* si assumono per tutti almeno 25 anni di volo */, etaCoef = Math.max(etaMinC, Math.min(etaMaxC, p.etaPensione + bonus));
    var pensLorda = montINPS * P.coefINPS[etaCoef];
    var pensNetta = nettoPensione(pensLorda);
    var tFondo = Math.max(P.fImpMin, P.fImpMax - P.fRid * Math.max(0, anniTot - 15));
    // imposta finale di Fondaereo: solo su contributi dedotti e TFR (i rendimenti hanno già pagato il 20% ogni anno, i contributi non dedotti sono esenti);
    // la posizione di partenza della scheda «oggi»: quota di contributi dedotti e TFR stimata ricostruendo gli anni passati
    var FB = Math.max(0, BF);
    return {
      percorso: PERC, traj: TRAJ,
      anni: anni, bonus: bonus, etaCoef: etaCoef, ultimo: ultimo,
      pensINPSLordaMese: pensLorda / 12, pensINPSMese: pensNetta / 12,
      F: F, A: A, BA: BA, M: F + A, rispTot: RISPT, Fbase: FB, Mnetto: F - tFondo * FB + A - P.impETF * Math.max(0, A - BA), tFondo: tFondo, rend: rA, etaPensione: p.etaPensione,
      accMedioMese: (CA + CL + VOL) / (anni * 12), volMedioMese: VOL / (anni * 12), rispMedioMese: RISP / (anni * 12),
      tassoINPS: (pensNetta / 12) / ultimo.nettoMese, tassoINPS0: (pensNetta / 12) / ultimo.nettoPrimaMese
    };
  }

  /* uso del montante (paragrafo 9.5): quote di vitalizio, prelievo fino a 90 anni, cedole.
     La ripartizione è uguale sui due salvadanai (Fondaereo e accantonamento). rB: rendimento lordo delle obbligazioni. */
  function uso(res, q, rB, etaFine) {
    rB = rB == null ? pc(DATI.calcolatore.rendimento_obbligazioni) : rB; etaFine = etaFine || P.eta90;
    var eta = res.etaPensione, n = Math.max(1, etaFine - eta), cv = P.coefVit[Math.min(etaMaxV, Math.max(etaMinV, eta))];
    var tot = q.vit + q.pre + q.ced || 1, a = { vit: q.vit / tot, pre: q.pre / tot, ced: q.ced / tot };
    // gli ETF dell'accantonamento si vendono e si paga il 26% sui guadagni (versato e risparmi di partenza esclusi)
    function etfNetto(s) { var aa = res.A * s, guad = Math.max(0, aa - res.BA * s); return aa - P.impETF * guad; }
    // 1. vitalizio: la parte di Fondaereo è tassata all'aliquota del fondo; la parte di accantonamento entra al netto del 26% sui guadagni
    var vit = ((res.F - res.tFondo * res.Fbase) * a.vit + etfNetto(a.vit)) * cv;
    // 2 e 3: si incassa il capitale. La parte di Fondaereo è tassata all'aliquota del fondo;
    // gli ETF dell'accantonamento si vendono e si paga il 26% sui guadagni.
    function capitaleNetto(s) {
      return (res.F - res.tFondo * res.Fbase) * s + etfNetto(s);
    }
    var X2 = capitaleNetto(a.pre), pre = X2 / n;           // prelievo: capitale diviso per gli anni fino a 90
    var X3 = capitaleNetto(a.ced), ced = X3 * Math.max(0, reale(rB * (1 - P.impCedole))); // cedole: si spende solo la parte che supera l'inflazione, il resto si reinveste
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

  var API = { DATI: DATI, T: T, MAXANZ: MAXANZ, CARRIERE: CARRIERE, PER_RUOLO: PER_RUOLO, P: P, irpef: irpef, detrLav: detrLav, anno: anno, effettivo: effettivo, montantePassato: montantePassato, attesiOggi: attesiOggi, percorsoOggi: percorsoOggi, risparmioDeduzione: risparmioDeduzione, bustaPaga: bustaPaga, reale: reale, calcola: calcola, uso: uso, opzioniPure: opzioniPure };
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

  // campi lasciati vuoti: niente risultati, solo trattini
  function vuotoId(id) { var e = $(id); return !e || String(e.value).trim() === ''; }
  function trattini(id, si) {
    var b = $(id); if (!b) return; b.classList.toggle('vuoto', !!si); if (!si) return;
    Array.prototype.forEach.call(b.querySelectorAll('.calc-out b, td[id], td.inps'), function (e) { e.textContent = '—'; });
  }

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
    if (S0.tfr === false) $('c-tfr').checked = false;
    function cab() { return linea() === 'cabina'; }
    function qs() { return cab() ? ['AV', 'CC', 'CCS'] : ['FO', 'CPT']; }
    function ci() { return oggi ? Math.max(0, qs().indexOf(ruolo.value)) : 0; } // passaggi già avvenuti (seconda scheda)
    function nH() { return qs().length - 1; }
    function limiti(ei, ep) {
      st.ei = ei; st.ep = ep; var n = nH(), c = ci(), eta = st.eta;
      if (!st.t) {
        if (oggi) { // passati: carriera tipica (comandante dal 15° anno, capo cabina dal 9°, senior dal 18°); futuri: in proporzione agli anni che restano
          var fut = function (f) { return Math.round(eta + f * (ep - eta)); };
          if (cab()) {
            st.v[0] = c >= 1 ? Math.min(eta, ei + 9) : fut(0.25);
            st.v[1] = c >= 2 ? Math.min(eta, ei + 18) : fut(c === 1 ? 0.4 : 0.6);
          } else { st.v[0] = c >= 1 ? Math.min(eta, ei + 15) : fut(0.35); st.v[1] = ep; }
        } else { var q = QUOTE[linea()]; st.v[0] = Math.round(ei + q[0] * (ep - ei)); st.v[1] = q[1] ? Math.round(ei + q[1] * (ep - ei)) : ep; }
      }
      for (var k = 0; k < 2; k++) st.v[k] = Math.max(ei + 1, Math.min(ep, st.v[k]));
      if (n < 1) st.v[0] = ep;
      if (n < 2) st.v[1] = ep; else if (st.v[1] < st.v[0]) st.v[1] = st.v[0];
      if (oggi) for (k = 0; k < n; k++) st.v[k] = k < c ? Math.min(st.v[k], eta) : Math.max(st.v[k], Math.min(eta + 1, ep));
      if (n === 2 && st.v[1] < st.v[0]) { if (c === 1) st.v[1] = Math.max(st.v[1], st.v[0]); else st.v[0] = st.v[1]; }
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
      var pp = $('cs-past'), po = $('cs-oggi'); pp.hidden = po.hidden = !oggi;
      if (oggi) { pp.style.width = pos(st.eta) + '%'; po.style.left = pos(st.eta) + '%'; }
      [h1, h2].forEach(function (h, k) {
        if (k >= n) return;
        h.setAttribute('aria-valuemin', st.ei + 1); h.setAttribute('aria-valuemax', st.ep); h.setAttribute('aria-valuenow', st.v[k]);
        h.setAttribute('aria-valuetext', st.v[k] >= st.ep ? 'nessun passaggio' : st.v[k] + ' anni');
        h.setAttribute('aria-label', 'Età del passaggio a ' + NOMI[Q[k + 1]]);
      });
      var txt = [];
      for (var k = 0; k < Q.length; k++) { var e = et[k]; if (e < st.ep && (k === 0 || e < et[k + 1] || k === Q.length - 1)) txt.push(NOMI[Q[k]] + ' dai ' + e + ' anni'); }
      var fine = ' per tutta la carriera';
      $('c-slider-t').textContent = txt.length === 1 ? NOMI[Q[0]] + fine : txt.join(' · ');
    }
    function imposta(k, e) {
      e = Math.max(st.ei + 1, Math.min(st.ep, Math.round(e)));
      if (oggi) e = k < ci() ? Math.min(e, st.eta) : Math.max(e, Math.min(st.eta + 1, st.ep)); // i passaggi già avvenuti restano prima di oggi, gli altri dopo
      st.v[k] = e; st.t = true;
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
      document.querySelectorAll('.solo-oggi').forEach(function (e) { e.hidden = !o; });
      $('l-carriera').textContent = o ? 'Carriera passata e prevista' : 'Carriera prevista';
      scriviStato({ tab: o ? 'oggi' : 'inizio' }); upd();
    }
    $('t-inizio').addEventListener('click', function () { scheda(false); });
    $('t-oggi').addEventListener('click', function () { scheda(true); });
    $('b-piu').addEventListener('click', function () { var o = $('o-piu'), ap = o.hidden; o.hidden = !ap; this.setAttribute('aria-expanded', ap); this.textContent = ap ? 'Nascondi gli altri risultati' : 'Mostra altri risultati'; });
    // il versamento volontario presuppone il 2%: una spunta trascina l'altra (prima di upd, che ascolta sul contenitore)
    $('c-vol').addEventListener('input', function () { if (this.checked) $('c-fondo').checked = true; });
    $('c-fondo').addEventListener('input', function () { if (!this.checked) $('c-vol').checked = false; });
    // Safari può ripristinare i campi dopo l'avvio della pagina, senza avvisare: si ricalcola tutto
    window.addEventListener('pageshow', function () { setTimeout(upd, 0); });
    // campo vuoto: percentuali e importi valgono 0; se manca un dato indispensabile (ruolo, età, anzianità, ore) compaiono i trattini
    function num(id, def) { var x = parseFloat(String($(id).value).replace(',', '.')); return isFinite(x) ? x : def; }
    function upd() {
      $('l-inps0').hidden = !oggi || $('c-inpsstima').checked;
      if ($('c-vol').checked && !$('c-fondo').checked) $('c-vol').checked = false;
      var ei, ep = Math.round(num('c-pensione', 62)), oreS = Math.max(30, Math.min(100, num('c-ore', 60))), salva;
      if (oggi) {
        var etaA = Math.max(18, Math.min(66, Math.round(num('c-eta', 45)))); ep = Math.max(Math.max(62, etaA + 1), Math.min(67, ep));
        var iniz = Math.max(18, Math.min(etaA - (ci() > 0 ? 1 : 0), Math.round(num('c-inizio', 25))));
        st.eta = etaA; limiti(iniz, ep); disegna(); ei = etaA;
        var anzO = Math.max(0, Math.min(45, Math.round(num('c-anz', 15))));
        salva = { linea: linea(), q: ruolo.value, eta: etaA, ei: iniz, anz: anzO, ep: ep, v2: st.v.slice(), v2Q: ruolo.value, ore: oreS, fondo0: num('c-fondo0', 0), acc0: num('c-acc0', 0), inps0: num('c-inps0', 0), inpsStima: $('c-inpsstima').checked, tfr: $('c-tfr').checked };
      } else {
        ei = Math.max(18, Math.min(50, Math.round(num('c-inizio', 25)))); ep = Math.max(Math.max(62, ei + 5), Math.min(67, ep));
        limiti(ei, ep); disegna();
        salva = { linea: linea(), q: ruolo.value, ei: ei, ep: ep, v: st.v.slice(), vLinea: linea(), ore: oreS, tfr: $('c-tfr').checked };
      }
      var VUOTI = { ei: 'c-inizio', ep: 'c-pensione', ore: 'c-ore', eta: 'c-eta', anz: 'c-anz', fondo0: 'c-fondo0', acc0: 'c-acc0', inps0: 'c-inps0' };
      Object.keys(VUOTI).forEach(function (k) { if (vuotoId(VUOTI[k])) delete salva[k]; });
      if (oggi) [['fondo0', 'c-fondo0'], ['acc0', 'c-acc0'], ['inps0', 'c-inps0']].forEach(function (x) { if (vuotoId(x[1])) salva[x[0]] = null; }); // importo cancellato: resta vuoto anche alla visita successiva
      if (!ruolo.value) { delete salva.q; delete salva.v2Q; delete salva.linea; delete salva.vLinea; }
      scriviStato(salva);
      // anno del primo contributo, ricavato dalle due età
      var nI = $('n-inizio'), annoI = oggi ? new Date().getFullYear() - (etaA - iniz) : 0;
      nI.hidden = !oggi || vuotoId('c-eta') || vuotoId('c-inizio');
      nI.textContent = 'Primo contributo intorno al ' + annoI + ': ' + (etaA - iniz) + (etaA - iniz === 1 ? ' anno' : ' anni') + ' di contributi fino a oggi.' + (annoI < 1996 ? ' Con contributi prima del 1996 la pensione INPS segue regole diverse: qui il risultato è solo indicativo.' : '');
      var manca9 = !ruolo.value || vuotoId('c-inizio') || vuotoId('c-pensione') || vuotoId('c-ore') || (oggi && (vuotoId('c-eta') || vuotoId('c-anz')));
      ['calc9', 'calc94b', 'calc95'].forEach(function (id) { trattini(id, manca9); });
      if (manca9) return;
      var pass = { linea: linea(), eta: cab() ? [st.v[0], st.v[1]] : [st.v[0]] };
      var p = { etaInizio: ei, etaPensione: ep, carriera: linea() === 'condotta' ? 'FO-CPT' : 'AV-CC-CCS', passaggi: pass, ore: Math.max(30, Math.min(100, num('c-ore', 60))),
        pctAccantona: Math.max(0, Math.min(50, num('c-acc', 0))) / 100, rendF: Math.max(0, Math.min(10, num('c-rendF', 0))) / 100, rendA: Math.max(0, Math.min(10, num('c-rendA', 0))) / 100, crescita: Math.max(0, Math.min(10, num('c-cresc', 0))) / 100, fondaereo: $('c-fondo').checked, volFondo: $('c-vol').checked };
      p.conTFR = $('c-tfr').checked;
      if (oggi) {
        var Q = qs(), c = ci(), trP = [[Q[0], 0]];
        for (var k = 0; k < c; k++) trP.push([Q[k + 1], st.v[k] - iniz]);
        var mI = !$('c-inpsstima').checked ? Math.max(0, num('c-inps0', 0)) : montantePassato(ruolo.value, ei - iniz, p.ore, trP, anzO);
        $('o-inps0').textContent = !$('c-inpsstima').checked ? '' : 'Montante INPS stimato da ' + (ei - iniz) + ' anni di contributi: ' + eur(mI) + '. È una stima approssimativa: ricostruisce gli anni passati con la carriera indicata nel cursore, con l\u2019anzianità di busta paga e con gli stipendi del contratto in vigore fino ad agosto 2026, quindi può discostarsi molto dal valore reale, anche di decine di migliaia di euro. Per un risultato affidabile serve il dato dell\u2019INPS.';
        p.oggi = { anniPrima: ei - iniz, qs: Q.slice(c), anz: anzO, eta: st.v.slice(c, nH()), montINPS: mI, F: Math.max(0, num('c-fondo0', 0)), A: Math.max(0, num('c-acc0', 0)),
          quotaF: quotaImponibileF(ei - iniz, p.ore, trP, iniz, p.rendF, p.conTFR, anzO) };
      }
      $('l-media').textContent = oggi ? 'media fino alla pensione' : 'media della carriera';
      var res = calcola(p), zero = calcola(Object.assign({}, p, { pctAccantona: 0 }));
      $('l-anni').textContent = oggi ? 'Anni alla pensione' : 'Anni di carriera';
      $('o-anni').textContent = res.anni + ' anni';
      $('o-ultimo').textContent = eur(res.ultimo.nettoPrimaMese);
      $('o-acc').textContent = eur(res.accMedioMese);
      $('o-inps').textContent = eur(res.pensINPSMese);
      $('o-tinps0').textContent = pct(res.tassoINPS0);
      $('o-semaforo').textContent = res.tassoINPS0 >= 0.7 ? 'già sopra il 70% con la sola pensione INPS' : '';
      // seconda scheda: senza montante INPS (né stima) i risultati legati alla pensione non hanno senso
      var manca = oggi && !$('c-inpsstima').checked && !(num('c-inps0', 0) > 0);
      $('e-inps0').hidden = !manca; $('c-inps0').classList.toggle('err', manca); $('calc9').classList.toggle('dati-mancanti', manca);
      var m95 = $('m95'); if (m95) m95.setAttribute('data-tip', 'Con i dati inseriti nel calcolatore del paragrafo 9.4 il montante totale è ' + eur(res.M) + ': ' + eur(res.F) + ' in Fondaereo e ' + eur(res.A) + ' di accantonamento.');
      $('o-mf').textContent = eur(res.F); $('o-ma').textContent = eur(res.A); $('o-mt').textContent = eur(res.M);
      var qm = 'Prima delle imposte all\u2019uscita. Al netto, con il ' + (Math.round(res.tFondo * 1000) / 10).toLocaleString('it-IT') + '% su contributi e TFR di Fondaereo e l\u2019accantonamento investito in strumenti finanziari tassati al 26% sui guadagni, il montante totale è di circa ' + eur(res.Mnetto) + '.';
      $('q-mt').setAttribute('data-tip', qm); $('q-mt').setAttribute('aria-label', 'Spiegazione: ' + qm);
      // «Sono in linea?», nella scheda «Dalla mia situazione di oggi»
      var pRec = null, dP = 0, dec1 = function (x) { return (Math.round(x * 1000) / 10).toLocaleString('it-IT') + '%'; };
      if (oggi) {
        // contributi INPS: montante vero contro quello di una carriera come quella del cursore
        var cInps = !$('c-inpsstima').checked && num('c-inps0', 0) > 0 && ei - iniz >= 1;
        $('v-inps-no').hidden = cInps; $('v-inps').hidden = !cInps;
        if (cInps) {
          var aI = montantePassato(ruolo.value, ei - iniz, p.ore, trP, anzO), dI = p.oggi.montINPS - aI;
          dP = res.pensINPSMese - calcola(Object.assign({}, p, { oggi: Object.assign({}, p.oggi, { montINPS: aI }) })).pensINPSMese;
          var sg = function (x) { return (x < 0 ? '−' : '+') + eur(Math.abs(x)); };
          $('v-iho').textContent = eur(p.oggi.montINPS); $('v-iatt').textContent = eur(aI); $('v-idiff').textContent = sg(dI); $('v-ipens').textContent = sg(dP);
        }
        var senza = vuotoId('c-fondo0') || vuotoId('c-acc0') || ei - iniz < 1;
        $('v-vuoto').hidden = !senza; $('v-dati').hidden = $('v-tot').hidden = senza;
        if (!senza) {
          var at = attesiOggi(p, ei - iniz, anzO, trP, iniz), dF = p.oggi.F - at.F, dA = p.oggi.A - at.A, nL = ep - ei;
          var segno = function (x) { return (x < 0 ? '−' : '+') + eur(Math.abs(x)); };
          $('v-fho').textContent = eur(p.oggi.F); $('v-fatt').textContent = eur(at.F); $('v-fdiff').textContent = segno(dF);
          $('v-aho').textContent = eur(p.oggi.A); $('v-aatt').textContent = eur(at.A); $('v-adiff').textContent = segno(dA);
          // differenza portata alla pensione, ciascuna al proprio rendimento: chi è avanti da una parte compensa l'altra
          var gA = reale(p.rendA), G = -(dF * Math.pow(1 + reale(p.rendF), nL) + dA * Math.pow(1 + gA, nL));
          // pensione INPS più bassa (o più alta) dell'atteso: capitale che dà la stessa cifra come rendita vitalizia, prima delle imposte sui guadagni
          if (dP) {
            var su = calcola(Object.assign({}, p, { pctAccantona: p.pctAccantona + 0.01 }));
            G += -dP * res.Mnetto / opzioniPure(res).vit.vitMese * (su.M - res.M) / (su.Mnetto - res.Mnetto);
          }
          var manco = G > 0.5;
          $('v-ok').hidden = manco; $('v-ko').hidden = !manco;
          $('v-ok').textContent = 'Nel complesso sono in linea' + (G < -0.5 ? ', anzi avanti: alla pensione ci sarebbero circa ' + eur(-G) + ' in più.' : '.');
          if (manco) {
            var Dy = Math.abs(gA) > 1e-9 ? G * gA / (Math.pow(1 + gA, nL) - 1) : G / nL;
            var baseMed = res.traj.reduce(function (s, x) { return s + x.base; }, 0) / res.traj.length, pN = p.pctAccantona + Dy / baseMed;
            var tasso = function (z) { return opzioniPure(z).vit.tassoVit; }, noINPS = !$('c-inpsstima').checked && !(num('c-inps0', 0) > 0);
            $('v-buco').textContent = eur(G); $('v-mese').textContent = eur(Dy / 12);
            $('v-pct').textContent = dec1(pN);
            $('v-buco-n').textContent = cInps ? 'risparmi e contributi INPS insieme, in euro di oggi' : 'solo risparmi, in euro di oggi: per contare anche i contributi serve il montante INPS';
            $('v-rec').hidden = !$('c-recup').checked; $('v-alto').hidden = pN <= 0.5;
            if ($('c-recup').checked && pN < 1) pRec = pN;
            $('v-tgap').textContent = noINPS ? '—' : pct(tasso(res));
            $('v-tprev').textContent = noINPS || pN >= 1 ? '—' : pct(tasso(calcola(Object.assign({}, p, { pctAccantona: pN }))));
          }
        }
      }
      trattini('calc94b', vuotoId('c-anz'));
      var ea = $('c-anz'); if (ea && !vuotoId('c-anz')) {
        var qE = ruolo.value, aE = Math.max(0, Math.min(MAXANZ, Math.round(+ea.value || 0))), etaE = leggiStato().eta || (ei + aE);
        var ef = effettivo(qE, aE, etaE, pRec == null ? p : Object.assign({}, p, { pctAccantona: pRec }));
        $('o-recup').hidden = pRec == null;
        if (pRec != null) $('o-recup').textContent = 'Calcolato mettendo da parte il ' + dec1(pRec) + ' del netto, per recuperare, invece del ' + dec1(p.pctAccantona) + '.';
        $('o-effb').textContent = eur(ef.bustaMese);
        $('o-eff0').textContent = eur(ef.accMese);
        var conF = p.fondaereo || p.volFondo;
        $('r-efff').hidden = $('r-effa').hidden = !conF; $('r-effv').hidden = false; // sempre visibile: 2% senza volontario, 0% senza alcun versamento
        // 2% e versamento volontario scritti separati; il volontario è arrotondato per difetto, per non superare il limite
        var ba = p.fondaereo ? P.fLav : 0, vo = Math.floor((ef.aliquota - ba) * 1000 + 1e-6) / 10;
        $('o-effv').textContent = [ba ? (ba * 100).toLocaleString('it-IT') + '%' : '', vo > 0 ? vo.toLocaleString('it-IT') + '% volontario' : ''].filter(Boolean).join(' + ') || '0%';
        if (conF) {
          $('o-efff').textContent = eur(ef.fondoMese);
          $('o-effa').textContent = eur(ef.fuoriMese);
        }
        $('o-eff1').textContent = eur(ef.normale);
        $('o-eff2').textContent = eur(ef.conAggiuntiva);
        $('o-eff3').textContent = eur(ef.media);
        scriviStato({ anz: aE });
      }
      // paragrafo 9.5
      var rB = Math.max(0, Math.min(10, num('c-rendB', 0))) / 100, fine = Math.max(res.etaPensione + 1, Math.min(110, Math.round(num('c-fine', 90)))), op = opzioniPure(res, rB, fine);
      [['vit', 'Vit'], ['pre', 'Pre'], ['ced', 'Ced']].forEach(function (k) {
        var u = op[k[0]];
        $('p-' + k[0] + '-r').textContent = eur(u[k[0] + 'Mese']);
        $('p-' + k[0] + '-tot').textContent = eur(u[k[0] + 'Mese'] + res.pensINPSMese);
        $('p-' + k[0] + '-t').textContent = pct(u['tasso' + k[1]]);
      });
      $('p-ced-cap').textContent = eur(op.ced.capitaleIntegro);
      $('p-anni90').textContent = op.pre.n;
      Array.prototype.forEach.call(document.querySelectorAll('#calc95 td.inps'), function (td) { td.textContent = eur(res.pensINPSMese); });
      if (vuotoId('c-fine')) ['p-pre-r', 'p-pre-tot', 'p-pre-t', 'p-anni90'].forEach(function (id) { $(id).textContent = '—'; });
      if (manca) {
        ['o-tinps0', 'o-inps', 'p-vit-tot', 'p-vit-t', 'p-pre-tot', 'p-pre-t', 'p-ced-tot', 'p-ced-t'].forEach(function (id) { $(id).textContent = '—'; });
        Array.prototype.forEach.call(document.querySelectorAll('#calc95 td.inps'), function (td) { td.textContent = '—'; });
        $('o-semaforo').textContent = '';
      }
    }
    ruolo.addEventListener('change', function () { if (linea() !== lineaPrima) st1.t = false; if (ruolo.value !== qPrima) st2.t = false; lineaPrima = linea(); qPrima = ruolo.value; upd(); });
    ['c-inizio', 'c-pensione', 'c-eta'].forEach(function (id) { $(id).addEventListener('change', function () { st.t = false; }); });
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
      if (eta) { // riporta le scelte nel capitolo 9: passaggi coerenti con qualifica ed età (l'inizio carriera non si tocca: l'anzianità può essere più bassa degli anni lavorati)
        var ep = S.ep || DATI.calcolatore.eta_pensione, ei = Math.max(18, Math.min(50, eta, S.ei || 25)), v = (S.linea === o.linea && S.v) ? S.v.slice() : [Math.round(ei + 0.4 * (ep - ei)), ep];
        if (o.linea === 'cabina' && !(S.linea === o.linea && S.v)) { v = [Math.round(ei + 0.25 * (ep - ei)), Math.round(ei + 0.5 * (ep - ei))]; }
        var dopo = Math.min(ep, eta + 1);
        if (q === 'FO' || q === 'AV') { if (v[0] <= eta) v[0] = dopo; if (v[1] < v[0]) v[1] = v[0]; }
        if (q === 'CPT' || q === 'CC') { if (v[0] > eta) v[0] = eta; }
        if (q === 'CC' && v[1] <= eta) v[1] = dopo;
        if (q === 'CCS') { if (v[1] > eta) v[1] = eta; if (v[0] > v[1]) v[0] = v[1]; }
        if (o.linea === 'condotta') v[1] = ep;
        o.v = v;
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
      var x = salva(box), s0 = anno(x.q, x.anz, x.ore, { eta: x.eta }), a = anno(x.q, x.anz, x.ore, { fondaereo: true, eta: x.eta, anzAzienda: x.anz });
      var rispIrpef = (s0.irpefN + s0.addiz) - (a.irpefN + a.addiz), costo = a.lav - rispIrpef, pAz = a.az / a.fisso * 100;
      var spazio = Math.max(0, P.limiteDed - a.lav - a.az), lim = eur2(P.limiteDed).replace(',00', '');
      var r = [
        ['Base di calcolo', eur2(a.fisso), '(stipendio base + IVMG) × 14'],
        ['Contributo del lavoratore (' + (P.fLav * 100) + '%)', eur2(a.lav)],
        ['Contributo dell\u2019azienda (' + pAz.toFixed(0) + '%)', eur2(a.az), pAz > P.fAz * 100 + 0.5 ? 'aumentato dai 50 anni di età' : ''],
        ['Totale nella posizione Fondaereo', eur2(a.lav + a.az), '', true]
      ];
      var rispDed = risparmioDeduzione(s0, a.lav), marg = DATI.irpef.scaglioni.filter(function (s) { return s[0] == null || a.impIrpef <= s[0]; })[0][1];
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
      var f0 = box.id === 'calc62' ? tfr : fondo, f = function (b) {
        var c = campi(b), m = !c.q.value || c.anz.value === '' || (c.eta && c.eta.value === '');
        b.classList.toggle('vuoto', m); if (m) { b.querySelector('.calc-out').innerHTML = ''; return; } f0(b);
      };
      box.addEventListener('input', function () { f(box); }); box.addEventListener('change', function () { f(box); });
      f(box);
    });
  }

  // ---------- strumento: stima dello stipendio, in forma di busta paga ----------
  function initStip() {
    var box = $('calcStip'); if (!box) return;
    var S = leggiStato();
    if (S.q && T[S.q]) $('s-ruolo').value = S.q; if (S.anz != null) $('s-anz').value = S.anz; if (S.ore) $('s-ore').value = S.ore;
    function n(id, d) { var x = parseFloat(String($(id).value).replace(',', '.')); return isFinite(x) ? x : d; }
    function riga(voce, qta, imp, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + voce + '</td><td class="q">' + (qta || '') + '</td><td class="n">' + (imp == null ? '' : eur2(imp)) + '</td></tr>'; }
    function upd() {
      var q = $('s-ruolo').value, anz = Math.max(0, Math.min(45, Math.round(n('s-anz', 5)))), ore = Math.max(0, Math.min(110, n('s-ore', 65)));
      var gg = Math.max(0, Math.min(31, Math.round(n('s-gg', P.giorni)))), fo = $('s-fondo').checked, x14 = $('s-mese').value === 'x';
      var so = {}; if (q) so.q = q; if (!vuotoId('s-anz')) so.anz = anz; if (!vuotoId('s-ore')) so.ore = ore; scriviStato(so);
      var mancaS = !q || vuotoId('s-anz') || vuotoId('s-ore') || vuotoId('s-gg'); trattini('calcStip', mancaS);
      if (mancaS) { $('s-busta').innerHTML = ''; return; }
      var b = bustaPaga(q, anz, ore, { giorni: gg, fondaereo: fo, eta: leggiStato().eta || 35 }), M = b.mese, X = b.extra;
      var h = '<table class="busta"><thead><tr><th>Voce</th><th class="q">Quantità</th><th class="n">Importo</th></tr></thead><tbody>';
      h += '<tr class="sez"><td colspan="3">Competenze</td></tr>';
      h += riga('Stipendio base', '', M.base);
      h += riga('Indennità di volo minima garantita (IVMG)', 'prime 30 ore', M.ivmg);
      h += riga('Indennità di volo oraria (IVO)', (Math.round(M.oreIvo * 10) / 10).toLocaleString('it-IT') + ' ore', M.ivo);
      if (M.resp > 0) h += riga('Indennità responsabile di cabina', M.giorni + ' giorni', M.resp);
      h += riga('Diarie', M.giorni + ' giorni', M.diarie);
      h += riga('Indennità ferie fruite', 'media mensile', M.ferie);
      h += riga('IVG e diaria di aula' + (lineaDi(q) === 'condotta' ? ' e simulatore' : ''), 'media mensile', M.ivg + M.diariaAdd);
      if (x14) h += riga('Tredicesima o quattordicesima', 'base + IVMG', X.lordo);
      var lordo = M.lordo + (x14 ? X.lordo : 0), inps = M.inps + (x14 ? X.inps : 0), lav = fo ? M.lav + (x14 ? X.lav : 0) : 0, irp = M.irpef + (x14 ? X.irpef : 0), add = M.addiz;
      h += riga('<b>Totale competenze</b>', '', lordo, 'tot');
      h += '<tr class="sez"><td colspan="3">Trattenute</td></tr>';
      h += riga('Contributi INPS', (P.inps * 100).toLocaleString('it-IT', { maximumFractionDigits: 2 }) + '%', inps);
      if (fo) h += riga('Fondaereo, contributo del lavoratore', '2%', lav);
      h += riga('IRPEF', '', irp);
      h += riga('Addizionali regionale e comunale', '', add);
      h += riga('<b>Totale trattenute</b>', '', inps + lav + irp + add, 'tot');
      h += riga('<b>Netto in busta</b>', '', lordo - inps - lav - irp - add, 'netto');
      h += '<tr class="sez"><td colspan="3">Imponibili del mese</td></tr>';
      h += riga('Imponibile previdenziale', '', M.prev + (x14 ? X.prev : 0));
      h += riga('Imponibile fiscale', '', M.imp + (x14 ? X.imp : 0));
      h += '</tbody></table>';
      $('s-busta').innerHTML = h;
      var A = b.anno;
      $('s-alordo').textContent = eur(A.lordo); $('s-a50').textContent = eur(A.al50); $('s-aesenti').textContent = eur(A.diarieEsenti);
      $('s-aprev').textContent = eur(A.prev); $('s-aimp').textContent = eur(A.imp); $('s-airpef').textContent = eur(A.irpef + A.addiz); $('s-anetto').textContent = eur(A.netto);
    }
    box.addEventListener('input', upd); box.addEventListener('change', upd); upd();
  }

  // ---------- dati dei calcolatori: sincronizzati fra calcolatori (data-k) e confermabili con la spunta ----------
  // la spunta a destra di un dato lo conferma e lo nasconde nel menu «Dati confermati»; da lì si riapre con «Modifica».
  // Un dato in comune (data-k) confermato si nasconde in tutti i calcolatori.
  function initComuni() {
    var campi = Array.prototype.slice.call(document.querySelectorAll('.calc [data-k]')), sync = false;
    campi.forEach(function (el) {
      ['input', 'change'].forEach(function (tipo) {
        el.addEventListener(tipo, function () {
          if (sync) return; sync = true;
          var k = el.getAttribute('data-k');
          campi.forEach(function (o) {
            if (o === el || o.getAttribute('data-k') !== k || o.value === el.value) return;
            if (o.tagName === 'SELECT' && !Array.prototype.some.call(o.options, function (op) { return op.value === el.value; })) return;
            o.value = el.value; o.dispatchEvent(new Event(tipo, { bubbles: true }));
          });
          sync = false; aggiornaMenu();
        });
      });
    });
    function conf() { var t = leggiStato().conf; return Array.isArray(t) ? t : []; }
    function vals() { var v = leggiStato().vals; return v && typeof v === 'object' ? v : {}; }
    function quando() { var d = leggiStato().quando; return d && typeof d === 'object' ? d : {}; }
    function salvaVal(k, x) { var v = vals(), d = quando(); v[k] = x; d[k] = Date.now(); scriviStato({ vals: v, quando: d }); }
    function chiave(el) { return el.getAttribute('data-k') || el.id; }
    function nome(lab) {
      var s = lab.querySelector('span:not(.ck-row)'), t = (s || lab).cloneNode(true);
      Array.prototype.forEach.call(t.querySelectorAll('button,small,select,input,.ck'), function (x) { x.remove(); });
      return t.textContent.replace(/\s+/g, ' ').trim();
    }
    // si possono salvare (e nascondere) solo i dati che si aggiornano di rado; quelli con cui si fanno le prove (ore, percentuale, rendimenti) restano sempre visibili
    var SALVABILI = ['q', 'anz', 'eta', 'c-inizio', 'c-pensione', 'fondo0', 'acc0', 'c-inps0', 's-gg'];
    var SCADONO = ['anz', 'eta', 'fondo0', 'acc0', 'c-inps0'], ANNO_MS = 365 * 864e5; // dati da ricontrollare dopo un anno
    // nomi brevi e unità per l'elenco «Dati salvati»
    var BREVI = { q: ['Ruolo'], anz: ['Anzianità', ' anni'], eta: ['Età attuale', ' anni'], 'c-inizio': ['Inizio carriera a', ' anni'], 'c-pensione': ['Pensione a', ' anni'],
      fondo0: ['In Fondaereo oggi', ' €'], acc0: ['Risparmi e investimenti oggi', ' €'], 'c-inps0': ['Montante INPS', ' €'], 's-gg': ['Giorni fuori base'] };
    function voceBreve(v) {
      var b = BREVI[v.chiave] || [nome(v.lab)], x = valore(v.campo), u = b[1] || '';
      if (x === '') return b[0] + ': —';
      if (v.campo.tagName !== 'SELECT' && isFinite(+x)) x = (+x).toLocaleString('it-IT', { useGrouping: 'always' });
      return b[0] + ': ' + x + (u === ' anni' && x === '1' ? ' anno' : u);
    }
    function valore(el) { return el.tagName === 'SELECT' ? (el.options[el.selectedIndex] || {}).text || '' : String(el.value); }
    // dati senza i quali il risultato non si calcola: vuoti (o montante INPS a zero) non si possono salvare
    function mancante(k, x) { return k === 'c-inps0' ? !(parseFloat(x) > 0) : k !== 'fondo0' && k !== 'acc0' && String(x == null ? '' : x) === ''; }
    function avvisa(f) {
      f.focus(); if (!f.setCustomValidity) return;
      f.setCustomValidity('Prima va inserito un valore.'); f.reportValidity();
      f.addEventListener('input', function () { f.setCustomValidity(''); }, { once: true }); setTimeout(function () { f.setCustomValidity(''); }, 3000);
    }
    var voci = [];
    Array.prototype.forEach.call(document.querySelectorAll('.calc .calc-in'), function (cin) {
      var labs = Array.prototype.filter.call(cin.querySelectorAll('label'), function (l) { var f = l.querySelector('input,select'); return f && SALVABILI.indexOf(chiave(f)) >= 0; });
      if (!labs.length) return;
      var menu = document.createElement('details'); menu.className = 'ck-menu'; menu.hidden = true;
      menu.innerHTML = '<summary></summary><ul></ul>';
      var tit = cin.querySelector(':scope > .calc-tit'); if (tit) tit.insertAdjacentElement('afterend', menu); else cin.insertBefore(menu, cin.firstChild);
      var head = document.createElement('div'); head.className = 'ck-head'; head.textContent = 'Salva'; menu.insertAdjacentElement('afterend', head);
      var avv = document.createElement('div'); avv.className = 'ck-avviso'; avv.hidden = true;
      avv.innerHTML = '<span></span> <button type="button" class="ck-mod">Sono ancora giusti</button>'; menu.insertAdjacentElement('afterend', avv);
      avv.querySelector('button').addEventListener('click', function () { var d = quando(); (avv.dataset.k || '').split(' ').forEach(function (k) { if (k) d[k] = Date.now(); }); scriviStato({ quando: d }); aggiornaMenu(); });
      labs.forEach(function (l) {
        var f = l.querySelector('input,select'), riga = document.createElement('span'); riga.className = 'ck-row';
        f.parentNode.insertBefore(riga, f); riga.appendChild(f);
        var b = document.createElement('button'); b.type = 'button'; b.className = 'ck'; b.setAttribute('aria-label', 'Salva: ' + nome(l)); b.title = 'Salva questo dato e nascondilo';
        b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
        riga.appendChild(b);
        b.addEventListener('click', function (e) {
          e.preventDefault();
          if (mancante(chiave(f), f.value)) { avvisa(f); return; } // un dato mancante, se nascosto, non si troverebbe più
          b.classList.add('ok'); var k = chiave(f), t = conf(); if (t.indexOf(k) < 0) t.push(k); scriviStato({ conf: t }); salvaVal(k, f.value);
          setTimeout(applica, 350);
        });
        voci.push({ lab: l, campo: f, menu: menu, chiave: chiave(f) });
        f.addEventListener('change', function () { if (conf().indexOf(chiave(f)) >= 0) salvaVal(chiave(f), f.value); });
      });
    });
    function applica() {
      var t = conf();
      voci.forEach(function (v) { var c = t.indexOf(v.chiave) >= 0; v.lab.classList.toggle('k-nasc', c); if (!c) v.lab.querySelector('.ck').classList.remove('ok'); });
      aggiornaMenu();
    }
    function aggiornaMenu() {
      var t = conf();
      Array.prototype.forEach.call(document.querySelectorAll('.ck-menu'), function (m) { // «Salva» solo se resta un dato da salvare
        m.nextElementSibling.nextElementSibling.hidden = !voci.some(function (v) { return v.menu === m && t.indexOf(v.chiave) < 0 && !v.lab.hidden; });
        var d = quando(), vecchi = voci.filter(function (v) { return v.menu === m && t.indexOf(v.chiave) >= 0 && !v.lab.hidden && SCADONO.indexOf(v.chiave) >= 0 && Date.now() - (d[v.chiave] || Date.now()) > ANNO_MS; });
        var avv = m.nextElementSibling; avv.hidden = !vecchi.length; avv.dataset.k = vecchi.map(function (v) { return v.chiave; }).join(' ');
        avv.querySelector('span').textContent = 'Salvati più di un anno fa, da controllare: ' + vecchi.map(function (v) { return BREVI[v.chiave][0].toLowerCase().replace('in fondaereo oggi', 'posizione in Fondaereo').replace('inps', 'INPS'); }).join(', ') + '.';
      });
      Array.prototype.forEach.call(document.querySelectorAll('.ck-menu'), function (m) {
        var mie = voci.filter(function (v) { return v.menu === m && t.indexOf(v.chiave) >= 0 && !v.lab.hidden; });
        m.hidden = !mie.length; if (!mie.length) return;
        m.querySelector('summary').innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></svg> Dati salvati (' + mie.length + ') <span class="ck-apri">' + (m.open ? 'nascondi' : 'mostra e modifica') + '</span>';
        var ul = m.querySelector('ul'); ul.innerHTML = '';
        mie.forEach(function (v) {
          var li = document.createElement('li');
          li.innerHTML = '<span class="ck-v"></span> <button type="button" class="ck-mod">Modifica</button>';
          li.querySelector('.ck-v').textContent = voceBreve(v);
          li.querySelector('button').addEventListener('click', function () {
            scriviStato({ conf: conf().filter(function (k) { return k !== v.chiave; }) }); applica(); v.campo.focus();
          });
          ul.appendChild(li);
        });
      });
    }
    var V = vals(), tC = conf().filter(function (k) { return SALVABILI.indexOf(k) >= 0 && !(k in V && mancante(k, V[k])); });
    if (tC.length !== conf().length) { // salvataggi di una versione precedente o senza valore: tornano visibili
      Object.keys(V).forEach(function (k) { if (tC.indexOf(k) < 0) delete V[k]; }); scriviStato({ conf: tC, vals: V });
    }
    voci.forEach(function (v) {
      if (tC.indexOf(v.chiave) < 0 || V[v.chiave] == null || String(v.campo.value) === String(V[v.chiave])) return;
      if (v.campo.tagName === 'SELECT' && !Array.prototype.some.call(v.campo.options, function (op) { return op.value === String(V[v.chiave]); })) return;
      v.campo.value = V[v.chiave]; v.campo.dispatchEvent(new Event('change', { bubbles: true }));
    });
    var dQ = quando(), nuovi = tC.filter(function (k) { return !dQ[k]; }); // salvataggi senza data: l'anno parte da ora
    if (nuovi.length) { nuovi.forEach(function (k) { dQ[k] = Date.now(); }); scriviStato({ quando: dQ }); }
    applica();
    document.addEventListener('click', function (e) { if (e.target.closest('[role=tab]')) setTimeout(aggiornaMenu, 0); });
    Array.prototype.forEach.call(document.querySelectorAll('.ck-menu'), function (m) { m.addEventListener('toggle', aggiornaMenu); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPiccoli); else initPiccoli();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initStip); else initStip();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initComuni); else initComuni();
})(typeof window !== 'undefined' ? window : globalThis);
