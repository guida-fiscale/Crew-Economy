// Genera la tabella del paragrafo 9.3 con lo stesso motore del calcolatore. Uso: node tab93.js <percorso calc.js>
const C = require(process.argv[2]);
const eur = x => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
const pct = x => Math.round(x * 100) + '%';
const an = k => C.CARRIERE[k].tratti.map(t => Math.round(t[1] * 37) + 1);
const PERC = { 'AV': 'Assistente di volo per tutta la carriera', 'AV-CC': `Capo cabina dal ${an('AV-CC')[1]}° anno`, 'AV-CC-CCS': `Capo cabina dal ${an('AV-CC-CCS')[1]}° anno, capo cabina senior dal ${an('AV-CC-CCS')[2]}°`, 'FO': 'Primo ufficiale per tutta la carriera', 'FO-CPT': `Comandante dal ${an('FO-CPT')[1]}° anno` };
let rows = '', a = [], b = [];
for (const k of Object.keys(C.CARRIERE)) {
  const base = { etaInizio: 25, etaPensione: 62, carriera: k, ore: 60, pctAccantona: 0, rendF: C.DATI.calcolatore.rendimento_fondaereo / 100, rendA: C.DATI.calcolatore.rendimento_alternativi / 100, crescita: C.DATI.calcolatore.crescita_stipendi / 100 };
  const s = C.calcola({ ...base, fondaereo: false }), f = C.calcola({ ...base, fondaereo: true });
  const v = C.uso(f, { vit: 1, pre: 0, ced: 0 });
  a.push(s.tassoINPS); b.push(v.tassoVit);
  rows += `<tr><th>${C.CARRIERE[k].nome}<br><small>${PERC[k]}</small></th><td>${eur(s.pensINPSMese)} / ${eur(s.ultimo.nettoMese)}<br><b>${pct(s.tassoINPS)}</b></td><td>${eur(f.pensINPSMese + v.vitMese)} / ${eur(f.ultimo.nettoMese)}<br><b>${pct(v.tassoVit)}</b></td></tr>`;
}
const r = x => [pct(Math.min(...x)), pct(Math.max(...x))];
console.log(JSON.stringify({
  table: `<div class="tw"><table><thead><tr><th>Carriera</th><th>Solo pensione INPS</th><th>Pensione INPS e 2% in Fondaereo</th></tr></thead><tbody>${rows}</tbody></table></div>`,
  a: r(a), b: r(b)
}));
