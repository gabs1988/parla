/* Parla! — app do celular. Telas: início, treino e fim de rodada. */

const ACENTOS = ["à", "è", "é", "ì", "ò", "ù", "È", "'"];
const E = {
  banco: null, todas: [], hist: null,
  prefs: { marcadas: [], ordem: "aleatoria", abertas: null },
  tela: "inicio", rodada: null, respondida: false, atual: null, aceitas: [],
};
const $ = sel => document.querySelector(sel);
const app = () => $("#app");

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const pct = p => `${Math.round(p * 100)}%`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ================================================================ dados
function achatar(banco) {
  const saida = [];
  for (const m of banco?.modulos || [])
    for (const s of m.settimane)
      for (const lz of s.lezioni)
        lz.frasi.forEach((f, i) => saida.push({ ...f, nota: f.nota || "", modulo: m.numero, settimana: s.numero,
                                               titolo: s.titolo, lezione: lz.numero, ordem: i }));
  return saida;
}

const salvarPrefs = () => Armazenamento.gravar("prefs", E.prefs).catch(() => {});
const marcadas = () => new Set(E.prefs.marcadas);
const frasesSelecionadas = () => {
  const m = marcadas();
  return E.todas.filter(f => m.has(chaveLezione(f.modulo, f.settimana, f.lezione)));
};

// ================================================================ avisos
let temporizador = null;
function avisar(texto, acao) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(texto)}</span>` + (acao ? `<button type="button">${esc(acao.rotulo)}</button>` : "");
  if (acao) t.querySelector("button").onclick = () => { t.hidden = true; acao.fazer(); };
  t.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { t.hidden = true; }, acao ? 10000 : 4000);
}

// ================================================================ início
function mostrarInicio() {
  E.tela = "inicio";
  E.rodada = null;
  const geral = E.hist.resumo(E.todas);
  const [hoje] = E.hist.hoje();
  const dias = E.hist.diasSeguidos();
  const nDif = E.hist.dificeis(E.todas).length;

  let corpo;
  if (!E.todas.length) {
    corpo = `
      <section class="cartao boas-vindas">
        <h2>Benvenuto!</h2>
        <p>Para começar, importe o arquivo de frases gerado pelo Parla do computador:
           <b>“Parla - frases para o celular.json”</b>, que fica na sua pasta do OneDrive.</p>
        <label class="botao principal largo">Importar frases<input type="file" id="arq-frases" accept="application/json,.json,text/plain" hidden></label>
        <p class="apagado">As frases ficam guardadas só dentro deste app, neste celular.</p>
      </section>`;
  } else {
    corpo = `
      <section class="cartao rodada">
        <div class="seg" role="group" aria-label="Ordem">
          <button type="button" data-acao="ordem" data-v="aleatoria" class="${E.prefs.ordem === "aleatoria" ? "on" : ""}">Aleatória</button>
          <button type="button" data-acao="ordem" data-v="pdf" class="${E.prefs.ordem === "pdf" ? "on" : ""}">Ordem do PDF</button>
        </div>
        <button type="button" class="botao contorno vermelho largo" data-acao="dificeis" ${nDif ? "" : "disabled"}>Revisar difíceis (${nDif})</button>
        <p class="apagado">Difícil: errou ou não sabia na última vez, ou acerta menos de 70%. Dominada: 2 acertos seguidos.</p>
      </section>
      <div class="marcar">
        <button type="button" class="botao cinza" data-acao="marcar-tudo">✔ Marcar tudo</button>
        <button type="button" class="botao cinza" data-acao="desmarcar-tudo">Desmarcar tudo</button>
      </div>
      ${E.banco.modulos.map(m => `
        <h3 class="modulo">MODULO ${esc(m.numero)}</h3>
        ${m.settimane.map(s => cartaoSettimana(m.numero, s)).join("")}`).join("")}
      ${cartaoGeral(geral)}`;
  }

  app().innerHTML = `
    <div class="faixa"><i></i><i></i><i></i></div>
    <header class="topo">
      <div><h1>Parla<span>!</span></h1><p>Leia em português, escreva em italiano.</p></div>
    </header>
    <div class="indicadores">
      <div><b class="vermelho-t">${dias}</b><span>${dias === 1 ? "dia seguido" : "dias seguidos"}</span></div>
      <div><b>${hoje}</b><span>respostas hoje</span></div>
      <div><b class="verde-t">${geral.dominadas}/${geral.total}</b><span>dominadas</span></div>
    </div>
    ${corpo}
    ${E.todas.length ? cartaoDados() : ""}
    ${E.todas.length ? `<div class="barra-comecar"><button type="button" class="botao principal largo" id="btn-comecar" data-acao="comecar">Começar</button></div>` : ""}`;
  atualizarSelecao();
}

function cartaoSettimana(nm, s) {
  const frasesS = E.todas.filter(f => f.modulo === nm && f.settimana === s.numero);
  const r = E.hist.resumo(frasesS);
  const chave = `${nm}|${s.numero}`;
  const aberta = E.prefs.abertas.includes(chave);
  return `
    <section class="cartao sett" data-sett="${chave}">
      <div class="sett-cab">
        <button type="button" class="seta" data-acao="alternar" data-s="${chave}" aria-expanded="${aberta}" aria-label="Mostrar lições">${aberta ? "▾" : "▸"}</button>
        <label class="caixa"><input type="checkbox" data-sett="${chave}"><span><b>Settimana ${esc(s.numero)}</b>${s.titolo ? ` · ${esc(s.titolo)}` : ""}</span></label>
      </div>
      <div class="sett-info">
        <div class="barra"><i style="width:${r.total ? (100 * r.dominadas) / r.total : 0}%"></i></div>
        <span>${r.dominadas}/${r.total} dominadas</span>
      </div>
      <div class="lezioni" ${aberta ? "" : "hidden"}>
        ${s.lezioni.map(lz => linhaLezione(nm, s.numero, lz)).join("")}
      </div>
    </section>`;
}

function trio(a, e, n) {
  const p = porcentagens(a, e, n);
  if (!p) return "";
  return `<span class="verde-t">✔ ${pct(p[0])}</span> <span class="vermelho-t">✘ ${pct(p[1])}</span> <span class="ambar-t">? ${pct(p[2])}</span>`;
}

function linhaLezione(m, s, lz) {
  const k = chaveLezione(m, s, lz.numero);
  const frases = E.todas.filter(f => f.modulo === m && f.settimana === s && f.lezione === lz.numero);
  const r = E.hist.resumo(frases, k);
  const info = r.tentativas
    ? `${r.vezes}× · ${trio(r.acertos, r.erros, r.nao_sei)} · ${r.dominadas}/${r.total} dominadas · ${quando(r.ultima)}`
    : `<span class="apagado">ainda não treinada</span>`;
  return `
    <div class="lz">
      <label class="caixa"><input type="checkbox" data-lz="${k}"><span>Lezione ${esc(lz.numero)}</span></label>
      <span class="suave">${frases.length} frases</span>
      <div class="lz-info">${info}</div>
      <div class="barra fina"><i style="width:${r.total ? (100 * r.dominadas) / r.total : 0}%"></i></div>
    </div>`;
}

function cartaoGeral(g) {
  const p = porcentagens(g.acertos, g.erros, g.nao_sei) || [null, null, null];
  const v = (n, x) => (x === null ? "—" : `${n} (${pct(x)})`);
  const linhas = [
    ["Frases no banco", g.total, ""], ["Já apareceram para você", g.praticadas, ""], ["Respostas", g.tentativas, ""],
    ["✔ Acertou", v(g.acertos, p[0]), "verde-t"], ["✘ Errou", v(g.erros, p[1]), "vermelho-t"],
    ["? Não sabia", v(g.nao_sei, p[2]), "ambar-t"],
    ["2ª chance / revisão (acertou)", g.chance_total ? `${g.chance_acertos} de ${g.chance_total}` : "—", "ambar-t"],
    ["Rodadas feitas", E.hist.dados.rodadas.length, ""],
  ];
  return `
    <section class="cartao geral">
      <h2>No geral</h2>
      ${linhas.map(([rot, val, cls]) => `<div class="linha ${cls}"><span>${rot}</span><b>${val}</b></div>`).join("")}
    </section>`;
}

function cartaoDados() {
  const quandoImp = E.banco?.gerado_em ? `Frases geradas no PC em ${E.banco.gerado_em.slice(8, 10)}/${E.banco.gerado_em.slice(5, 7)}/${E.banco.gerado_em.slice(0, 4)}` : "";
  return `
    <section class="cartao dados">
      <h2>Frases e histórico</h2>
      <p class="apagado">${esc(quandoImp)} · ${E.todas.length} frases.</p>
      <label class="botao cinza largo">Importar frases (PDF novo)<input type="file" id="arq-frases" accept="application/json,.json,text/plain" hidden></label>
      <div class="dois">
        <button type="button" class="botao cinza" data-acao="backup">Fazer backup</button>
        <label class="botao cinza">Restaurar backup<input type="file" id="arq-backup" accept="application/json,.json,text/plain" hidden></label>
      </div>
      <button type="button" class="link vermelho-t" data-acao="limpar">Limpar histórico…</button>
    </section>`;
}

function atualizarSelecao() {
  const m = marcadas();
  document.querySelectorAll("input[data-lz]").forEach(c => { c.checked = m.has(c.dataset.lz); });
  document.querySelectorAll("input[data-sett]").forEach(c => {
    const [nm, ns] = c.dataset.sett.split("|").map(Number);
    const s = E.banco.modulos.find(x => x.numero === nm).settimane.find(x => x.numero === ns);
    const ks = s.lezioni.map(lz => chaveLezione(nm, ns, lz.numero));
    const n = ks.filter(k => m.has(k)).length;
    c.checked = n === ks.length;
    c.indeterminate = n > 0 && n < ks.length;
  });
  const btn = $("#btn-comecar");
  if (btn) {
    const n = frasesSelecionadas().length;
    btn.textContent = n ? `Começar  (${n} frases)` : "Marque lições para começar";
    btn.disabled = !n;
  }
}

function lezioniDaSettimana(chave) {
  const [nm, ns] = chave.split("|").map(Number);
  const s = E.banco.modulos.find(x => x.numero === nm).settimane.find(x => x.numero === ns);
  return s.lezioni.map(lz => chaveLezione(nm, ns, lz.numero));
}

// ================================================================ treino
// revisao = true: "Repetir para revisar" logo depois de ver as respostas. A rodada inteira
// vale como segunda chance (guardada à parte, sem contar na taxa nem para "dominada").
function comecar(frases, aleatoria, revisao = false) {
  E.hist.encerrarRodada();
  frases = [...frases];
  if (aleatoria) {
    for (let i = frases.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [frases[i], frases[j]] = [frases[j], frases[i]]; }
  } else {
    frases.sort((a, b) => a.modulo - b.modulo || a.settimana - b.settimana || a.lezione - b.lezione || a.ordem - b.ordem);
  }
  E.rodada = { frases, originais: [...frases], pos: 0, acertos: 0, erros: 0, nao_sei: 0, revisar: [],
               aleatoria, revisao, inicioChance: revisao ? 0 : null, chanceTotal: 0, chanceAcertos: 0 };
  E.hist.iniciarRodada(frases);
  if (E.tela === "inicio") history.pushState({ parla: "treino" }, "");
  E.tela = "treino";
  $("#toast").hidden = true;
  montarTreino();
  proxima();
}

function montarTreino() {
  app().innerHTML = `
    <div class="faixa"><i></i><i></i><i></i></div>
    <div class="treino">
      <header class="tb">
        <button type="button" class="x" data-acao="encerrar" aria-label="Encerrar rodada">✕</button>
        <span id="t-local" class="suave"></span>
        <span id="t-placar" class="placar"></span>
      </header>
      <div class="prog"><i id="t-prog"></i></div>
      <main class="cartao pergunta">
        <p id="t-perg" class="perg"></p>
        <h2 id="t-pt"></h2>
        <p class="meta"><span id="t-nota" class="nota" hidden></span><span id="t-hist"></span></p>
        <form id="t-form" autocomplete="off">
          <input id="t-in" type="text" placeholder="Scrivi in italiano…" autocomplete="off" autocorrect="off"
                 autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-label="Sua resposta em italiano">
          <div id="t-res" class="res" hidden></div>
          <div class="acentos">${ACENTOS.map(c => `<button type="button" data-ins="${esc(c)}">${esc(c)}</button>`).join("")}</div>
          <div class="acoes">
            <button type="button" class="botao contorno" id="t-naosei" data-acao="naosei">Não sei</button>
            <button type="submit" class="botao principal" id="t-ok">Conferir</button>
          </div>
        </form>
      </main>
    </div>`;
}

function emSegundaChance() {
  const r = E.rodada;
  return r.inicioChance !== null && r.pos >= r.inicioChance;
}

function placar() {
  const r = E.rodada, total = r.frases.length;
  const feitas = r.pos + (E.respondida ? 1 : 0);
  if (r.revisao) {
    $("#t-placar").innerHTML = `<b>Revisão ${Math.min(r.pos + 1, total)}/${total}</b> <span class="verde-t">✔${r.chanceAcertos}</span> <span class="vermelho-t">✘${r.chanceTotal - r.chanceAcertos}</span>`;
    $("#t-prog").style.width = `${total ? (100 * feitas) / total : 0}%`;
    return;
  }
  const pos = r.inicioChance !== null && r.pos >= r.inicioChance
    ? `2ª chance ${r.pos - r.inicioChance + 1}/${total - r.inicioChance}`
    : `${Math.min(r.pos + 1, total)}/${total}`;
  $("#t-placar").innerHTML = `<b>${pos}</b> <span class="verde-t">✔${r.acertos}</span> <span class="vermelho-t">✘${r.erros}</span> <span class="ambar-t">?${r.nao_sei}</span>`;
  $("#t-prog").style.width = `${total ? (100 * feitas) / total : 0}%`;
}

function proxima() {
  const r = E.rodada;
  if (r.pos >= r.frases.length && r.inicioChance === null) {
    // fim do bloco: as frases de "Não sei" voltam uma vez, embaralhadas
    const chance = r.revisar.filter(([, t]) => t === "nao_sei").map(([f]) => f);
    for (let i = chance.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [chance[i], chance[j]] = [chance[j], chance[i]]; }
    if (chance.length) { r.inicioChance = r.frases.length; r.frases = r.frases.concat(chance); }
  }
  if (r.pos >= r.frases.length) { fim(); return; }

  const f = E.atual = r.frases[r.pos];
  E.aceitas = Correcao.respostasAceitas(f, E.todas);
  E.respondida = false;
  const chance = emSegundaChance();
  const perg = $("#t-perg");
  perg.textContent = !chance ? "COME SI DICE IN ITALIANO?"
    : E.rodada.revisao ? "REVISÃO · não conta na taxa de acerto" : "SECONDA CHANCE · você viu esta resposta há pouco";
  perg.classList.toggle("ambar-t", chance);
  $("#t-local").textContent = `M${f.modulo} · Sett. ${f.settimana} · Lez. ${f.lezione}`;
  $("#t-pt").textContent = f.pt;
  const nota = $("#t-nota");
  nota.hidden = !f.nota;
  nota.textContent = f.nota ? `dica: ${f.nota}` : "";
  const h = E.hist.daFrase(f);
  $("#t-hist").textContent = h
    ? `Já apareceu ${plural(h.tentativas, "vez", "vezes")}: ✔ ${h.acertos}  ✘ ${h.erros}  ? ${h.nao_sei} · última ${quando(h.ultima)}`
      + (h.chance_total ? ` · 2ª chance: ${h.chance_acertos}/${h.chance_total}` : "")
    : "Frase nova para você.";
  const inp = $("#t-in");
  inp.readOnly = false;
  inp.value = "";
  inp.className = "";
  $("#t-res").hidden = true;
  $("#t-res").className = "res";
  $("#t-ok").textContent = "Conferir";
  $("#t-naosei").disabled = false;
  document.querySelector(".acentos").hidden = false;
  placar();
  inp.focus();
  window.scrollTo(0, 0);
}

function acao() {
  if (!E.rodada) return;
  if (E.respondida) { E.rodada.pos += 1; proxima(); }
  else conferir(false);
}

// Só um trecho feito apenas de espaços vira "·" (senão o erro de espaço fica invisível).
const visivel = t => (t.trim() === "" ? t.replaceAll(" ", "·") : t);

function trechosHtml(trechos, lado) {  // lado 1 = resposta, 2 = esperado
  const cls = lado === 1 ? "errado" : "faltou";
  return trechos.map(t => {
    const texto = t[lado];
    if (!texto) return "";
    return t[0] === "equal" ? esc(texto) : `<mark class="${cls}">${esc(visivel(texto))}</mark>`;
  }).join("");
}

function conferir(desistiu) {
  const inp = $("#t-in");
  const resposta = desistiu ? "" : inp.value;
  if (!desistiu && !resposta.trim()) return;  // Enter sem nada digitado não conta
  const res = Correcao.corrigir(resposta, E.aceitas);
  E.respondida = true;
  const r = E.rodada;
  if (emSegundaChance()) {
    // treino de fixação: guardado à parte, sem contar como acerto
    r.chanceTotal += 1;
    if (res.certo) r.chanceAcertos += 1;
    E.hist.registrarChance(E.atual, res.certo);
    // na revisão, o que errar de novo pode ser repetido mais uma vez
    if (r.revisao && !res.certo) r.revisar.push([E.atual, desistiu ? "nao_sei" : "erro"]);
  } else if (res.certo) {
    r.acertos += 1;
    E.hist.registrar(E.atual, "certo");
  } else {
    const resultado = desistiu ? "nao_sei" : "erro";
    r[desistiu ? "nao_sei" : "erros"] += 1;
    r.revisar.push([E.atual, resultado]);
    E.hist.registrar(E.atual, resultado);
  }
  placar();

  let html, tipo;
  if (res.certo) {
    tipo = "ok";
    html = `<p class="titulo">✔ Giusto!</p>`;
    if (res.quase) html += `<p class="ambar-t">${esc(res.dica)}</p>
      <div class="linha"><span class="rot">No PDF</span><span class="frase certa">${trechosHtml(res.trechos, 2)}</span></div>`;
  } else if (desistiu) {
    tipo = "sei";
    html = `<p class="rot">A resposta é:</p><p class="forte">${esc(res.esperado)}</p>`;
  } else {
    tipo = "erro";
    // Resposta muito diferente: destacar letra por letra só polui; mostra as duas inteiras.
    const escrita = res.parecida ? trechosHtml(res.trechos, 1) : esc(resposta.trim());
    const certa = res.parecida ? trechosHtml(res.trechos, 2) : esc(res.esperado);
    html = `<p class="titulo">✘ Non proprio…</p>
            <div class="linha"><span class="rot">Você escreveu</span><span class="frase">${escrita}</span></div>
            <div class="linha"><span class="rot">Correto</span><span class="frase certa">${certa}</span></div>`;
    if (res.dica) html += `<p class="ambar-t">${esc(res.dica)}</p>`;
  }
  const outras = E.aceitas.filter(a => a !== res.esperado);
  if (outras.length) html += `<p><span class="rot">Também vale:</span> ${outras.map(esc).join("  |  ")}</p>`;
  if ("speechSynthesis" in window) html += `<button type="button" class="ouvir" data-acao="ouvir" data-texto="${esc(res.esperado)}">🔊 Ouvir</button>`;

  const caixa = $("#t-res");
  caixa.innerHTML = html;
  caixa.className = `res ${tipo}`;
  caixa.hidden = false;
  inp.className = tipo;
  inp.readOnly = true;
  document.querySelector(".acentos").hidden = true;
  $("#t-ok").textContent = "Próxima →";
  $("#t-naosei").disabled = true;
  inp.focus();
  caixa.scrollIntoView({ block: "nearest" });
}

function falar(texto) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "it-IT";
    const voz = speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith("it"));
    if (voz) u.voice = voz;
    u.rate = 0.95;
    speechSynthesis.speak(u);
  } catch (e) { avisar("Não foi possível falar a frase neste aparelho."); }
}

// ================================================================ fim
function fim() {
  const r = E.rodada;
  if (!r) return;
  E.hist.encerrarRodada();
  E.rodada = null;
  E.respondida = false;
  E.tela = "fim";
  const respondidas = r.acertos + r.erros + r.nao_sei;
  const taxa = respondidas ? r.acertos / respondidas : 0;
  const cor = taxa >= 0.8 ? "verde-t" : taxa >= 0.5 ? "ambar-t" : "vermelho-t";
  const frase = !respondidas ? "Rodada encerrada"
    : taxa >= 0.9 ? "Bravissimo!" : taxa >= 0.7 ? "Bravo!" : taxa >= 0.5 ? "Ci siamo quasi!" : "Forza, si ricomincia!";
  E.ultimaRodada = r;

  const topo = r.revisao
    ? `<h2>${!r.chanceTotal ? "Revisão encerrada" : r.chanceAcertos === r.chanceTotal ? "Bravo, tutto fissato!" : "Revisão feita"}</h2>
      <p class="enorme ambar-t">${r.chanceAcertos}/${r.chanceTotal}</p>
      <p class="suave">acertos na revisão · guardados como seconda chance, sem contar na taxa de acerto</p>`
    : `<h2>${frase}</h2>
      <p class="enorme ${cor}">${respondidas ? pct(taxa) : "—"}</p>
      <p class="suave">de acerto em ${plural(respondidas, "frase", "frases")}</p>
      ${respondidas ? `<p class="trio-fim"><span class="verde-t">✔ ${r.acertos} ${r.acertos === 1 ? "certa" : "certas"}</span>
        <span class="vermelho-t">✘ ${r.erros} ${r.erros === 1 ? "errada" : "erradas"}</span>
        <span class="ambar-t">? ${r.nao_sei} não sabia</span></p>` : ""}
      ${r.chanceTotal ? `<p class="ambar-t">Seconda chance: acertou ${r.chanceAcertos} de ${r.chanceTotal} que você não sabia</p>` : ""}`;

  app().innerHTML = `
    <div class="faixa"><i></i><i></i><i></i></div>
    <main class="cartao fim">
      ${topo}
      ${r.revisar.length ? `
        <h3 class="modulo">PARA REVISAR</h3>
        <ul class="revisar">
          ${r.revisar.map(([f, t]) => `<li><span class="${t === "erro" ? "vermelho-t" : "ambar-t"} marca">${t === "erro" ? "✘ errou" : "? não sabia"}</span>
            <span class="suave">${esc(f.pt)}</span><b>${esc(f.it)}</b></li>`).join("")}
        </ul>` : ""}
      <div class="botoes-fim">
        ${r.revisar.length ? `<button type="button" class="botao vermelho" data-acao="repetir-revisar">Repetir as ${r.revisar.length} para revisar</button>` : ""}
        <button type="button" class="botao contorno" data-acao="repetir">Repetir a rodada</button>
        <button type="button" class="botao cinza" data-acao="voltar">Voltar ao início</button>
      </div>
    </main>`;
  window.scrollTo(0, 0);
}

// ================================================================ arquivos
function lerArquivo(arquivo) {
  return new Promise((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(leitor.result);
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsText(arquivo, "utf-8");
  });
}

async function importarFrases(arquivo) {
  let dados;
  try { dados = JSON.parse(await lerArquivo(arquivo)); } catch (e) { avisar("Esse arquivo não é um arquivo de frases do Parla."); return; }
  if (dados?.formato !== "parla-frases" || !Array.isArray(dados.modulos)) {
    avisar("Esse arquivo não é o “Parla - frases para o celular.json”.");
    return;
  }
  const novas = achatar(dados);
  if (!novas.length) { avisar("O arquivo não tem nenhuma frase."); return; }
  const antes = E.todas.length;
  E.banco = dados;
  E.todas = novas;
  await Armazenamento.gravar("banco", dados);
  // mantém só as lições marcadas que ainda existem
  const existentes = new Set(novas.map(f => chaveLezione(f.modulo, f.settimana, f.lezione)));
  E.prefs.marcadas = E.prefs.marcadas.filter(k => existentes.has(k));
  if (!E.prefs.abertas.length) abrirUltimaSettimana();
  salvarPrefs();
  Armazenamento.pedirPersistencia();
  const sett = dados.modulos.reduce((t, m) => t + m.settimane.length, 0);
  mostrarInicio();
  avisar(antes ? `Frases atualizadas: ${novas.length} frases (${novas.length - antes >= 0 ? "+" : ""}${novas.length - antes}). Histórico mantido.`
               : `Pronto! ${novas.length} frases importadas de ${sett} settimane.`);
}

async function fazerBackup() {
  const dados = { formato: "parla-historico", versao: 1, exportado_em: agora(), historico: E.hist.dados };
  const nome = `parla-backup-${dataLocal()}.json`;
  const blob = new Blob([JSON.stringify(dados)], { type: "application/json" });
  try {
    const arquivo = new File([blob], nome, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: "Backup do Parla" });
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  avisar(`Backup salvo em Downloads: ${nome}`);
}

async function restaurarBackup(arquivo) {
  let dados;
  try { dados = JSON.parse(await lerArquivo(arquivo)); } catch (e) { avisar("Esse arquivo não é um backup do Parla."); return; }
  if (dados?.formato !== "parla-historico" || !dados.historico?.frases) { avisar("Esse arquivo não é um backup do Parla."); return; }
  const n = Object.keys(dados.historico.frases).length;
  if (!confirm(`Restaurar o backup de ${String(dados.exportado_em || "").slice(0, 10)} (${n} frases com histórico)?\n\nO histórico atual será substituído.`)) return;
  const anterior = E.hist.dados;
  E.hist.dados = dados.historico;
  E.hist.dados.rodadas ??= [];
  E.hist.salvar();
  mostrarInicio();
  avisar("Backup restaurado.", { rotulo: "Desfazer", fazer: () => { E.hist.dados = anterior; E.hist.salvar(); mostrarInicio(); } });
}

function limparHistorico() {
  if (!confirm("Apagar todo o histórico de treino?\n\nAcertos, erros, frases dominadas, rodadas e dias seguidos voltam a zero.")) return;
  const anterior = E.hist.dados;
  E.hist.limpar();
  mostrarInicio();
  avisar("Histórico apagado.", { rotulo: "Desfazer", fazer: () => { E.hist.dados = anterior; E.hist.salvar(); mostrarInicio(); } });
}

function abrirUltimaSettimana() {
  const m = E.banco?.modulos?.at(-1);
  const s = m?.settimane?.at(-1);
  E.prefs.abertas = s ? [`${m.numero}|${s.numero}`] : [];
}

// ================================================================ eventos
document.addEventListener("click", ev => {
  const alvo = ev.target.closest("[data-acao]");
  if (!alvo || alvo.disabled) return;
  const a = alvo.dataset.acao;
  if (a === "comecar") { const f = frasesSelecionadas(); if (f.length) comecar(f, E.prefs.ordem === "aleatoria"); }
  else if (a === "dificeis") { const d = E.hist.dificeis(E.todas); if (d.length) comecar(d, true); }
  else if (a === "ordem") {
    E.prefs.ordem = alvo.dataset.v; salvarPrefs();
    document.querySelectorAll('[data-acao="ordem"]').forEach(b => b.classList.toggle("on", b === alvo));
  }
  else if (a === "marcar-tudo") { E.prefs.marcadas = [...new Set(E.todas.map(f => chaveLezione(f.modulo, f.settimana, f.lezione)))]; salvarPrefs(); atualizarSelecao(); }
  else if (a === "desmarcar-tudo") { E.prefs.marcadas = []; salvarPrefs(); atualizarSelecao(); }
  else if (a === "alternar") {
    const k = alvo.dataset.s, ab = new Set(E.prefs.abertas);
    ab.has(k) ? ab.delete(k) : ab.add(k);
    E.prefs.abertas = [...ab]; salvarPrefs();
    const aberta = ab.has(k);
    alvo.textContent = aberta ? "▾" : "▸";
    alvo.setAttribute("aria-expanded", aberta);
    alvo.closest(".sett").querySelector(".lezioni").hidden = !aberta;
  }
  else if (a === "naosei") { if (!E.respondida) conferir(true); }
  else if (a === "encerrar") fim();
  else if (a === "ouvir") falar(alvo.dataset.texto);
  else if (a === "repetir-revisar") comecar(E.ultimaRodada.revisar.map(([f]) => f), true, true);
  else if (a === "repetir") comecar(E.ultimaRodada.originais, E.ultimaRodada.aleatoria, E.ultimaRodada.revisao);
  else if (a === "voltar") history.back();
  else if (a === "backup") fazerBackup();
  else if (a === "limpar") limparHistorico();
});

document.addEventListener("change", ev => {
  const c = ev.target;
  if (c.matches("input[data-lz]")) {
    const m = marcadas();
    c.checked ? m.add(c.dataset.lz) : m.delete(c.dataset.lz);
    E.prefs.marcadas = [...m]; salvarPrefs(); atualizarSelecao();
  } else if (c.matches("input[data-sett]")) {
    const m = marcadas();
    for (const k of lezioniDaSettimana(c.dataset.sett)) c.checked ? m.add(k) : m.delete(k);
    E.prefs.marcadas = [...m]; salvarPrefs(); atualizarSelecao();
  } else if (c.id === "arq-frases" && c.files[0]) importarFrases(c.files[0]);
  else if (c.id === "arq-backup" && c.files[0]) restaurarBackup(c.files[0]);
});

document.addEventListener("submit", ev => {
  if (ev.target.id === "t-form") { ev.preventDefault(); acao(); }
});

// botões de acento: não tiram o foco do campo (o teclado continua aberto)
document.addEventListener("pointerdown", ev => { if (ev.target.closest("[data-ins]")) ev.preventDefault(); });
document.addEventListener("click", ev => {
  const b = ev.target.closest("[data-ins]");
  if (!b || E.respondida) return;
  const inp = $("#t-in");
  const ini = inp.selectionStart ?? inp.value.length, fimSel = inp.selectionEnd ?? inp.value.length;
  inp.setRangeText(b.dataset.ins, ini, fimSel, "end");
  inp.focus();
});

// botão "voltar" do Android: no treino encerra a rodada; no fim volta ao início
addEventListener("popstate", () => {
  if (E.tela === "treino") { fim(); history.pushState({ parla: "fim" }, ""); }
  else if (E.tela === "fim") mostrarInicio();
});

addEventListener("beforeunload", () => E.hist?.encerrarRodada());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && E.hist) E.hist.salvar(); });

// ================================================================ atualização do app
function prepararAtualizacao() {
  if (!("serviceWorker" in navigator)) return;
  let recarregando = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (recarregando) return;
    recarregando = true;
    location.reload();
  });
  navigator.serviceWorker.register("./sw.js").then(reg => {
    const oferecer = sw => {
      const aviso = $("#aviso");
      aviso.hidden = false;
      aviso.querySelector("button").onclick = () => {
        if (E.rodada && !confirm("Atualizar agora encerra a rodada atual. Continuar?")) return;
        E.hist.encerrarRodada();
        sw.postMessage("atualizar");
      };
    };
    if (reg.waiting && navigator.serviceWorker.controller) oferecer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const novo = reg.installing;
      novo?.addEventListener("statechange", () => {
        if (novo.state === "installed" && navigator.serviceWorker.controller) oferecer(novo);
      });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
}

// ================================================================ início do app
(async function iniciar() {
  let banco = null, hist = null, prefs = null;
  try {
    [banco, hist, prefs] = await Promise.all([Armazenamento.ler("banco"), Armazenamento.ler("historico"), Armazenamento.ler("prefs")]);
  } catch (e) {
    avisar("Não consegui abrir o armazenamento do app neste navegador.");
  }
  E.banco = banco || null;
  E.todas = achatar(E.banco);
  E.hist = new Historico(hist, d => Armazenamento.gravar("historico", d).catch(() => avisar("Não consegui salvar o histórico.")));
  if (prefs) Object.assign(E.prefs, prefs);
  if (!Array.isArray(E.prefs.abertas)) abrirUltimaSettimana();
  history.replaceState({ parla: "inicio" }, "");
  mostrarInicio();
  prepararAtualizacao();
  if (E.todas.length) Armazenamento.pedirPersistencia();
})();
