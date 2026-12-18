// Página de acompanhamento: o cliente vê a etapa do pedido, abre a prévia, aprova ou pede ajustes.
(function () {
  "use strict";
  var CFG = window.MK6_CONFIG || {};
  var API = CFG.WEBHOOK_URL || "";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("busca"), input = $("codigo"), msg = $("msg"), btn = $("buscar");
  var atual = null;

  var zap = String(CFG.WHATSAPP || "").replace(/\D/g, "");
  if (zap) $("zap-mk6").href = "https://wa.me/" + zap;
  else $("zap-mk6").parentNode.classList.add("hidden");

  function api(body) {
    return fetch(API, {
      method: "POST", redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.erro) || "Não foi possível consultar agora.");
      return j;
    });
  }
  function aviso(t, tipo) { msg.textContent = t; msg.className = "codigo-msg" + (tipo ? " " + tipo : ""); }
  function data(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("pt-BR") + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  var TEXTOS = {
    "Recebido": "Recebemos seu pedido e os materiais. Ele entra em produção em instantes.",
    "Em análise": "A equipe MK6 está analisando o pedido. Se precisarmos de alguma informação, chamamos você no WhatsApp.",
    "Em produção": "Estamos produzindo e revisando. Assim que a prévia passar pela nossa revisão, ela aparece aqui e avisamos você.",
    "Aguardando sua aprovação": "A prévia está pronta. Abra, confira com calma no computador e no celular e aprove, ou peça os ajustes que quiser.",
    "Concluído": "Pedido concluído. Obrigado por trabalhar com a MK6!",
  };

  function mostrar(p) {
    atual = p;
    $("pedido").classList.remove("hidden");
    $("confirma").classList.add("hidden");
    $("p-tipo").textContent = (p.tipo === "alteracao" ? "Alterações" : "Novo projeto") + " · " + p.codigo;
    $("p-titulo").textContent = p.empresa || "Seu pedido";
    var sub = [];
    if (p.recebido) sub.push("Recebido em " + data(p.recebido));
    if (p.atualizado) sub.push("atualizado em " + data(p.atualizado));
    $("p-sub").textContent = sub.join(" · ");
    $("p-etapa").textContent = p.etapa;
    $("p-etapa").className = "acomp-etapa" + (p.etapa === "Concluído" ? " ok" : p.pode_aprovar ? " vez" : "");

    var ol = $("passos");
    ol.innerHTML = "";
    (p.passos || []).forEach(function (nome, i) {
      var li = document.createElement("li");
      li.textContent = nome;
      if (i < p.passo || p.etapa === "Concluído") li.className = "feito";
      else if (i === p.passo) { li.className = "agora"; li.setAttribute("aria-current", "step"); }
      ol.appendChild(li);
    });

    var t = TEXTOS[p.etapa] || "";
    if (p.etapa === "Concluído" && p.tipo === "alteracao") t = "Alterações aprovadas. Elas entram no ar em alguns minutos.";
    $("p-texto").textContent = (p.nome ? "Olá, " + p.nome + ". " : "") + t;

    var previa = $("p-previa"), aprovar = $("p-aprovar"), ajustes = $("p-ajustes");
    previa.classList.toggle("hidden", !p.previa);
    if (p.previa) previa.href = p.previa;
    aprovar.classList.toggle("hidden", !p.pode_aprovar);
    ajustes.href = "refatoracao.html?codigo=" + encodeURIComponent(p.codigo);
    ajustes.textContent = p.etapa === "Concluído" ? "Pedir novas alterações" : "Pedir ajustes";
    $("p-acoes").classList.remove("hidden");
    $("confirma-txt").textContent = p.tipo === "alteracao"
      ? "As alterações da prévia vão para o site no ar."
      : "A equipe MK6 segue com a publicação da sua página.";
  }

  function buscar(e) {
    if (e) e.preventDefault();
    var codigo = input.value.trim().toUpperCase();
    input.value = codigo;
    if (!codigo) { aviso("Digite o código do pedido.", "err"); input.focus(); return; }
    if (!API) { aviso("Consulta indisponível no momento.", "err"); return; }
    btn.disabled = true;
    aviso("Buscando…");
    api({ action: "status", codigo: codigo }).then(function (p) {
      aviso("");
      mostrar(p);
      if (history.replaceState) history.replaceState(null, "", "?codigo=" + encodeURIComponent(p.codigo));
    }).catch(function (err) {
      $("pedido").classList.add("hidden");
      aviso(err.message, "err");
    }).then(function () { btn.disabled = false; });
  }
  form.addEventListener("submit", buscar);

  $("p-aprovar").addEventListener("click", function () {
    $("confirma").classList.remove("hidden");
    $("confirma-sim").focus();
  });
  $("confirma-nao").addEventListener("click", function () { $("confirma").classList.add("hidden"); });
  $("confirma-sim").addEventListener("click", function () {
    var b = this;
    b.disabled = true;
    api({ action: "aprovar", codigo: atual.codigo }).then(function () {
      return api({ action: "status", codigo: atual.codigo });
    }).then(function (p) {
      mostrar(p);
      aviso("Aprovado! Obrigado.", "ok");
    }).catch(function (err) {
      aviso(err.message, "err");
    }).then(function () { b.disabled = false; });
  });

  var q = new URLSearchParams(location.search).get("codigo");
  if (q) { input.value = q; setTimeout(buscar, 0); }
})();
