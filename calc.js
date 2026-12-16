/* Calcolatore della pensione – capitolo 9 della guida Crew-Economy.
   Motore e interfaccia. Il motore funziona anche in Node (usato da build.py per la tabella del paragrafo 9.3).
   Tabelle retributive: Accordo integrativo ITA, settembre 2026 (Allegato A), medio raggio per i piloti. */
(function (root) {
  'use strict';

  // ---------- dati: [stipendio base x14, IVMG x14, tariffa IVO di riferimento] per anzianità 0..27 ----------
  var T = {
    FO: {
      base: [912.42,918.36,924.30,930.24,936.19,942.13,971.06,1000.42,1029.35,1058.28,1087.23,1116.16,1145.51,1174.45,1203.40,1232.32,1261.27,1290.61,1319.56,1348.90,1377.84,1406.78,1436.14,1465.07,1494.00,1522.94,1551.87,1580.80],
      ivmg: [2793.63,2820.62,2847.62,2874.62,2901.61,2928.61,3081.19,3204.28,3355.34,3474.90,3624.49,3740.93,3891.56,4004.22,4153.65,4260.67,4408.59,4512.18,4658.24,4755.84,4900.74,4994.86,5138.29,5227.51,5369.02,5458.24,5547.46,5636.88],
      r0: [27.38,27.55,27.70,27.85,28.00,28.16,28.52,28.90,29.27,29.66,30.03,30.50,30.95,31.42,31.88,32.34,32.80,33.27,33.72,34.19,34.66,35.11,35.58,36.04,36.50,36.96,37.43,37.90],
      r: [44.66,44.91,45.16,45.40,45.65,45.90,46.50,47.12,47.72,48.36,48.96,49.72,50.46,51.22,51.98,52.72,53.48,54.24,54.98,55.74,56.50,57.24,58.00,58.76,59.50,60.26,61.02,61.78],
      pilota: true
    },
    CPT: {
      base: [1143.02,1175.23,1207.44,1239.65,1271.86,1304.07,1344.33,1384.60,1424.86,1465.12,1504.99,1545.64,1585.52,1626.16,1666.05,1706.30,1746.18,1786.82,1826.71,1867.34,1907.22,1947.48,1987.75,2028.01,2068.64,2108.90,2149.17,2189.43],
      ivmg: [3902.76,3984.72,4068.40,4153.70,4241.06,4330.12,4556.28,4739.96,4965.63,5163.26,5365.13,5537.95,5758.16,5924.46,6142.56,6302.55,6506.51,6672.26,6886.85,7033.64,7245.44,7388.00,7597.08,7731.88,7861.84,8011.22,8139.40,8269.56],
      r0: [43.00,43.86,44.73,45.59,46.46,47.32,48.31,49.32,50.32,51.31,52.30,53.32,54.33,55.33,56.37,57.37,58.38,59.38,60.41,61.42,62.42,63.43,64.46,65.47,66.47,67.48,68.48,69.49],
      r: [71.83,73.27,74.72,76.16,77.61,79.05,80.71,82.39,84.07,85.72,87.38,89.08,90.76,92.44,94.16,95.84,97.52,99.20,100.92,102.60,104.28,105.96,107.68,109.37,111.04,112.72,114.40,116.08],
      pilota: true
    },
    AV: {
      base: [749.81,771.59,793.25,814.93,836.60,858.27,895.33,931.88,968.08,979.46,990.60,1001.74,1012.68,1023.38,1033.87,1044.28,1054.45,1064.49,1074.35,1084.04,1093.55,1102.87,1111.99,1121.00,1129.80,1138.81,1147.82,1156.82],
      ivmg: [730.64,750.94,771.24,791.56,811.85,832.16,878.03,907.58,951.06,962.80,989.12,995.90,1017.74,1024.09,1046.06,1052.07,1074.21,1079.82,1102.08,1107.63,1130.01,1134.87,1157.39,1161.83,1186.96,1191.42,1195.86,1200.30],
      r: [8.51,8.65,8.79,8.93,9.07,9.21,9.57,9.83,10.10,10.37,10.64,10.76,10.88,11.00,11.12,11.24,11.36,11.48,11.60,11.73,11.85,11.97,12.09,12.21,12.41,12.53,12.65,12.77]
    },
    CC: {
      base: [759.16,781.15,803.13,825.11,847.10,869.08,906.58,943.58,980.28,991.87,1003.30,1014.60,1025.51,1036.53,1047.26,1057.85,1068.26,1078.49,1088.56,1098.57,1108.25,1117.79,1127.12,1136.33,1145.16,1154.70,1164.26,1173.78],
      ivmg: [832.12,853.42,874.74,896.05,917.36,938.67,984.30,1014.07,1058.33,1068.21,1083.80,1100.43,1123.19,1130.51,1153.60,1159.97,1183.12,1188.81,1212.40,1218.10,1241.52,1247.29,1269.58,1273.02,1302.14,1307.90,1313.67,1319.44],
      r: [9.84,9.95,10.06,10.18,10.29,10.40,10.64,10.82,11.00,11.19,11.38,11.49,11.60,11.73,11.84,11.96,12.07,12.18,12.30,12.42,12.53,12.67,12.74,12.82,13.11,13.25,13.39,13.53]
    },
    CCS: {
      base: [768.42,790.71,813.00,835.29,857.58,879.87,917.77,955.19,992.45,1004.28,1015.93,1027.39,1038.33,1049.71,1060.65,1071.40,1082.09,1092.47,1102.74,1113.00,1122.96,1132.68,1142.28,1151.68,1160.50,1170.90,1181.27,1191.63],
      ivmg: [933.88,956.14,978.40,1000.60,1022.92,1045.18,1089.00,1119.67,1161.88,1173.56,1197.70,1205.25,1229.22,1236.63,1260.96,1267.55,1292.06,1298.10,1322.72,1328.50,1353.34,1359.72,1382.07,1384.22,1417.61,1423.40,1429.19,1434.98],
      r: [11.18,11.26,11.34,11.43,11.51,11.59,11.69,11.80,11.90,12.01,12.12,12.23,12.34,12.45,12.56,12.67,12.78,12.89,13.00,13.11,13.22,13.37,13.40,13.43,13.82,13.93,14.04,14.15]
    }
  };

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
  var P = {
    inps: 0.1351, computo: 0.33, massimale: 122295, rivalINPS: 0.01, addiz: 0.025,
    diariaGiorno: 51, giorni: 18, quotaDiarieImponibile: 1 / 6, speseFuoriBase: 500,
    limiteDed: 5300, respGiorno: { CC: 10.50, CCS: 14.00 }, eta90: 90, impCedole: 0.125, impETF: 0.26,
    coefINPS: { 62: 0.04725, 63: 0.04863, 64: 0.05009, 65: 0.05166, 66: 0.05334, 67: 0.05514, 68: 0.05707, 69: 0.05914, 70: 0.06139, 71: 0.06382 },
    // stima dei coefficienti di rendita vitalizia (convenzione Fondaereo-UnipolSAI non disponibile): annuo, per età
    coefVit: { 62: 0.0375, 63: 0.0387, 64: 0.0399, 65: 0.0412, 66: 0.0426, 67: 0.0440 }
  };

  function irpef(x) { var s = [[0, 28000, .23], [28000, 50000, .33], [50000, 1e18, .43]], o = 0; s.forEach(function (a) { o += Math.max(0, Math.min(x, a[1]) - a[0]) * a[2]; }); return o; }
  function detrLav(r) { var b = 0, u = 0; if (r <= 15000) b = 1955; else if (r <= 28000) b = 1910 + 1190 * (28000 - r) / 13000; else if (r <= 50000) b = 1910 * (50000 - r) / 22000; if (r > 20000 && r <= 32000) u = 1000; else if (r > 32000 && r < 40000) u = 1000 * (40000 - r) / 8000; return b + u; }
  function detrPens(r) { if (r <= 8500) return 1955; if (r <= 28000) return 700 + 1255 * (28000 - r) / 19500; if (r <= 50000) return 700 * (50000 - r) / 22000; return 0; }
  function nettoPensione(lordo) { var i = Math.max(0, irpef(lordo) - detrPens(lordo)); return lordo - i - P.addiz * lordo; }

  function ivo(q, anz, ore) {
    var t = T[q], k = Math.min(anz, 27), h = Math.max(0, ore), o = 0, bande;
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

  /* p: { etaInizio, etaPensione, carriera, ore, pctAccantona (0..1), rendF (Fondaereo), rendA (investimenti alternativi), fondaereo (bool) } */
  function calcola(p) {
    var anni = Math.max(1, p.etaPensione - p.etaInizio), tratti = null;
    if (p.passaggi) { // età dei passaggi scelte dall'utente: { linea: 'condotta'|'cabina', eta: [..] }
      var qs = p.passaggi.linea === 'condotta' ? ['FO', 'CPT'] : ['AV', 'CC', 'CCS'];
      tratti = [[qs[0], 0]];
      p.passaggi.eta.forEach(function (e, i) { if (e < p.etaPensione) tratti.push([qs[i + 1], Math.max(0, e - p.etaInizio)]); });
    }
    var pc = percorso(p.carriera, anni, tratti);
    var montINPS = 0, F = 0, A = 0, CF = 0, CA = 0, VOL = 0, RISP = 0, ultimo = null, rF = p.rendF, rA = p.rendA;
    pc.forEach(function (x, y) {
      var t = T[x.q], k = Math.min(x.anz, 27), eta = p.etaInizio + y;
      var fisso = 14 * (t.base[k] + t.ivmg[k]), ivoA = 12 * ivo(x.q, x.anz, p.ore);
      var diarie = 12 * P.diariaGiorno * P.giorni, diarieImp = diarie * P.quotaDiarieImponibile;
      var resp = 12 * P.giorni * (P.respGiorno[x.q] || 0); // indennità giornaliera da responsabile di cabina, imponibile al 50%
      var lordo = fisso + ivoA + diarie + resp;
      var impPrev = 14 * t.base[k] + 0.5 * (14 * t.ivmg[k] + ivoA + resp) + diarieImp;
      var prevCap = Math.min(impPrev, P.massimale), inps = P.inps * prevCap;
      var retTFR = fisso, lav = 0, az = 0;
      if (p.fondaereo) { lav = 0.02 * retTFR; az = (eta >= 50 && y >= 2 ? 0.04 : 0.03) * retTFR; }
      var impIrpef = impPrev - inps - lav + Math.max(0, lav + az - P.limiteDed);
      var irpefN = Math.max(0, irpef(impIrpef) - detrLav(impIrpef)), addiz = P.addiz * impIrpef;
      var netto = lordo - inps - lav - irpefN - addiz - 12 * P.speseFuoriBase;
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
      F = F * (1 + rF) + lav + az + vol; CF += lav + az + vol;
      A = A * (1 + rA) + acc - accF; CA += acc - accF;
      VOL += vol; RISP += risp;
      ultimo = { q: x.q, anz: x.anz, lordoMese: lordo / 12, nettoMese: (netto - acc) / 12, nettoPrimaMese: netto / 12, accMese: acc / 12 };
    });
    var bonus = Math.min(5, Math.floor(anni / 5)), etaCoef = Math.min(71, p.etaPensione + bonus);
    var pensLorda = montINPS * (P.coefINPS[etaCoef] || P.coefINPS[62]);
    var pensNetta = nettoPensione(pensLorda);
    var tFondo = Math.max(0.09, 0.15 - 0.003 * Math.max(0, anni - 15));
    return {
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
    rB = rB == null ? 0.03 : rB; etaFine = etaFine || P.eta90;
    var eta = res.etaPensione, n = Math.max(1, etaFine - eta), cv = P.coefVit[Math.min(67, Math.max(62, eta))];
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

  var API = { T: T, CARRIERE: CARRIERE, PER_RUOLO: PER_RUOLO, P: P, calcola: calcola, uso: uso, opzioniPure: opzioniPure };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.CrewCalc = API;

  // ---------------------------------- interfaccia ----------------------------------
  if (typeof document === 'undefined') return;
  function eur(x) { return Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €'; }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function $(id) { return document.getElementById(id); }
  function init() {
    var box = $('calc9'); if (!box) return;
    var ruolo = $('c-ruolo'), sl = $('c-slider'), h1 = $('c-p1'), h2 = $('c-p2'), toccato = false;
    var QUOTE = { condotta: [0.40], cabina: [0.25, 0.50] };
    var NOMI = { FO: 'Primo ufficiale', CPT: 'Comandante', AV: 'Assistente di volo', CC: 'Capo cabina', CCS: 'Capo cabina senior' };
    var st = { ei: 25, ep: 62, v: [40, 62] }; // età dei passaggi
    function cab() { return ruolo.value === 'cabina'; }
    function limiti(ei, ep) {
      st.ei = ei; st.ep = ep;
      if (!toccato) { var q = QUOTE[ruolo.value]; st.v[0] = Math.round(ei + q[0] * (ep - ei)); st.v[1] = q[1] ? Math.round(ei + q[1] * (ep - ei)) : ep; }
      st.v[0] = Math.max(ei + 1, Math.min(ep, st.v[0])); st.v[1] = Math.max(ei + 1, Math.min(ep, st.v[1]));
      if (!cab()) st.v[1] = ep; else if (st.v[1] < st.v[0]) st.v[1] = st.v[0];
    }
    function pos(e) { return (e - st.ei) / (st.ep - st.ei) * 100; }
    function disegna() {
      var c = cab(), qs = c ? ['AV', 'CC', 'CCS'] : ['FO', 'CPT'], et = c ? [st.ei, st.v[0], st.v[1], st.ep] : [st.ei, st.v[0], st.ep];
      for (var i = 0; i < 3; i++) {
        var seg = $('cs-s' + i);
        if (i >= qs.length) { seg.hidden = true; continue; }
        var a = pos(et[i]), b = pos(et[i + 1]);
        seg.hidden = b - a <= 0; seg.style.left = a + '%'; seg.style.width = (b - a) + '%';
        seg.className = 'cs-seg q-' + qs[i]; seg.textContent = b - a >= 9 ? qs[i] : '';
        seg.title = NOMI[qs[i]];
        seg.style.borderRadius = (a === 0 ? '7px ' : '0 ') + (b >= 100 ? '7px 7px ' : '0 0 ') + (a === 0 ? '7px' : '0');
      }
      h1.style.left = pos(st.v[0]) + '%'; h2.style.left = pos(st.v[1]) + '%'; h2.hidden = !c;
      [h1, h2].forEach(function (h, k) {
        h.setAttribute('aria-valuemin', st.ei + 1); h.setAttribute('aria-valuemax', st.ep); h.setAttribute('aria-valuenow', st.v[k]);
        h.setAttribute('aria-valuetext', st.v[k] >= st.ep ? 'nessun passaggio' : st.v[k] + ' anni');
        h.setAttribute('aria-label', 'Età del passaggio a ' + NOMI[qs[k + 1]]);
      });
      var txt = [];
      for (var k = 0; k < qs.length; k++) { var e = et[k]; if (e < st.ep && (k === 0 || e < et[k + 1] || k === qs.length - 1)) txt.push(NOMI[qs[k]] + ' dai ' + e + ' anni'); }
      $('c-slider-t').textContent = txt.length === 1 ? NOMI[qs[0]] + ' per tutta la carriera' : txt.join(' · ');
    }
    function imposta(k, e) {
      e = Math.max(st.ei + 1, Math.min(st.ep, Math.round(e))); st.v[k] = e; toccato = true;
      if (cab()) { if (k === 0 && st.v[1] < e) st.v[1] = e; if (k === 1 && st.v[0] > e) st.v[0] = e; }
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
      var e = etaDa(ev.clientX), k = cab() && Math.abs(e - st.v[1]) < Math.abs(e - st.v[0]) ? 1 : 0;
      if (cab() && st.v[0] === st.v[1]) k = e > st.v[0] ? 1 : 0;
      imposta(k, e); trascina = k; (k ? h2 : h1).setPointerCapture(ev.pointerId); (k ? h2 : h1).focus();
    });
    function num(id, def) { var x = parseFloat(String($(id).value).replace(',', '.')); return isFinite(x) ? x : def; }
    function upd() {
      var ei = Math.round(num('c-inizio', 25)), ep = Math.round(num('c-pensione', 62));
      ei = Math.max(18, Math.min(50, ei)); ep = Math.max(Math.max(62, ei + 5), Math.min(67, ep));
      limiti(ei, ep); disegna();
      var pass = { linea: ruolo.value, eta: cab() ? [st.v[0], st.v[1]] : [st.v[0]] };
      var p = { etaInizio: ei, etaPensione: ep, carriera: ruolo.value === 'condotta' ? 'FO-CPT' : 'AV-CC-CCS', passaggi: pass, ore: Math.max(30, Math.min(100, num('c-ore', 60))),
        pctAccantona: Math.max(0, Math.min(50, num('c-acc', 10))) / 100, rendF: Math.max(0, Math.min(10, num('c-rendF', 3))) / 100, rendA: Math.max(0, Math.min(10, num('c-rendA', 4))) / 100, fondaereo: $('c-fondo').checked, volFondo: $('c-vol').checked };
      var res = calcola(p), zero = calcola(Object.assign({}, p, { pctAccantona: 0 }));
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
    ruolo.addEventListener('change', function () { toccato = false; upd(); });
    ['c-inizio', 'c-pensione'].forEach(function (id) { $(id).addEventListener('change', function () { toccato = false; }); });
    box.addEventListener('input', upd); box.addEventListener('change', upd);
    ['calc95', 'calc95b'].forEach(function (id) { var b5 = $(id); if (b5) { b5.addEventListener('input', upd); b5.addEventListener('change', upd); } });
    upd();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
