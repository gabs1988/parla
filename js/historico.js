/* Histórico de treino — mesmas regras do programa do PC (programa/historico.py).

   Resultados: "certo", "erro", "nao_sei". A segunda chance fica à parte
   (chance_total / chance_acertos): não entra na taxa, não conta para "dominada"
   e não tira a frase das difíceis.
   Dominada: acertou as 2 últimas vezes seguidas.
   Difícil: a última vez não foi acerto, ou acerta menos de 70% das vezes. */

const SEQUENCIA_DOMINADA = 2;
const LIMITE_DIFICIL = 0.7;

const chaveFrase = f => `M${f.modulo}S${f.settimana}L${f.lezione}|${f.it}`;
const chaveLezione = (m, s, l) => `M${m}S${s}L${l}`;

const dois = n => String(n).padStart(2, "0");
function dataLocal(d = new Date()) {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}
function agora() {
  const d = new Date();
  return `${dataLocal(d)}T${dois(d.getHours())}:${dois(d.getMinutes())}:${dois(d.getSeconds())}`;
}

class Historico {
  /** salvar: função chamada com os dados sempre que algo muda. */
  constructor(dados, salvar) {
    this.dados = dados && typeof dados === "object" ? dados : {};
    this.dados.frases ??= {};
    this.dados.rodadas ??= [];
    this.salvarFn = salvar || (() => {});
    this.rodada = null;
  }

  salvar() { this.salvarFn(this.dados); }

  // ---------------------------------------------------------- gravação
  iniciarRodada(frases) {
    const lezioni = [...new Set(frases.map(f => chaveLezione(f.modulo, f.settimana, f.lezione)))].sort();
    this.rodada = { inicio: agora(), fim: null, lezioni, total: 0, acertos: 0, erros: 0, nao_sei: 0,
                    chance_total: 0, chance_acertos: 0 };
  }

  registrar(frase, resultado) {
    const campo = { certo: "acertos", erro: "erros", nao_sei: "nao_sei" }[resultado];
    const k = chaveFrase(frase);
    const reg = this.dados.frases[k] ??= { tentativas: 0, acertos: 0, erros: 0, nao_sei: 0,
                                           sequencia: 0, ultima: null, ultimo: null };
    reg.tentativas += 1;
    reg[campo] += 1;
    reg.sequencia = resultado === "certo" ? reg.sequencia + 1 : 0;
    reg.ultima = agora();
    reg.ultimo = resultado;
    if (this.rodada) { this.rodada.total += 1; this.rodada[campo] += 1; }
    this.salvar();
  }

  registrarChance(frase, certo) {
    const reg = this.dados.frases[chaveFrase(frase)];
    if (!reg) return;
    reg.chance_total = (reg.chance_total || 0) + 1;
    reg.chance_acertos = (reg.chance_acertos || 0) + (certo ? 1 : 0);
    if (this.rodada) { this.rodada.chance_total += 1; this.rodada.chance_acertos += certo ? 1 : 0; }
    this.salvar();
  }

  encerrarRodada() {
    if (this.rodada && this.rodada.total) {
      this.rodada.fim = agora();
      this.dados.rodadas.push(this.rodada);
      this.salvar();
    }
    this.rodada = null;
  }

  limpar() {
    this.dados = { frases: {}, rodadas: [] };
    this.rodada = null;
    this.salvar();
  }

  // ---------------------------------------------------------- consultas
  daFrase(f) { return this.dados.frases[chaveFrase(f)]; }

  dominada(f) { const r = this.daFrase(f); return !!(r && r.sequencia >= SEQUENCIA_DOMINADA); }

  dificil(f) {
    const r = this.daFrase(f);
    if (!r || !r.tentativas) return false;
    return r.ultimo !== "certo" || r.acertos / r.tentativas < LIMITE_DIFICIL;
  }

  dificeis(frases) {
    return frases.filter(f => this.dificil(f)).sort((a, b) => {
      const ra = this.daFrase(a), rb = this.daFrase(b);
      return (ra.acertos / ra.tentativas - rb.acertos / rb.tentativas) || (ra.sequencia - rb.sequencia);
    });
  }

  resumo(frases, chaveLz = null) {
    const s = { total: frases.length, praticadas: 0, dominadas: 0, tentativas: 0, acertos: 0, erros: 0,
                nao_sei: 0, chance_total: 0, chance_acertos: 0, ultima: null, vezes: null };
    for (const f of frases) {
      const r = this.daFrase(f);
      if (!r) continue;
      s.praticadas += 1;
      s.tentativas += r.tentativas;
      s.acertos += r.acertos;
      s.erros += r.erros;
      s.nao_sei += r.nao_sei;
      s.chance_total += r.chance_total || 0;
      s.chance_acertos += r.chance_acertos || 0;
      if (r.sequencia >= SEQUENCIA_DOMINADA) s.dominadas += 1;
      if (r.ultima && (!s.ultima || r.ultima > s.ultima)) s.ultima = r.ultima;
    }
    s.taxa = s.tentativas ? s.acertos / s.tentativas : null;
    if (chaveLz) s.vezes = this.dados.rodadas.filter(rd => rd.lezioni.includes(chaveLz)).length;
    return s;
  }

  hoje() {
    const dia = dataLocal();
    let total = 0, acertos = 0;
    for (const rd of this.dados.rodadas) if (rd.inicio.startsWith(dia)) { total += rd.total; acertos += rd.acertos; }
    if (this.rodada && this.rodada.inicio.startsWith(dia)) { total += this.rodada.total; acertos += this.rodada.acertos; }
    return [total, acertos];
  }

  diasSeguidos() {
    const dias = new Set(this.dados.rodadas.map(rd => rd.inicio.slice(0, 10)));
    if (this.rodada && this.rodada.total) dias.add(this.rodada.inicio.slice(0, 10));
    if (!dias.size) return 0;
    const d = new Date();
    if (!dias.has(dataLocal(d))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (dias.has(dataLocal(d))) { n += 1; d.setDate(d.getDate() - 1); }
    return n;
  }
}

function porcentagens(acertos, erros, naoSei) {
  const total = acertos + erros + naoSei;
  return total ? [acertos / total, erros / total, naoSei / total] : null;
}

function quando(iso) {
  if (!iso) return "nunca";
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  const dia = new Date(a, m - 1, d);
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dias = Math.round((hoje - dia) / 86400000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 30) return `há ${dias} dias`;
  return `${dois(d)}/${dois(m)}/${a}`;
}
