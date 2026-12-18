(function () {
  "use strict";
  var API = (window.MK6_CONFIG || {}).WEBHOOK_URL;
  var KEY = "mk6-admin";
  var CORES = ["#ff6a2b", "#ffb347", "#5aa9ff", "#2ec4d6", "#c18cff", "#2ecc8f"];
  var st = { cred: null, etapas: [], pedidos: [], tipo: "", busca: "", view: "kanban", aberto: null };
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function api(body) {
    var b = Object.assign({}, body, st.cred || {}, { quem: meuNome() });
    return fetch(API, {
      method: "POST", redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(b),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) {
        var e = new Error((j && j.erro) || "Falha na comunicação");
        if (/senha|usuário|tentativas|desligado/i.test(e.message)) e.auth = true;
        throw e;
      }
      return j;
    });
  }
  var NOME = "mk6-nome";
  function meuNome() { try { return localStorage.getItem(NOME) || ""; } catch (e) { return ""; } }

  /* ---------- prazo por etapa (horas: atenção, atrasado) ---------- */
  var PRAZOS = {
    "Novo": [1, 3],
    "Em análise": [24, 48],
    "Em produção": [24, 48],
    "Revisão MK6": [12, 24],
    "Revisão do cliente": [24, 72],
  };
  function prazo(p) {
    var lim = PRAZOS[p.etapa];
    var desde = new Date(p.desde || p.atualizado || p.data);
    if (!lim || isNaN(desde)) return null;
    var h = (Date.now() - desde) / 36e5;
    var nivel = h >= lim[1] ? "atrasado" : h >= lim[0] ? "atencao" : "ok";
    var txt = h < 1 ? Math.max(1, Math.round(h * 60)) + " min" : h < 48 ? Math.floor(h) + " h" : Math.floor(h / 24) + " dias";
    return { horas: h, nivel: nivel, texto: txt, limite: lim };
  }
  function prazoHtml(p) {
    var z = prazo(p);
    if (!z) return "";
    var dica = "Nesta etapa há " + z.texto + " · atenção a partir de " + z.limite[0] + " h, atrasado a partir de " + z.limite[1] + " h";
    return '<span class="sla sla-' + z.nivel + '" title="' + esc(dica) + '">⏱ ' + esc(z.texto) + (z.nivel === "atrasado" ? " · atrasado" : "") + "</span>";
  }
  function precisaCobrar(p) {
    var z = prazo(p);
    return p.etapa === "Revisão do cliente" && z && z.horas >= 24;
  }

  function data(iso, comHora) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    var s = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
    return comHora ? s + " " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : s;
  }
  function relativo(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var min = Math.round((Date.now() - d) / 60000);
    if (min < 60) return "há " + Math.max(1, min) + " min";
    var h = Math.round(min / 60);
    if (h < 24) return "há " + h + " h";
    var dias = Math.round(h / 24);
    return dias < 30 ? "há " + dias + (dias > 1 ? " dias" : " dia") : data(iso);
  }
  function badge(p) {
    if (p.formulario === "Alterações") {
      var urg = /urgente/i.test(p.tipo);
      return '<span class="badge b-alt">Alteração</span>' + (urg ? ' <span class="badge b-urg">Urgente</span>' : "");
    }
    return /institucional/i.test(p.tipo) ? '<span class="badge b-inst">Site institucional</span>' : '<span class="badge b-lp">Landing page</span>';
  }
  function iniciais(n) {
    return String(n).trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0]; }).join("").toUpperCase();
  }
  // Número para o wa.me: "+" ou "00" na frente = internacional como está; 10/11 dígitos = Brasil (55 + DDD).
  function numeroZap(num) {
    var bruto = String(num || "").trim();
    var d = bruto.replace(/\D/g, "");
    if (!d) return "";
    if (/^\+/.test(bruto)) return d;
    if (/^00/.test(d)) return d.slice(2);
    if (d.length === 10 || d.length === 11) return "55" + d.replace(/^0/, "");
    return d;
  }
  function wa(num, texto) {
    var d = numeroZap(num);
    if (!d) return "";
    return "https://wa.me/" + d + (texto ? "?text=" + encodeURIComponent(texto) : "");
  }
  var SITE = new URL("../", location.href).href; // formulários mk6sites (acompanhar / alterações)
  function modeloNome(m) { return String(m).replace(/\s*\(https?:[^)]*\)\s*$/, ""); }

  /* ---------- login ---------- */
  try { $("nome-eq").value = localStorage.getItem(NOME) || ""; } catch (e) {}
  function mostrarLogin(msg) {
    $("app").classList.add("hidden");
    $("login").classList.remove("hidden");
    $("login-msg").textContent = msg || "";
    $("usuario").focus();
  }
  $("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = e.target.querySelector("button");
    btn.disabled = true;
    $("login-msg").textContent = "";
    st.cred = { usuario: $("usuario").value.trim(), senha: $("senha").value };
    try {
      if ($("nome-eq").value.trim()) localStorage.setItem(NOME, $("nome-eq").value.trim());
      localStorage.setItem("mk6-equipe", "1"); // visitas da equipe não contam no relatório das LPs
    } catch (x) {}
    api({ action: "admin_login" }).then(function () {
      sessionStorage.setItem(KEY, JSON.stringify(st.cred));
      $("senha").value = "";
      iniciar();
    }, function (err) {
      st.cred = null;
      $("login-msg").textContent = err.message;
    }).then(function () { btn.disabled = false; });
  });
  $("logout").addEventListener("click", function () {
    sessionStorage.removeItem(KEY);
    st.cred = null;
    fecharDrawer();
    mostrarLogin();
  });

  function iniciar() {
    $("login").classList.add("hidden");
    $("app").classList.remove("hidden");
    carregar();
  }

  /* ---------- dados ---------- */
  var carregando = null;
  function carregar(silencioso) {
    if (carregando) return carregando;
    if (!silencioso) $("sync").textContent = "Carregando...";
    $("sync").classList.remove("err");
    var antes = st.pedidos.length ? st.pedidos.reduce(function (m, p) { m[p.protocolo] = p.etapa; return m; }, {}) : null;
    carregando = api({ action: "admin_list" }).then(function (j) {
      carregando = null;
      st.etapas = j.etapas;
      st.pedidos = j.pedidos;
      var novos = antes ? j.pedidos.filter(function (p) { return !(p.protocolo in antes); }) : [];
      var mudaram = antes ? j.pedidos.filter(function (p) { return p.protocolo in antes && antes[p.protocolo] !== p.etapa; }) : [];
      $("sync").textContent = "Atualizado " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) +
        (auto.ligado ? " · auto" : "");
      render();
      novos.concat(mudaram).forEach(function (p) {
        var el = document.querySelector('.card[data-linha="' + p.linha + '"]');
        if (el) el.classList.add("novo");
      });
      if (novos.length) toast(novos.length === 1 ? "Novo pedido: " + novos[0].empresa : novos.length + " pedidos novos");
      else if (mudaram.length && silencioso) toast(mudaram.length === 1 ? mudaram[0].empresa + " → " + mudaram[0].etapa : mudaram.length + " pedidos mudaram de etapa");
    }, function (err) { carregando = null; erroGeral(err); });
    return carregando;
  }
  function erroGeral(err) {
    if (err.auth) { sessionStorage.removeItem(KEY); mostrarLogin(err.message); return; }
    $("sync").textContent = "Erro: " + err.message;
    $("sync").classList.add("err");
  }
  $("refresh").addEventListener("click", function () { carregar(false); });

  var toastT;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.add("hidden"); }, 5000);
  }

  /* ---------- atualização automática ---------- */
  var AUTO = "mk6-admin-auto";
  var auto = { ligado: false, seg: 60, timer: null };
  try {
    var salvo = JSON.parse(localStorage.getItem(AUTO) || "null");
    if (salvo) { auto.ligado = !!salvo.ligado; auto.seg = +salvo.seg || 60; }
    else auto.ligado = true; // padrão: ligado, a cada 1 min
  } catch (e) { auto.ligado = true; }
  $("auto").checked = auto.ligado;
  $("auto-int").value = String(auto.seg);

  function ocupado() {
    // não atualiza no meio de um arraste, com a aba escondida ou editando o pedido aberto
    if (document.hidden || document.querySelector(".card.dragging")) return true;
    var a = document.activeElement;
    return !!(a && $("drawer").contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName));
  }
  function agendar() {
    clearInterval(auto.timer);
    auto.timer = null;
    document.querySelector(".auto").classList.toggle("on", auto.ligado);
    try { localStorage.setItem(AUTO, JSON.stringify({ ligado: auto.ligado, seg: auto.seg })); } catch (e) {}
    if (!auto.ligado) return;
    auto.timer = setInterval(function () {
      if (st.cred && !ocupado()) carregar(true);
    }, auto.seg * 1000);
  }
  $("auto").addEventListener("change", function () { auto.ligado = this.checked; agendar(); if (auto.ligado && st.cred) carregar(true); });
  $("auto-int").addEventListener("change", function () { auto.seg = +this.value; if (!auto.ligado) { auto.ligado = true; $("auto").checked = true; } agendar(); });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && auto.ligado && st.cred) carregar(true);
  });
  agendar();

  function filtrados() {
    var q = st.busca.toLowerCase();
    return st.pedidos.filter(function (p) {
      if (st.tipo && p.formulario !== st.tipo) return false;
      if (!q) return true;
      return [p.protocolo, p.empresa, p.nome, p.whatsapp, p.email, p.modelo, p.responsavel, p.tipo]
        .join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }

  /* ---------- render ---------- */
  function render() {
    renderStats();
    var lista = filtrados();
    $("vazio").classList.toggle("hidden", lista.length > 0 || st.view === "kanban");
    $("kanban").classList.toggle("hidden", st.view !== "kanban");
    $("lista").classList.toggle("hidden", st.view !== "lista");
    if (st.view === "kanban") renderKanban(lista); else renderLista(lista);
  }

  function renderStats() {
    var P = st.pedidos;
    var c = function (f) { return P.filter(f).length; };
    var semana = Date.now() - 7 * 864e5;
    var cards = [
      ["Pedidos", P.length, ""],
      ["Novos", c(function (p) { return p.etapa === st.etapas[0]; }), ""],
      ["Em andamento", c(function (p) { return p.etapa !== st.etapas[0] && p.etapa !== st.etapas[st.etapas.length - 1]; }), ""],
      ["Urgentes abertos", c(function (p) { return /urgente/i.test(p.tipo) && p.etapa !== st.etapas[st.etapas.length - 1]; }), "hot"],
      ["Atrasados", c(function (p) { var z = prazo(p); return z && z.nivel === "atrasado"; }), "hot"],
      ["Cobrar cliente", c(precisaCobrar), ""],
      ["Últimos 7 dias", c(function (p) { return new Date(p.data) > semana; }), ""],
    ];
    $("stats").innerHTML = cards.map(function (x) {
      return '<div class="stat ' + x[2] + '"><b>' + x[1] + "</b><span>" + x[0] + "</span></div>";
    }).join("");
  }

  function cardHtml(p) {
    var opts = st.etapas.map(function (e) {
      return "<option" + (e === p.etapa ? " selected" : "") + ">" + esc(e) + "</option>";
    }).join("");
    var z = prazo(p);
    return '<article class="card' + (z && z.nivel !== "ok" ? " card-" + z.nivel : "") + '" draggable="true" data-linha="' + p.linha + '">' +
      '<div class="card-top"><span>' + badge(p) + '</span><small class="muted">' + esc(relativo(p.data)) + "</small></div>" +
      "<h3>" + esc(p.empresa) + "</h3>" +
      '<p class="who">' + esc(p.nome) + " · " + esc(p.protocolo) + "</p>" +
      (z || precisaCobrar(p) ? '<div class="sla-linha">' + prazoHtml(p) + (precisaCobrar(p) ? '<span class="sla sla-cobrar">💬 Cobrar cliente</span>' : "") + "</div>" : "") +
      '<div class="meta">' +
        (p.modelo ? "<span>🎨 " + esc(p.formulario === "Alterações" ? p.modelo.replace(/^https?:\/\//, "") : modeloNome(p.modelo)) + "</span>" : "") +
        "<span>📎 " + p.arquivos + (p.arquivos === 1 ? " arquivo" : " arquivos") + "</span>" +
        (p.responsavel ? '<span class="resp"><i class="av">' + esc(iniciais(p.responsavel)) + "</i>" + esc(p.responsavel) + "</span>" : "") +
      "</div>" +
      '<div class="card-links">' +
      (p.pasta ? '<a class="folder" href="' + esc(p.pasta) + '" target="_blank" rel="noopener">📁 Pasta no Drive ↗</a>' : "") +
      (p.previa ? '<a class="folder previa" href="' + esc(p.previa) + '" target="_blank" rel="noopener">👁 Ver prévia ↗</a>' : "") +
      "</div>" +
      '<select aria-label="Mover para etapa">' + opts + "</select>" +
      "</article>";
  }

  function renderKanban(lista) {
    var root = $("kanban");
    root.innerHTML = st.etapas.map(function (e, i) {
      var itens = lista.filter(function (p) { return p.etapa === e; });
      return '<section class="col" data-etapa="' + esc(e) + '">' +
        '<div class="col-head"><strong><i class="dot" style="background:' + CORES[i % CORES.length] + '"></i>' + esc(e) +
        '</strong><span class="n">' + itens.length + "</span></div>" +
        '<div class="col-body">' + itens.map(cardHtml).join("") + "</div></section>";
    }).join("");

    root.querySelectorAll(".card").forEach(function (el) {
      var p = porLinha(el.dataset.linha);
      el.addEventListener("click", function (e) {
        if (e.target.closest("a,select")) return;
        abrir(p);
      });
      el.addEventListener("dragstart", function (e) {
        el.classList.add("dragging");
        e.dataTransfer.setData("text/plain", el.dataset.linha);
        e.dataTransfer.effectAllowed = "move";
      });
      el.addEventListener("dragend", function () { el.classList.remove("dragging"); });
      el.querySelector("select").addEventListener("change", function (e) { mover(p, e.target.value); });
    });
    root.querySelectorAll(".col").forEach(function (col) {
      var body = col.querySelector(".col-body");
      col.addEventListener("dragover", function (e) { e.preventDefault(); body.classList.add("over"); });
      col.addEventListener("dragleave", function (e) { if (!col.contains(e.relatedTarget)) body.classList.remove("over"); });
      col.addEventListener("drop", function (e) {
        e.preventDefault();
        body.classList.remove("over");
        var p = porLinha(e.dataTransfer.getData("text/plain"));
        if (p && p.etapa !== col.dataset.etapa) mover(p, col.dataset.etapa);
      });
    });
  }

  function renderLista(lista) {
    var idx = function (e) { return st.etapas.indexOf(e); };
    $("lista").innerHTML = lista.length ? '<table><thead><tr>' +
      "<th>Recebido</th><th>Cliente</th><th>Tipo</th><th>Modelo / página</th><th>Etapa</th><th>Na etapa</th><th>Responsável</th><th>Arquivos</th><th>Pasta no Drive</th><th>Prévia</th>" +
      "</tr></thead><tbody>" + lista.map(function (p) {
        return '<tr data-linha="' + p.linha + '">' +
          "<td>" + esc(data(p.data, true)) + "<small>" + esc(p.protocolo) + "</small></td>" +
          "<td><strong>" + esc(p.empresa) + "</strong><small>" + esc(p.nome) + " · " + esc(p.whatsapp) + "</small></td>" +
          "<td>" + badge(p) + "</td>" +
          "<td>" + esc(p.formulario === "Alterações" ? p.modelo : modeloNome(p.modelo)) + "</td>" +
          '<td><span class="etapa-pill"><i style="background:' + CORES[idx(p.etapa) % CORES.length] + '"></i>' + esc(p.etapa) + "</span></td>" +
          "<td>" + (prazoHtml(p) || "—") + "</td>" +
          "<td>" + esc(p.responsavel || "—") + "</td>" +
          "<td>" + p.arquivos + "</td>" +
          "<td>" + (p.pasta ? '<a href="' + esc(p.pasta) + '" target="_blank" rel="noopener">📁 Abrir pasta ↗</a>' : "—") + "</td>" +
          "<td>" + (p.previa ? '<a href="' + esc(p.previa) + '" target="_blank" rel="noopener">👁 Ver ↗</a>' : "—") + "</td>" +
          "</tr>";
      }).join("") + "</tbody></table>" : "";
    $("lista").querySelectorAll("tbody tr").forEach(function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target.closest("a")) return;
        abrir(porLinha(tr.dataset.linha));
      });
    });
  }

  function porLinha(l) {
    l = Number(l);
    for (var i = 0; i < st.pedidos.length; i++) if (st.pedidos[i].linha === l) return st.pedidos[i];
    return null;
  }

  function salvar(p, campos) {
    return api(Object.assign({ action: "admin_update", linha: p.linha, protocolo: p.protocolo }, campos))
      .then(function (j) { Object.assign(p, j.pedido); return p; });
  }
  function mover(p, etapa) {
    var antes = p.etapa;
    p.etapa = etapa;
    render();
    var el = document.querySelector('.card[data-linha="' + p.linha + '"]');
    if (el) el.classList.add("saving");
    salvar(p, { etapa: etapa }).then(render, function (err) {
      p.etapa = antes;
      render();
      if (err.auth) return erroGeral(err);
      alert("Não foi possível mover: " + err.message);
    });
  }

  /* ---------- filtros ---------- */
  $("busca").addEventListener("input", function (e) { st.busca = e.target.value; render(); });
  function seg(id, key) {
    $(id).querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        $(id).querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
        st[key] = b.dataset.v;
        render();
      });
    });
  }
  seg("f-tipo", "tipo");
  seg("f-view", "view");

  /* ---------- detalhe ---------- */
  function fecharDrawer() {
    $("drawer").classList.add("hidden");
    $("drawer-bg").classList.add("hidden");
    st.aberto = null;
  }
  $("d-close").addEventListener("click", fecharDrawer);
  $("drawer-bg").addEventListener("click", fecharDrawer);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fecharDrawer(); });

  // Converte o resumo (mesmo texto enviado no WhatsApp) em seções organizadas.
  function resumoHtml(txt) {
    var linhas = String(txt || "").split("\n").slice(2);
    var html = "", kv = [], alt = null;
    function flushKv() {
      if (kv.length) html += '<dl class="kv">' + kv.join("") + "</dl>";
      kv = [];
    }
    function flushAlt() {
      if (alt) html += '<div class="alt-item">' + alt + "</div>";
      alt = null;
    }
    linhas.forEach(function (l) {
      l = l.trim();
      if (!l) return;
      var h = l.match(/^\*— (.+) —\*$/);
      var k = l.match(/^\*([^*]+):\*\s*(.*)$/);
      var item = l.match(/^\*(\d+\. .+)\*$/);
      if (h) { flushKv(); flushAlt(); html += "<h4>" + esc(h[1]) + "</h4>"; }
      else if (item) { flushKv(); flushAlt(); alt = "<strong>" + esc(item[1]) + "</strong>"; }
      else if (alt !== null) { alt += "<div>" + esc(l) + "</div>"; }
      else if (k) { kv.push("<dt>" + esc(k[1]) + "</dt><dd>" + linkify(k[2]) + "</dd>"); }
      else { kv.push('<dt></dt><dd>' + linkify(l) + "</dd>"); }
    });
    flushKv(); flushAlt();
    return html;
  }
  function linkify(s) {
    return esc(s).replace(/https?:\/\/[^\s)<;]+/g, function (u) {
      return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>";
    });
  }
  function tamanho(b) {
    return b > 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
  }

  function abrir(p) {
    if (!p) return;
    st.aberto = p;
    $("d-proto").textContent = p.protocolo + " · " + p.formulario;
    $("d-title").textContent = p.empresa;
    $("d-sub").textContent = p.nome + " · recebido " + data(p.data, true);
    $("drawer").classList.remove("hidden");
    $("drawer-bg").classList.remove("hidden");

    var w = wa(p.whatsapp);
    var topo =
      (p.pasta ? '<a class="folder-box" href="' + esc(p.pasta) + '" target="_blank" rel="noopener">' +
        '<span class="ic">📁</span><div><strong>Pasta do pedido no Google Drive ↗</strong>' +
        "<span>" + esc(p.pasta) + "</span></div></a>" : "") +
      (p.previa ? '<a class="folder-box previa-box" href="' + esc(p.previa) + '" target="_blank" rel="noopener">' +
        '<span class="ic">👁</span><div><strong>Prévia do projeto ↗</strong>' +
        "<span>" + esc(p.previa) + "</span></div></a>" : "") +
      '<div class="d-links">' +
        (w ? '<a class="btn btn-ghost" href="' + w + '" target="_blank" rel="noopener">WhatsApp do cliente</a>' : "") +
        (p.email ? '<a class="btn btn-ghost" href="mailto:' + esc(p.email) + '">E-mail</a>' : "") +
        (lpDoPedido(p) ? '<button class="btn btn-ghost" type="button" id="rel-btn">📊 Relatório da LP</button>' : "") +
        '<span id="d-doc"></span>' +
      "</div>";
    var editar = '<div class="box"><h4>Andamento</h4><div class="edit-grid">' +
      '<div><label for="e-etapa">Etapa</label><select id="e-etapa">' + st.etapas.map(function (e) {
        return "<option" + (e === p.etapa ? " selected" : "") + ">" + esc(e) + "</option>";
      }).join("") + "</select></div>" +
      '<div><label for="e-resp">Responsável</label><input id="e-resp" type="text" value="' + esc(p.responsavel) + '" placeholder="Quem está cuidando"></div>' +
      '<div class="full"><label for="e-previa">Link da prévia</label><input id="e-previa" type="url" value="' + esc(p.previa) + '" placeholder="https://mk6-corporation.github.io/..."></div>' +
      '<div class="full"><label for="e-notas">Notas internas</label><textarea id="e-notas" placeholder="Próximos passos, combinados com o cliente...">' + esc(p.notas) + "</textarea></div>" +
      '<div class="full actions"><button class="btn btn-primary sm" id="e-save" type="button">Salvar</button><span id="e-msg" class="saved"></span>' +
      (p.atualizado ? '<small class="hint">Última alteração ' + esc(data(p.atualizado, true)) + "</small>" : "") + "</div>" +
      "</div></div>";
    var excluir = '<div class="box box-perigo" id="del-box"><h4>Excluir chamado</h4>' +
      '<p>Remove o chamado do painel e da planilha e manda a pasta dele para a lixeira do Google Drive ' +
      '(dá para restaurar por 30 dias em Drive › Lixeira).</p>' +
      '<div class="actions" id="del-passo1"><button class="btn btn-perigo sm" id="del-btn" type="button">Excluir chamado</button></div>' +
      '<div class="del-confirma hidden" id="del-passo2">' +
        '<label for="del-proto">Para confirmar, digite o protocolo <b>' + esc(p.protocolo) + '</b></label>' +
        '<input id="del-proto" type="text" autocomplete="off" spellcheck="false">' +
        '<div class="actions"><button class="btn btn-perigo sm" id="del-ok" type="button" disabled>Excluir definitivamente</button>' +
        '<button class="btn btn-ghost sm" id="del-cancel" type="button">Cancelar</button><span id="del-msg" class="msg"></span></div>' +
      "</div></div>";
    var enviar = "";
    if (p.previa) {
      var cod = encodeURIComponent(p.protocolo);
      var primeiro = String(p.nome || "").trim().split(/\s+/)[0] || "tudo bem";
      var alt = p.formulario === "Alterações";
      var msgPadrao = "Olá, " + primeiro + "! Aqui é da MK6. " +
        (alt ? "As alterações que você pediu estão prontas para conferir:" : "A prévia da sua página " + (p.empresa || "") + " está pronta:") +
        "\n" + p.previa +
        "\n\nGostou? Aprove por aqui: " + SITE + "acompanhar.html?codigo=" + cod +
        "\nQuer mudar algo? Peça os ajustes por aqui (seus dados já vêm preenchidos): " + SITE + "refatoracao.html?codigo=" + cod +
        "\n\nCódigo do pedido: " + p.protocolo;
      var concluido = p.etapa === st.etapas[st.etapas.length - 1];
      enviar = '<div class="box box-enviar"><h4>Enviar prévia ao cliente</h4>' +
        "<p>Abre o WhatsApp do cliente com a mensagem pronta (dá para editar abaixo) e move o cartão para <b>Revisão do cliente</b>. " +
        "O cliente aprova ou pede ajustes pelos links da mensagem.</p>" +
        '<div class="chk" id="chk"><p class="loading">Conferindo a prévia...</p></div>' +
        '<textarea id="env-txt" rows="8">' + esc(msgPadrao) + "</textarea>" +
        '<div class="actions">' +
          (numeroZap(p.whatsapp) ? '<button class="btn btn-primary sm" id="env-zap" type="button">Enviar pelo WhatsApp</button>' : "") +
          (p.email ? '<button class="btn btn-ghost sm" id="env-email" type="button">Enviar por e-mail</button>' : "") +
          (!concluido ? '<button class="btn btn-ghost sm" id="env-aprovar" type="button">Marcar como aprovado</button>' : "") +
          '<span id="env-msg" class="saved"></span>' +
        "</div>" +
        (numeroZap(p.whatsapp) ? '<small class="hint">WhatsApp: +' + esc(numeroZap(p.whatsapp)) + "</small>" : "") +
        "</div>";
    }
    var cobrar = "";
    if (precisaCobrar(p) && numeroZap(p.whatsapp)) {
      var primeiroC = String(p.nome || "").trim().split(/\s+/)[0] || "tudo bem";
      var msgCobrar = "Olá, " + primeiroC + "! Aqui é da MK6. Conseguiu ver a prévia" + (p.empresa ? " da " + p.empresa : "") + "?\n" + p.previa +
        "\n\nSe estiver tudo certo, é só aprovar por aqui: " + SITE + "acompanhar.html?codigo=" + encodeURIComponent(p.protocolo) +
        "\nSe quiser mudar algo, peça os ajustes por aqui: " + SITE + "refatoracao.html?codigo=" + encodeURIComponent(p.protocolo) +
        "\n\nQualquer dúvida, estou à disposição.";
      cobrar = '<div class="box box-cobrar"><h4>Cobrar cliente</h4>' +
        "<p>A prévia está com o cliente há " + esc(prazo(p).texto) + " sem resposta. A mensagem abaixo abre no WhatsApp dele.</p>" +
        '<textarea id="cob-txt" rows="6">' + esc(msgCobrar) + "</textarea>" +
        '<div class="actions"><button class="btn btn-primary sm" id="cob-zap" type="button">Cobrar pelo WhatsApp</button><span id="cob-msg" class="saved"></span></div></div>';
    }
    var hist = '<div class="box"><h4>Histórico</h4><div id="hist"><p class="loading">Carregando...</p></div></div>';
    $("d-body").innerHTML = topo + cobrar + enviar + editar + hist + '<div id="d-det"><p class="loading">Carregando respostas e arquivos...</p></div>' + excluir;

    function aRevisaoDoCliente() {
      var alvo = st.etapas[4];
      if (!alvo || p.etapa === alvo || p.etapa === st.etapas[st.etapas.length - 1]) return Promise.resolve();
      return salvar(p, { etapa: alvo }).then(function () { render(); if ($("e-etapa")) $("e-etapa").value = p.etapa; });
    }
    if ($("rel-btn")) $("rel-btn").addEventListener("click", function () { abrirRelatorio(lpDoPedido(p), this); });
    if ($("cob-zap")) $("cob-zap").addEventListener("click", function () {
      window.open(wa(p.whatsapp, $("cob-txt").value), "_blank", "noopener");
      registrar(p, "Cliente cobrado pelo WhatsApp", "há " + prazo(p).texto + " em Revisão do cliente");
      $("cob-msg").textContent = "WhatsApp aberto · registrado no histórico";
    });
    if ($("env-zap")) $("env-zap").addEventListener("click", function () {
      var ok = conferirAntes();
      if (!ok) return;
      window.open(wa(p.whatsapp, $("env-txt").value), "_blank", "noopener");
      registrar(p, "Prévia enviada pelo WhatsApp", ok);
      $("env-msg").textContent = "";
      aRevisaoDoCliente().then(function () { $("env-msg").textContent = "WhatsApp aberto · cartão em Revisão do cliente"; },
        function (err) { if (err.auth) return erroGeral(err); $("env-msg").textContent = "Não moveu o cartão: " + err.message; });
    });
    if ($("env-email")) $("env-email").addEventListener("click", function () {
      var btn = this;
      var ok = conferirAntes();
      if (!ok) return;
      btn.disabled = true;
      $("env-msg").textContent = "Enviando...";
      api({ action: "admin_email", linha: p.linha, protocolo: p.protocolo, checklist: ok }).then(function (j) {
        $("env-msg").textContent = "E-mail enviado para " + j.email;
        if (p.etapa !== st.etapas[st.etapas.length - 1]) { p.etapa = st.etapas[4]; render(); if ($("e-etapa")) $("e-etapa").value = p.etapa; }
      }, function (err) {
        if (err.auth) return erroGeral(err);
        $("env-msg").textContent = /inválida/.test(err.message)
          ? "Implante a nova versão do Code.gs para enviar e-mail."
          : "Não enviou: " + err.message;
      }).then(function () { btn.disabled = false; });
    });
    if ($("env-aprovar")) $("env-aprovar").addEventListener("click", function () {
      var btn = this;
      var alt = p.formulario === "Alterações" && /-previa\/?$/.test(p.previa);
      if (!confirm("Marcar " + p.protocolo + " como aprovado e concluído?" + (alt ? "\n\nA prévia das alterações vai para o site no ar." : ""))) return;
      btn.disabled = true;
      api({ action: "admin_aprovar", linha: p.linha, protocolo: p.protocolo }).then(function (j) {
        toast("Pedido " + p.protocolo + " aprovado" + (j.aplicando ? " · aplicando no site (alguns minutos)" : ""));
        carregar(true);
        fecharDrawer();
      }, function (err) {
        if (err.auth) return erroGeral(err);
        btn.disabled = false;
        $("env-msg").textContent = /inválida/.test(err.message) ? "Implante a nova versão do Code.gs." : "Não aprovou: " + err.message;
      });
    });

    $("del-btn").addEventListener("click", function () {
      $("del-passo1").classList.add("hidden");
      $("del-passo2").classList.remove("hidden");
      $("del-proto").focus();
    });
    $("del-cancel").addEventListener("click", function () {
      $("del-passo2").classList.add("hidden");
      $("del-passo1").classList.remove("hidden");
      $("del-proto").value = "";
      $("del-ok").disabled = true;
    });
    $("del-proto").addEventListener("input", function () {
      $("del-ok").disabled = this.value.trim().toUpperCase() !== p.protocolo.toUpperCase();
    });
    $("del-ok").addEventListener("click", function () {
      var btn = this;
      btn.disabled = true;
      btn.textContent = "Excluindo...";
      $("del-msg").textContent = "";
      api({ action: "admin_delete", linha: p.linha, protocolo: p.protocolo }).then(function (j) {
        st.pedidos = st.pedidos.filter(function (x) { return x !== p; });
        fecharDrawer();
        render();
        toast("Chamado " + p.protocolo + " excluído" + (j.pastaNaLixeira ? " · pasta enviada para a lixeira do Drive" : ""));
        carregar(true);
      }, function (err) {
        if (err.auth) return erroGeral(err);
        btn.disabled = false;
        btn.textContent = "Excluir definitivamente";
        $("del-msg").textContent = /inválida/.test(err.message)
          ? "O Apps Script ainda não tem a exclusão: implante a nova versão do Code.gs."
          : "Não foi possível excluir: " + err.message;
      });
    });

    $("e-save").addEventListener("click", function () {
      var btn = this;
      btn.disabled = true;
      $("e-msg").textContent = "";
      salvar(p, { etapa: $("e-etapa").value, responsavel: $("e-resp").value.trim(), notas: $("e-notas").value, previa: $("e-previa").value.trim() })
        .then(function () { $("e-msg").textContent = "Salvo ✓"; render(); }, function (err) {
          if (err.auth) return erroGeral(err);
          $("e-msg").textContent = "";
          alert("Não foi possível salvar: " + err.message);
        }).then(function () { btn.disabled = false; });
    });

    var chk = null;
    // Devolve o resumo do checklist para o histórico, ou "" se o envio foi cancelado.
    function conferirAntes() {
      if (!chk) return confirm("O checklist ainda não terminou. Enviar mesmo assim?") ? "Checklist não concluído" : "";
      var cel = $("chk-cel");
      if (cel && !cel.checked) {
        $("env-msg").textContent = "Confira a versão de celular e marque o item antes de enviar.";
        cel.focus();
        return "";
      }
      var falhas = chk.filter(function (c) { return c.ok === false; });
      var resumo = "Checklist " + chk.filter(function (c) { return c.ok === true; }).length + "/" + chk.filter(function (c) { return c.ok !== null; }).length + " ok";
      if (falhas.length && !confirm("Checklist com pendências:\n- " + falhas.map(function (c) { return c.titulo + ": " + c.detalhe; }).join("\n- ") + "\n\nEnviar mesmo assim?")) return "";
      return resumo + (falhas.length ? " (enviado com pendências: " + falhas.map(function (c) { return c.titulo; }).join(", ") + ")" : "");
    }
    carregarHistorico(p);

    api({ action: "admin_detail", linha: p.linha, protocolo: p.protocolo }).then(function (j) {
      if (st.aberto !== p) return;
      if ($("chk")) checklist(p, j.dados || {}).then(function (itens) {
        if (st.aberto !== p || !$("chk")) return;
        chk = itens;
        mostrarChecklist(p, itens);
      });
      if (j.doc) $("d-doc").outerHTML = '<a class="btn btn-ghost" href="' + esc(j.doc) + '" target="_blank" rel="noopener">Documento com as respostas</a>';
      var grupos = {};
      j.arquivos.forEach(function (f) { (grupos[f.pasta] = grupos[f.pasta] || []).push(f); });
      var arqs = Object.keys(grupos).map(function (g) {
        return "<h4>" + esc(g) + "</h4><ul class=\"files-list\">" + grupos[g].map(function (f) {
          return '<li><a href="' + esc(f.url) + '" target="_blank" rel="noopener"><span>' + esc(f.nome) + "</span><small>" + tamanho(f.tamanho) + "</small></a></li>";
        }).join("") + "</ul>";
      }).join("");
      $("d-det").innerHTML =
        '<div class="box"><h4>Arquivos enviados</h4>' + (arqs || '<p class="loading">Nenhum arquivo enviado pelo formulário.</p>') + "</div>" +
        '<div class="box">' + (j.resumo ? resumoHtml(j.resumo) : '<p class="loading">Respostas não encontradas.</p>') + "</div>";
    }, function (err) {
      if (err.auth) return erroGeral(err);
      $("d-det").innerHTML = '<p class="msg">Não foi possível carregar os detalhes: ' + esc(err.message) + "</p>";
    });
  }

  /* ---------- histórico ---------- */
  function registrar(p, evento, detalhe) {
    return api({ action: "admin_log", linha: p.linha, protocolo: p.protocolo, evento: evento, detalhe: detalhe || "" })
      .then(function () { if (st.aberto === p) carregarHistorico(p); }, function () {});
  }
  var ICONES = { "Pedido recebido": "📥", "Envio concluído": "📎", "Automação começou": "🤖", "Etapa": "➡️", "Prévia": "👁",
    "Responsável": "👤", "Notas atualizadas": "📝", "Aprovado": "✅", "Aplicando alteração no site": "🚀",
    "Prévia enviada pelo WhatsApp": "💬", "Prévia enviada por e-mail": "✉️", "Cliente cobrado pelo WhatsApp": "⏰",
    "Cliente abriu o acompanhamento": "👀" };
  function carregarHistorico(p) {
    api({ action: "admin_history", protocolo: p.protocolo }).then(function (j) {
      if (st.aberto !== p || !$("hist")) return;
      $("hist").innerHTML = j.eventos.length ? '<ol class="timeline">' + j.eventos.map(function (e) {
        return '<li><span class="tl-ic">' + (ICONES[e.evento] || "•") + "</span><div><strong>" + esc(e.evento) + "</strong>" +
          (e.detalhe ? ' <span class="tl-det">' + linkify(e.detalhe) + "</span>" : "") +
          "<small>" + esc(data(e.data, true)) + (e.quem ? " · " + esc(e.quem) : "") + "</small></div></li>";
      }).join("") + "</ol>" : '<p class="loading">Sem registros ainda. O histórico começa a contar a partir desta versão do painel.</p>';
    }, function (err) {
      if (!$("hist")) return;
      $("hist").innerHTML = '<p class="loading">' + (/inválida/.test(err.message) ? "Implante a nova versão do Code.gs para ver o histórico." : "Histórico indisponível: " + esc(err.message)) + "</p>";
    });
  }

  /* ---------- checklist antes de enviar ao cliente ---------- */
  function lpDaUrl(u) {
    var m = String(u || "").match(/mk6-corporation\.github\.io\/([a-z0-9-]+)/i);
    return m ? m[1].toLowerCase() : "";
  }
  function lpDoPedido(p) {
    var lp = lpDaUrl(p.previa) || lpDaUrl(p.modelo);
    return lp && lp !== "mk6sites" ? lp.replace(/-previa$/, "") : "";
  }
  function baixarTexto(url) {
    return fetch(url + (url.indexOf("?") < 0 ? "?" : "&") + "_=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); });
  }
  // HTML da página + JS próprios (o número do WhatsApp costuma estar no JS).
  function paginaCompleta(url) {
    return baixarTexto(url).then(function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      var js = Array.prototype.map.call(doc.querySelectorAll("script[src]"), function (s) { return s.getAttribute("src"); })
        .filter(function (src) { return src && !/^(https?:)?\/\//.test(src); })
        .map(function (src) { return baixarTexto(new URL(src, url).href.replace(/\?.*$/, "")).catch(function () { return ""; }); });
      return Promise.all(js).then(function (textos) {
        return { html: html, doc: doc, tudo: html + "\n" + textos.join("\n"), texto: (doc.body ? doc.body.textContent : "").replace(/\s+/g, " ") };
      });
    });
  }
  function numerosZap(t) {
    var achados = {}, m;
    var re = /(?:wa\.me\/|whatsapp\.com\/send\/?\?phone=|phone=)\+?(\d{10,15})|["'`](?:\+?)(55\d{10,11}|\d{12,13})["'`]/g;
    while ((m = re.exec(t))) achados[m[1] || m[2]] = 1;
    return Object.keys(achados);
  }
  function precos(t) {
    var out = {}, m, re = /R\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/g;
    while ((m = re.exec(t))) out[m[1].replace(/\./g, "") + (m[2] && m[2] !== "00" ? "," + m[2] : "")] = 1;
    return Object.keys(out);
  }
  function checklist(p, dados) {
    var alt = p.formulario === "Alterações";
    var itens = [];
    function item(ok, titulo, detalhe) { itens.push({ ok: ok, titulo: titulo, detalhe: detalhe }); }
    var ondeAr = alt && /-previa\/?$/.test(p.previa) ? p.previa.replace(/-previa\/?$/, "/") : "";
    return Promise.all([
      paginaCompleta(p.previa),
      ondeAr ? paginaCompleta(ondeAr).catch(function () { return null; }) : Promise.resolve(null),
    ]).then(function (r) {
      var pg = r[0], noAr = r[1];
      item(true, "Prévia no ar", "abre normalmente");
      // WhatsApp
      var nums = numerosZap(pg.tudo);
      var esperado = alt ? (noAr ? numerosZap(noAr.tudo) : []) : [numeroZap(dados.whatsapp_destino || dados.whatsapp || p.whatsapp)].filter(Boolean);
      if (!nums.length) item(false, "WhatsApp do botão", "nenhum link de WhatsApp encontrado na página");
      else if (!esperado.length) item(null, "WhatsApp do botão", "na página: +" + nums.join(", +") + " (sem número de referência para comparar)");
      else {
        var errados = nums.filter(function (n) { return esperado.indexOf(n) < 0; });
        var faltam = esperado.filter(function (n) { return nums.indexOf(n) < 0; });
        item(!errados.length && !faltam.length, "WhatsApp do botão",
          !errados.length && !faltam.length ? "+" + nums.join(", +") + (alt ? " (igual ao site no ar)" : " (igual ao pedido)")
            : (errados.length ? "na página: +" + errados.join(", +") + " · " : "") + (faltam.length ? "esperado: +" + faltam.join(", +") : ""));
      }
      // Preço
      if (alt) item(null, "Preços", "confira os preços pedidos nos itens da alteração");
      else {
        var pedidos = precos([dados.oferta, dados.produto, dados.observacoes].join(" "));
        var naPagina = precos(pg.texto);
        if (!pedidos.length) item(null, "Preço igual ao pedido", "o pedido não informou preço em R$");
        else {
          var faltando = pedidos.filter(function (v) { return naPagina.indexOf(v) < 0; });
          item(!faltando.length, "Preço igual ao pedido", faltando.length ? "não achei na página: R$ " + faltando.join(", R$ ") : "R$ " + pedidos.join(", R$ ") + " na página");
        }
      }
      // Créditos das fotos
      var imgs = pg.doc.querySelectorAll("img, [style*='background-image']").length;
      var credito = /(fotos?|imagens?|v[ií]deos?)\s*(:|·|—|-|de clientes|enviad)|pexels|unsplash|wikimedia|cr[eé]ditos?/i.test(pg.texto);
      item(!imgs || credito ? true : false, "Fotos com crédito",
        !imgs ? "página sem fotos" : credito ? "crédito encontrado no rodapé" : "não achei crédito; confirme que todas as fotos são do cliente");
      // Textos provisórios
      var prov = pg.texto.match(/lorem ipsum|\[SUPOSI[ÇC][ÃA]O\]|\{\{[^}]*\}\}|\bTODO\b|PREENCHER|XXXX/i);
      item(!prov, "Sem texto provisório", prov ? "encontrado: " + prov[0] : "nenhum lorem, {{campo}} ou [SUPOSIÇÃO]");
      // Celular
      var vp = pg.doc.querySelector('meta[name="viewport"]');
      item(vp ? null : false, "Versão de celular", vp ? "abra e confira antes de enviar" : "falta a meta viewport: no celular vai abrir errado");
      return itens;
    }, function (err) {
      item(false, "Prévia no ar", "não abriu (" + err.message + ")");
      return itens;
    });
  }
  function mostrarChecklist(p, itens) {
    var ic = function (ok) { return ok === true ? "✓" : ok === false ? "!" : "i"; };
    var cls = function (ok) { return ok === true ? "ok" : ok === false ? "falha" : "info"; };
    $("chk").innerHTML = "<h5>Checklist antes de enviar</h5><ul>" + itens.map(function (c) {
      return '<li class="' + cls(c.ok) + '"><b>' + ic(c.ok) + "</b><span><strong>" + esc(c.titulo) + "</strong> " + esc(c.detalhe) + "</span></li>";
    }).join("") + "</ul>" +
      '<div class="chk-cel"><label><input type="checkbox" id="chk-cel"> Conferi a versão de celular</label>' +
      '<button class="btn btn-ghost sm" type="button" id="chk-ver">📱 Ver no celular</button></div>';
    $("chk-cel").addEventListener("change", function () {
      var cel = itens[itens.length - 1];
      if (cel.titulo === "Versão de celular" && cel.ok !== false) cel.ok = this.checked ? true : null;
    });
    $("chk-ver").addEventListener("click", function () { verNoCelular(p.previa); });
  }
  function verNoCelular(url) {
    var m = $("cel-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "cel-modal";
      m.className = "cel-modal";
      m.innerHTML = '<div class="cel-caixa"><div class="cel-topo"><span>Celular · 390 px</span><button class="x" type="button" aria-label="Fechar">✕</button></div>' +
        '<div class="cel-tela"><iframe title="Prévia no celular"></iframe></div></div>';
      document.body.appendChild(m);
      m.addEventListener("click", function (e) { if (e.target === m || e.target.closest(".x")) m.classList.add("hidden"); });
    }
    m.querySelector("iframe").src = url + (url.indexOf("?") < 0 ? "?" : "&") + "celular=" + Date.now();
    m.classList.remove("hidden");
  }

  /* ---------- relatório da LP ---------- */
  function abrirRelatorio(lp, btn) {
    btn.disabled = true;
    api({ action: "admin_relatorio", lp: lp }).then(function (j) {
      var link = SITE + "relatorio.html?lp=" + encodeURIComponent(j.lp) + "&c=" + j.chave;
      var caixa = document.createElement("div");
      caixa.className = "rel-link";
      caixa.innerHTML = "<span>Link do relatório (pode mandar ao cliente):</span><input type=\"text\" readonly value=\"" + esc(link) + "\">" +
        '<a class="btn btn-ghost sm" href="' + esc(link) + '" target="_blank" rel="noopener">Abrir ↗</a><button class="btn btn-ghost sm" type="button">Copiar</button>';
      btn.parentNode.insertAdjacentElement("afterend", caixa);
      btn.remove();
      caixa.querySelector("button").addEventListener("click", function () {
        var inp = caixa.querySelector("input");
        inp.select();
        (navigator.clipboard ? navigator.clipboard.writeText(inp.value) : Promise.reject()).then(function () { toast("Link copiado"); }, function () { document.execCommand("copy"); toast("Link copiado"); });
      });
    }, function (err) {
      btn.disabled = false;
      if (err.auth) return erroGeral(err);
      toast(/inválida/.test(err.message) ? "Implante a nova versão do Code.gs para gerar o relatório." : "Relatório: " + err.message);
    });
  }

  /* ---------- início ---------- */
  if (!API) {
    mostrarLogin("O endereço do Apps Script (WEBHOOK_URL) não está configurado.");
    return;
  }
  try { st.cred = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { st.cred = null; }
  if (st.cred) iniciar(); else mostrarLogin();
})();
