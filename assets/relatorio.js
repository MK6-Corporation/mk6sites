// Relatório da LP: lê os números do Apps Script (link com chave) e desenha os gráficos em SVG.
(function () {
  "use strict";
  var API = "https://script.google.com/macros/s/AKfycbzyQ5smIWqXP-oH9tpV3OGPPeNgZ9DtgfI1sfg6-5cMVeCFYwOPzRzDfPPy3KI_WEwLrg/exec";
  var q = new URLSearchParams(location.search);
  var lp = q.get("lp"), chave = q.get("c"), dias = +q.get("d") || 30;
  var $ = function (id) { return document.getElementById(id); };
  var NS = "http://www.w3.org/2000/svg";
  var COR = { visita: "var(--s-visita)", contato: "var(--s-contato)" };
  var fmt = function (n) { return Number(n || 0).toLocaleString("pt-BR"); };
  var pct = function (a, b) { return b ? (a / b * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "—"; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function diaBR(iso, longo) {
    var p = iso.split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return longo ? d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }) : p[2] + "/" + p[1];
  }
  function erro(t) { $("titulo").textContent = "Relatório indisponível"; $("erro").textContent = t; $("conteudo").classList.add("hidden"); }

  if (!lp || !chave) return erro("Link incompleto. Peça o link do relatório à MK6.");

  document.querySelectorAll("#periodo button").forEach(function (b) {
    b.classList.toggle("on", +b.dataset.d === dias);
    b.addEventListener("click", function () {
      dias = +b.dataset.d;
      document.querySelectorAll("#periodo button").forEach(function (x) { x.classList.toggle("on", x === b); });
      q.set("d", dias);
      history.replaceState(null, "", "?" + q.toString());
      carregar();
    });
  });

  function carregar() {
    $("erro").textContent = "";
    fetch(API, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "relatorio", lp: lp, chave: chave, dias: dias }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.erro || "Falha ao carregar"); mostrar(j); })
      .catch(function (e) { erro(e.message === "Failed to fetch" ? "Sem conexão com o servidor. Tente de novo em instantes." : e.message); });
  }

  function mostrar(j) {
    $("titulo").textContent = j.lp.replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    $("sub").innerHTML = "Últimos " + j.dias + " dias · <a href=\"https://mk6-corporation.github.io/" + esc(j.lp) + "/\" target=\"_blank\" rel=\"noopener\">abrir a página ↗</a>" +
      (j.desde ? " · medindo desde " + new Date(j.desde).toLocaleDateString("pt-BR") : " · ainda sem visitas registradas");
    $("conteudo").classList.remove("hidden");
    var t = j.totais, contatos = t.whatsapp + t.formulario;
    var tiles = [
      [fmt(t.visita), "Visitas", COR.visita, ""],
      [fmt(contatos), "Contatos", COR.contato, fmt(t.whatsapp) + " no WhatsApp · " + fmt(t.formulario) + " por formulário"],
      [pct(contatos, t.visita), "Taxa de contato", "", "contatos a cada 100 visitas"],
      [fmt(Math.round(t.visita / j.dias * 10) / 10), "Visitas por dia", "", "média do período"],
    ];
    $("tiles").innerHTML = tiles.map(function (x) {
      return '<div class="tile"><b>' + x[0] + "</b><span>" + (x[2] ? '<i style="background:' + x[2] + '"></i>' : "") + x[1] + "</span>" + (x[3] ? "<small>" + x[3] + "</small>" : "") + "</div>";
    }).join("");
    var serieV = j.porDia.map(function (d) { return { dia: d.dia, v: d.visita, det: d } });
    var serieC = j.porDia.map(function (d) { return { dia: d.dia, v: d.whatsapp + d.formulario, det: d } });
    barras($("g-visitas"), serieV, COR.visita, "visitas");
    barras($("g-contatos"), serieC, COR.contato, "contatos");
    $("g-visitas").setAttribute("aria-label", "Visitas por dia: total " + t.visita);
    $("g-contatos").setAttribute("aria-label", "Contatos por dia: total " + contatos);

    var maxO = Math.max.apply(null, j.origens.map(function (o) { return o.visita; }).concat(1));
    $("origens").innerHTML = j.origens.length ? '<table class="orig"><thead><tr><th>Origem</th><th class="col-barra"></th><th class="n">Visitas</th><th class="n">Contatos</th><th class="n">Taxa</th></tr></thead><tbody>' +
      j.origens.map(function (o) {
        var c = o.whatsapp + o.formulario;
        return "<tr><td>" + esc(o.origem) + '</td><td class="col-barra"><div class="barra-h" style="width:' + (o.visita / maxO * 100) + '%"></div></td>' +
          '<td class="n">' + fmt(o.visita) + '</td><td class="n">' + fmt(c) + '</td><td class="n">' + pct(c, o.visita) + "</td></tr>";
      }).join("") + "</tbody></table>" : '<p class="nota">Sem visitas no período.</p>';

    var d = j.dispositivos, tot = d.celular + d.computador;
    $("disp").innerHTML = tot ? '<div class="disp" role="img" aria-label="Celular ' + pct(d.celular, tot) + ', computador ' + pct(d.computador, tot) + '">' +
      (d.celular ? '<div style="width:' + (d.celular / tot * 100) + '%;background:var(--s-visita)"></div>' : "") +
      (d.computador ? '<div style="width:' + (d.computador / tot * 100) + '%;background:var(--muted)"></div>' : "") + "</div>" +
      '<div class="disp-leg"><span><i style="background:var(--s-visita)"></i>Celular <b>' + pct(d.celular, tot) + "</b> (" + fmt(d.celular) + ")</span>" +
      '<span><i style="background:var(--muted)"></i>Computador <b>' + pct(d.computador, tot) + "</b> (" + fmt(d.computador) + ")</span></div>" : '<p class="nota">Sem visitas no período.</p>';

    $("tabela").innerHTML = '<table class="orig"><thead><tr><th>Dia</th><th class="n">Visitas</th><th class="n">WhatsApp</th><th class="n">Formulários</th></tr></thead><tbody>' +
      j.porDia.slice().reverse().map(function (x) {
        return "<tr><td>" + diaBR(x.dia, true) + '</td><td class="n">' + fmt(x.visita) + '</td><td class="n">' + fmt(x.whatsapp) + '</td><td class="n">' + fmt(x.formulario) + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function el(nome, at) { var e = document.createElementNS(NS, nome); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function teto(m) { if (m <= 4) return 4; var p = Math.pow(10, Math.floor(Math.log10(m))); var s = [1, 2, 2.5, 5, 10]; for (var i = 0; i < s.length; i++) if (s[i] * p >= m) return s[i] * p; return 10 * p; }

  function barras(box, serie, cor, nome) {
    box.innerHTML = "";
    var W = box.clientWidth || 600, H = box.clientHeight || 190, esq = 34, base = H - 22, topo = 8;
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none" });
    var max = teto(Math.max.apply(null, serie.map(function (s) { return s.v; }).concat(1)));
    [0, 0.5, 1].forEach(function (f) {
      var y = base - (base - topo) * f;
      svg.appendChild(el("line", { x1: esq, x2: W, y1: y, y2: y, class: "grade" }));
      var tx = el("text", { x: esq - 6, y: y + 4, "text-anchor": "end", class: "eixo" }); tx.textContent = fmt(max * f); svg.appendChild(tx);
    });
    var n = serie.length, passo = (W - esq) / n, larg = Math.max(2, Math.min(28, passo - 2));
    var cada = Math.ceil(n / Math.max(2, Math.floor((W - esq) / 56)));
    serie.forEach(function (s, i) {
      var x = esq + i * passo + (passo - larg) / 2, h = s.v ? Math.max(2, (base - topo) * s.v / max) : 0;
      var alvo = el("rect", { x: esq + i * passo, y: topo, width: passo, height: base - topo, class: "alvo" });
      var r = Math.min(4, larg / 2, h);
      var bar = el("path", { class: "barra", fill: cor, d: h ? "M" + x + "," + base + "V" + (base - h + r) + "Q" + x + "," + (base - h) + " " + (x + r) + "," + (base - h) +
        "H" + (x + larg - r) + "Q" + (x + larg) + "," + (base - h) + " " + (x + larg) + "," + (base - h + r) + "V" + base + "Z" : "" });
      svg.appendChild(alvo); svg.appendChild(bar);
      alvo.addEventListener("mousemove", function (e) { dica(e, s, nome, cor); bar.classList.add("ativa"); });
      alvo.addEventListener("mouseleave", function () { $("tip").classList.add("hidden"); bar.classList.remove("ativa"); });
      if ((n - 1 - i) % cada === 0) { // conta a partir de hoje: o último dia sempre tem data
        var t = el("text", { x: x + larg / 2, y: H - 4, "text-anchor": "middle", class: "eixo" }); t.textContent = diaBR(s.dia); svg.appendChild(t);
      }
    });
    if (!serie.some(function (s) { return s.v; })) {
      var v = el("text", { x: (W + esq) / 2, y: (base + topo) / 2, "text-anchor": "middle", class: "vazio" }); v.textContent = "Sem " + nome + " no período"; svg.appendChild(v);
    }
    box.appendChild(svg);
  }
  function dica(e, s, nome, cor) {
    var t = $("tip"), d = s.det;
    t.innerHTML = "<strong>" + diaBR(s.dia, true) + "</strong>" + (nome === "visitas"
      ? '<span class="lin"><i style="background:' + cor + '"></i>' + fmt(d.visita) + " visitas</span>"
      : '<span class="lin"><i style="background:' + cor + '"></i>' + fmt(d.whatsapp) + " WhatsApp · " + fmt(d.formulario) + " formulário</span>");
    t.classList.remove("hidden");
    var x = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8);
    t.style.left = x + "px"; t.style.top = (e.clientY - t.offsetHeight - 10) + "px";
  }
  var rz;
  addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { if (!$("conteudo").classList.contains("hidden")) carregar(); }, 300); });
  carregar();
})();
