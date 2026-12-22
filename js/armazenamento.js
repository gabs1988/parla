/* Armazenamento interno do app (IndexedDB): frases, histórico e preferências.
   Fica só neste aparelho, dentro do app. */

const Armazenamento = (() => {
  let conexao = null;

  function abrir() {
    if (conexao) return conexao;
    conexao = new Promise((ok, falha) => {
      const req = indexedDB.open("parla", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("kv");
      req.onsuccess = () => ok(req.result);
      req.onerror = () => falha(req.error);
    });
    return conexao;
  }

  async function ler(chave) {
    const db = await abrir();
    return new Promise((ok, falha) => {
      const req = db.transaction("kv").objectStore("kv").get(chave);
      req.onsuccess = () => ok(req.result);
      req.onerror = () => falha(req.error);
    });
  }

  async function gravar(chave, valor) {
    const db = await abrir();
    return new Promise((ok, falha) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(valor, chave);
      tx.oncomplete = () => ok();
      tx.onerror = () => falha(tx.error);
    });
  }

  /** Pede ao navegador para não apagar os dados do app quando faltar espaço. */
  async function pedirPersistencia() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        if (await navigator.storage.persisted()) return true;
        return await navigator.storage.persist();
      }
    } catch (e) { /* sem suporte */ }
    return false;
  }

  return { ler, gravar, pedirPersistencia };
})();
