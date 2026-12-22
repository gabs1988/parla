/* Correção da resposta em italiano — mesmas regras do programa do PC (programa/correcao.py).

   - acentos, apóstrofos, letras e espaços entre palavras contam (rigoroso);
   - maiúscula/minúscula e pontuação (. , ! ? ; : aspas) não derrubam a resposta:
     ela conta como certa, com uma observação do detalhe;
   - espaço sobrando no começo ou no fim é ignorado;
   - o apóstrofo tipográfico do PDF (’) vale o mesmo que o do teclado (');
   - "a/b" aceita "a", "b" ou "a/b";  "zitto(a)" aceita "zitto", "zitta" ou "zitto(a)";
     "zitti(e)" aceita "zitti" ou "zitte";  "stare (da) soli" aceita "stare da soli" ou "stare soli";
   - frases com a mesma tradução em português (e a mesma nota) são todas aceitas.

   A comparação de textos reproduz o difflib.SequenceMatcher do Python (sem "junk"),
   para que o destaque das diferenças e a escolha da resposta mais próxima sejam iguais. */

const Correcao = (() => {
  const APOSTROFOS = { "\u2019": "'", "\u2018": "'", "\u02bc": "'", "\u00b4": "'", "`": "'",
                       "\u201c": '"', "\u201d": '"', "\u00a0": " " };
  const PONTUACAO_TOLERADA = new Set('.,!?;:"«»…¡¿');
  const RE_GENERO = /([\p{L}\p{N}_]+?)([oie])\(([ae])\)/gu;
  const RE_OPCIONAL = / \(([\p{L}\p{N}_]+)\) /gu;
  const LIMITE_PARECIDA = 0.5;  // abaixo disso não destaca letra por letra

  const chars = s => Array.from(s);

  function normalizar(texto) {
    let t = texto.normalize("NFC");
    for (const [a, b] of Object.entries(APOSTROFOS)) t = t.split(a).join(b);
    return t.trim();
  }

  function semAcentos(texto) {
    return texto.normalize("NFD").replace(/\p{Mn}/gu, "");
  }

  function semPontuacao(texto) {
    const t = chars(texto).filter(c => !PONTUACAO_TOLERADA.has(c)).join("");
    return t.replace(/\s+/g, " ").trim();
  }

  // Python str.lower() e JS toLowerCase() coincidem para o alfabeto latino usado aqui.
  const solto = texto => semPontuacao(texto).toLowerCase();

  function respostasAceitas(frase, todas) {
    const base = todas.filter(f => f.pt === frase.pt && (f.nota || "") === (frase.nota || "")).map(f => f.it);
    if (!base.includes(frase.it)) base.unshift(frase.it);
    const aceitas = [];
    for (const it of base) {
      const formas = [it];
      if (it.includes("/")) formas.push(...it.split("/").map(p => p.trim()).filter(Boolean));
      for (const forma of [...formas]) {
        RE_GENERO.lastIndex = 0;
        if (RE_GENERO.test(forma)) {
          formas.push(forma.replace(RE_GENERO, (_, a, b) => a + b));
          formas.push(forma.replace(RE_GENERO, (_, a, b, c) => a + c));
        }
      }
      for (const forma of [...formas]) {
        RE_OPCIONAL.lastIndex = 0;
        if (RE_OPCIONAL.test(forma)) {
          formas.push(forma.replace(RE_OPCIONAL, (_, p) => " " + p + " "));
          formas.push(forma.replace(RE_OPCIONAL, " "));
        }
      }
      for (const f of formas) if (!aceitas.includes(f)) aceitas.push(f);
    }
    return aceitas;
  }

  // ---------------------------------------------------------------- SequenceMatcher
  function blocosIguais(a, b) {
    const la = a.length, lb = b.length;
    const b2j = new Map();
    b.forEach((c, j) => { if (!b2j.has(c)) b2j.set(c, []); b2j.get(c).push(j); });

    function maiorTrecho(alo, ahi, blo, bhi) {
      let besti = alo, bestj = blo, bestsize = 0;
      let j2len = new Map();
      for (let i = alo; i < ahi; i++) {
        const novo = new Map();
        for (const j of b2j.get(a[i]) || []) {
          if (j < blo) continue;
          if (j >= bhi) break;
          const k = (j2len.get(j - 1) || 0) + 1;
          novo.set(j, k);
          if (k > bestsize) { besti = i - k + 1; bestj = j - k + 1; bestsize = k; }
        }
        j2len = novo;
      }
      while (besti > alo && bestj > blo && a[besti - 1] === b[bestj - 1]) { besti--; bestj--; bestsize++; }
      while (besti + bestsize < ahi && bestj + bestsize < bhi && a[besti + bestsize] === b[bestj + bestsize]) bestsize++;
      return [besti, bestj, bestsize];
    }

    const fila = [[0, la, 0, lb]];
    const blocos = [];
    while (fila.length) {
      const [alo, ahi, blo, bhi] = fila.pop();
      const [i, j, k] = maiorTrecho(alo, ahi, blo, bhi);
      if (k) {
        blocos.push([i, j, k]);
        if (alo < i && blo < j) fila.push([alo, i, blo, j]);
        if (i + k < ahi && j + k < bhi) fila.push([i + k, ahi, j + k, bhi]);
      }
    }
    blocos.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
    const juntos = [];
    let [i1, j1, k1] = [0, 0, 0];
    for (const [i2, j2, k2] of blocos) {
      if (i1 + k1 === i2 && j1 + k1 === j2) k1 += k2;
      else { if (k1) juntos.push([i1, j1, k1]); [i1, j1, k1] = [i2, j2, k2]; }
    }
    if (k1) juntos.push([i1, j1, k1]);
    juntos.push([la, lb, 0]);
    return juntos;
  }

  function semelhanca(s1, s2) {
    const a = chars(s1), b = chars(s2);
    const m = blocosIguais(a, b).reduce((t, x) => t + x[2], 0);
    const total = a.length + b.length;
    return total ? (2 * m) / total : 1;
  }

  /** Lista de [tipo, texto_resposta, texto_esperado], tipo em equal/replace/delete/insert. */
  function diferencas(resposta, esperado) {
    const a = chars(resposta), b = chars(esperado);
    const ops = [];
    let i = 0, j = 0;
    for (const [ai, bj, n] of blocosIguais(a, b)) {
      let tag = "";
      if (i < ai && j < bj) tag = "replace";
      else if (i < ai) tag = "delete";
      else if (j < bj) tag = "insert";
      if (tag) ops.push([tag, a.slice(i, ai).join(""), b.slice(j, bj).join("")]);
      i = ai + n; j = bj + n;
      if (n) ops.push(["equal", a.slice(ai, i).join(""), b.slice(bj, j).join("")]);
    }
    return ops;
  }

  // ---------------------------------------------------------------- correção
  function contar(texto) {
    const m = new Map();
    for (const c of chars(texto)) if (PONTUACAO_TOLERADA.has(c)) m.set(c, (m.get(c) || 0) + 1);
    return m;
  }

  function menos(x, y) {  // Counter(x) - Counter(y), na ordem de x
    const saida = [];
    for (const [c, n] of x) for (let k = 0; k < n - (y.get(c) || 0); k++) saida.push(c);
    return saida;
  }

  function observacao(r, alvo) {
    const partes = [];
    if (semPontuacao(r) !== semPontuacao(alvo)) partes.push("maiúscula/minúscula");
    const faltou = menos(contar(alvo), contar(r));
    const sobrou = menos(contar(r), contar(alvo));
    if (faltou.length) partes.push("faltou " + faltou.join(" "));
    if (sobrou.length) partes.push("sobrou " + sobrou.join(" "));
    if (!partes.length) partes.push("pontuação");
    return "Só um detalhe: " + partes.join("; ") + ".";
  }

  /** Devolve {certo, quase, esperado, dica, trechos}. */
  function corrigir(resposta, aceitas) {
    const r = normalizar(resposta);
    const alvos = aceitas.map(a => [a, normalizar(a)]);
    for (const [original, alvo] of alvos)
      if (r === alvo) return { certo: true, quase: false, esperado: original, dica: "", trechos: [], parecida: true };
    for (const [original, alvo] of alvos)
      if (solto(r) === solto(alvo))
        return { certo: true, quase: true, esperado: original, dica: observacao(r, alvo), trechos: diferencas(r, alvo),
                 parecida: true };

    // a mais parecida (empate: a primeira, como o max() do Python)
    let melhor = alvos[0], nota = -1;
    for (const al of alvos) {
      const s = semelhanca(solto(r), solto(al[1]));
      if (s > nota) { nota = s; melhor = al; }
    }
    const [original, alvo] = melhor;
    const rs = solto(r), als = solto(alvo);
    let dica = "";
    if (!r) dica = "Resposta vazia.";
    else if (semAcentos(rs) === semAcentos(als)) dica = "Erro de acento.";
    else if (rs.replaceAll(" ", "") === als.replaceAll(" ", "")) dica = "Erro de espaço (palavras juntas/separadas).";
    else if (rs.replaceAll("'", "").replaceAll(" ", "") === als.replaceAll("'", "").replaceAll(" ", "")) dica = "Erro de apóstrofo.";
    const parecida = semelhanca(r, alvo) >= LIMITE_PARECIDA;
    return { certo: false, quase: false, esperado: original, dica, trechos: diferencas(r, alvo), parecida };
  }

  return { normalizar, respostasAceitas, corrigir, diferencas, semelhanca };
})();
