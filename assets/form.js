(function () {
  "use strict";
  var CFG = window.MK6_CONFIG || {};
  var form = document.getElementById("form");
  if (!form) return;
  var kind = form.dataset.kind; // "novo-projeto" | "refatoracao"
  var statusEl = document.getElementById("status");
  var resultEl = document.getElementById("result");

  /* ---------- itens de alteração (refatoração) ---------- */
  var itemsBox = document.getElementById("items");
  var tpl = document.getElementById("item-tpl");
  function renumber() {
    var items = itemsBox.querySelectorAll(".item");
    items.forEach(function (it, i) {
      it.querySelector(".n").textContent = i + 1;
      it.querySelector(".remove").classList.toggle("hidden", items.length === 1);
    });
  }
  function addItem() {
    var node = tpl.content.firstElementChild.cloneNode(true);
    node.querySelector(".remove").addEventListener("click", function () {
      node.remove();
      renumber();
    });
    itemsBox.appendChild(node);
    renumber();
    return node;
  }
  if (itemsBox && tpl) {
    addItem();
    document.getElementById("add-item").addEventListener("click", function () {
      addItem().querySelector("input").focus();
    });
  }

  /* ---------- código do pedido (alterações): preenche os dados do cliente ---------- */
  var codigoIn = document.getElementById("protocolo_origem");
  var usarContatoDoPedido = false;
  function contatoDoPedido(ligar, texto) {
    usarContatoDoPedido = ligar;
    document.getElementById("contato-pedido").classList.toggle("hidden", !ligar);
    if (texto) document.getElementById("contato-txt").textContent = texto;
    form.querySelectorAll(".campo-contato").forEach(function (c) { c.classList.toggle("hidden", ligar); });
    if (ligar) { form.elements.whatsapp.value = ""; form.elements.email.value = ""; }
  }
  function buscarCodigo() {
    var cod = codigoIn.value.trim().toUpperCase().replace(/\s+/g, "");
    var msg = document.getElementById("codigo-msg"), btn = document.getElementById("codigo-btn");
    codigoIn.value = cod;
    if (!cod) { msg.textContent = "Digite o código do pedido."; msg.className = "codigo-msg err"; return; }
    if (!CFG.WEBHOOK_URL) return;
    btn.disabled = true; msg.className = "codigo-msg"; msg.textContent = "Buscando...";
    api({ action: "consulta", codigo: cod }).then(function (r) {
      [["nome", r.nome], ["empresa", r.empresa], ["url", r.pagina]].forEach(function (x) {
        if (x[1] && form.elements[x[0]]) { form.elements[x[0]].value = x[1]; form.elements[x[0]].classList.remove("invalid"); }
      });
      if (r.whatsapp) contatoDoPedido(true, [r.whatsapp, r.email].filter(Boolean).join(" · "));
      msg.className = "codigo-msg ok";
      msg.textContent = "Pedido " + r.codigo + " encontrado: dados preenchidos. Confira e descreva as alterações.";
      codigoIn.dataset.ok = r.codigo;
    }, function (err) {
      msg.className = "codigo-msg err"; msg.textContent = err.message;
      codigoIn.dataset.ok = "";
    }).then(function () { btn.disabled = false; });
  }
  if (codigoIn) {
    document.getElementById("codigo-btn").addEventListener("click", buscarCodigo);
    codigoIn.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); buscarCodigo(); } });
    document.getElementById("contato-trocar").addEventListener("click", function () {
      contatoDoPedido(false);
      form.elements.whatsapp.focus();
    });
    // link com o código: refatoracao.html?codigo=NP-...
    var q = new URLSearchParams(location.search).get("codigo");
    if (q) { codigoIn.value = q; setTimeout(buscarCodigo, 0); } // depois de o resto do script carregar
  }

  /* ---------- helpers ---------- */
  function val(name) {
    var el = form.elements[name];
    if (!el) return "";
    if (el instanceof RadioNodeList) {
      var out = [];
      el.forEach(function (e) {
        if ((e.type === "checkbox" || e.type === "radio") && e.checked) out.push(e.value);
      });
      return out.join(", ");
    }
    if (el.type === "checkbox") return el.checked ? el.value : "";
    return (el.value || "").trim();
  }
  function fmtDate(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    var p = v.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function line(label, v) {
    return v ? "*" + label + ":* " + v + "\n" : "";
  }
  function protocolo() {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return (kind === "refatoracao" ? "ALT" : "NP") + "-" +
      String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + "-" +
      "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)] + "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)];
  }

  /* ---------- validação ---------- */
  function validate() {
    var firstBad = null;
    form.querySelectorAll(".invalid").forEach(function (e) { e.classList.remove("invalid"); });
    form.querySelectorAll("[required]").forEach(function (el) {
      if (el.type === "radio") return;
      if (el.closest(".hidden")) return;
      var ok = el.checkValidity() && String(el.value).trim() !== "";
      if (!ok) {
        el.classList.add("invalid");
        firstBad = firstBad || el;
      }
    });
    form.querySelectorAll("[data-required-group]").forEach(function (g) {
      if (!g.querySelector("input:checked")) {
        g.querySelectorAll(".pill span, .ref-card").forEach(function (s) { s.classList.add("invalid"); });
        firstBad = firstBad || g.querySelector("input");
      }
    });
    if (firstBad) {
      statusEl.textContent = "Preencha os campos destacados.";
      var target = firstBad.closest("[data-required-group]") || firstBad;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      if (firstBad.type !== "checkbox") firstBad.focus({ preventScroll: true });
      return false;
    }
    return true;
  }
  form.addEventListener("input", function (e) {
    e.target.classList.remove("invalid");
    if (!form.querySelector(".invalid")) statusEl.textContent = "";
    var g = e.target.closest("[data-required-group]");
    if (g) g.querySelectorAll(".invalid").forEach(function (s) { s.classList.remove("invalid"); });
  });

  /* ---------- montagem da mensagem ---------- */
  function buildNovoProjeto(prot) {
    var tipo = val("tipo");
    var t = "*NOVO PROJETO · " + tipo.toUpperCase() + "*\n" + "Protocolo: " + prot + "\n\n";
    t += "*— Cliente —*\n";
    t += line("Nome", val("nome")) + line("Empresa", val("empresa")) + line("WhatsApp", val("whatsapp")) +
      line("E-mail", val("email")) + line("Instagram", val("instagram")) + line("Site atual", val("site_atual"));
    t += "\n*Modelo escolhido:* " + (val("modelo") || "—") + "\n";
    t += "\n*— Projeto —*\n";
    t += line("Objetivo", val("objetivo")) + line("Produto / destino", val("produto")) +
      line("Público-alvo", val("publico")) + line("Oferta / preço", val("oferta")) +
      line("Diferenciais", val("diferenciais")) + line("Prazo", fmtDate(val("prazo"))) +
      line("Textos", val("tem_copy"));
    if (tipo !== "Landing page") {
      var secs = [val("secoes"), val("secoes_outras")].filter(Boolean).join(", ");
      t += "\n*— Seções (página única) —*\n" + (secs || "A definir") + "\n";
    }
    t += "\n*— Visual —*\n";
    t += line("Logo", val("logo")) + line("Cores", val("cores")) + line("Estilo", val("estilo")) +
      line("Outras referências", val("referencias")) +
      line("Drive · identidade visual", val("drive_identidade")) + line("Drive · materiais", val("materiais"));
    t += "\n*— Integrações —*\n";
    t += line("WhatsApp dos contatos", val("whatsapp_destino")) + line("Formulário envia para", val("leads_para")) +
      line("Meta Pixel", val("pixel")) + line("Analytics / GTM", val("analytics")) +
      line("Domínio já comprado", val("dominio_tem")) +
      (val("dominio_tem") === "Sim"
        ? line("Domínio", val("dominio")) + line("Comprado em", val("dominio_onde"))
        : line("Domínio desejado", val("dominio_desejado")));
    if (val("observacoes")) t += "\n*Observações:* " + val("observacoes") + "\n";
    return t;
  }

  function buildRefatoracao(prot) {
    var t = "*ALTERAÇÕES · " + val("prioridade").toUpperCase() + "*\n" + "Protocolo: " + prot + "\n\n";
    if (codigoIn && codigoIn.dataset.ok) t += line("Pedido original", codigoIn.dataset.ok);
    t += line("Cliente", val("nome")) + line("Empresa", val("empresa")) + line("WhatsApp", val("whatsapp")) +
      line("E-mail", val("email")) + line("Página", val("url")) + line("Prazo", fmtDate(val("prazo")));
    itemsBox.querySelectorAll(".item").forEach(function (it, i) {
      var f = function (k) { return (it.querySelector('[data-f="' + k + '"]').value || "").trim(); };
      t += "\n*" + (i + 1) + ". " + f("tipo") + " — " + f("secao") + "*\n";
      if (f("atual")) t += "Hoje: " + f("atual") + "\n";
      t += "Deve ficar: " + f("novo") + "\n";
    });
    t += "\n" + line("Material de apoio", val("materiais"));
    if (val("observacoes")) t += line("Observações", val("observacoes"));
    return t;
  }

  /* ---------- envio ---------- */
  function waLink(text) {
    var num = String(CFG.WHATSAPP || "").replace(/\D/g, "");
    if (!num) return "";
    return "https://wa.me/" + num + "?text=" + encodeURIComponent(text);
  }

  /* ---------- arquivos ---------- */
  var MAX_MB = CFG.MAX_MB || 25;
  var API = CFG.WEBHOOK_URL || "";
  var uploaders = [];
  function fmtSize(b) {
    return b > 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
  }
  form.querySelectorAll(".upload").forEach(function (box) {
    var u = { box: box, category: box.dataset.category, files: [] };
    uploaders.push(u);
    if (API) box.classList.remove("hidden");
    var input = box.querySelector("input[type=file]");
    var list = box.querySelector(".files");
    var drop = box.querySelector(".drop");
    function render() {
      list.innerHTML = "";
      u.files.forEach(function (f, i) {
        var big = f.size > MAX_MB * 1048576;
        var li = document.createElement("li");
        if (big) li.className = "bad";
        li.innerHTML = '<span class="fn"></span><span class="fs"></span><button type="button" aria-label="Remover">✕</button>';
        li.querySelector(".fn").textContent = f.name;
        li.querySelector(".fs").textContent = big ? "acima de " + MAX_MB + " MB, use o link" : fmtSize(f.size);
        li.querySelector("button").addEventListener("click", function () { u.files.splice(i, 1); render(); });
        list.appendChild(li);
      });
    }
    function add(fl) {
      Array.prototype.forEach.call(fl, function (f) {
        if (!u.files.some(function (x) { return x.name === f.name && x.size === f.size; })) u.files.push(f);
      });
      render();
    }
    input.addEventListener("change", function () { add(input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (e) { add(e.dataTransfer.files); });
  });
  function pendingFiles() {
    var out = [];
    uploaders.forEach(function (u) {
      u.files.forEach(function (f) { if (f.size <= MAX_MB * 1048576) out.push({ file: f, category: u.category }); });
    });
    return out;
  }

  function api(body) {
    // text/plain evita a verificação prévia de CORS; o Apps Script responde JSON.
    return fetch(API, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.erro) || "falha no envio");
      return j;
    });
  }
  function toBase64(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(",")[1] || ""); };
      fr.onerror = function () { rej(fr.error); };
      fr.readAsDataURL(file);
    });
  }

  var progEl = null;
  function progress(pct, msg) {
    if (!progEl) {
      progEl = document.createElement("div");
      progEl.className = "progress";
      progEl.innerHTML = '<div class="bar"><span></span></div><p></p>';
      form.querySelector(".actions").after(progEl);
    }
    progEl.querySelector("span").style.width = Math.round(pct) + "%";
    progEl.querySelector("p").textContent = msg;
  }

  // Envia para o Drive: cria a pasta, sobe os arquivos um a um e fecha o pedido.
  function sendToDrive(payload) {
    if (!API) return Promise.resolve(null);
    var files = pendingFiles();
    var steps = files.length + 2, done = 0, falhas = [];
    progress(3, "Criando sua pasta na MK6...");
    return api(Object.assign({ action: "create" }, payload)).then(function (r) {
      done++;
      var chain = Promise.resolve();
      files.forEach(function (it, i) {
        chain = chain.then(function () {
          progress((done / steps) * 100, "Enviando arquivo " + (i + 1) + " de " + files.length + ": " + it.file.name);
          return toBase64(it.file).then(function (b64) {
            return api({ action: "upload", folderId: r.folderId, uploadKey: r.uploadKey, category: it.category,
              name: it.file.name, mimeType: it.file.type, data: b64 });
          }).catch(function () { falhas.push(it.file.name); }).then(function () { done++; });
        });
      });
      return chain.then(function () {
        progress(((steps - 1) / steps) * 100, "Finalizando...");
        return api({ action: "finish", folderId: r.folderId, uploadKey: r.uploadKey,
          falhas: falhas.length, resumo: payload.resumo }).catch(function () {});
      }).then(function () {
        progress(100, "Pronto!");
        return { folderUrl: r.folderUrl, enviados: files.length - falhas.length, falhas: falhas };
      });
    });
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function showResult(prot, text, drive, driveErr) {
    var wa = waLink(text);
    var html = '<div class="notice ' + (driveErr ? "err" : "ok") + '"><h3>Solicitação pronta · ' + esc(prot) + "</h3>";
    if (drive) {
      html += "<p>Recebemos seus dados" + (drive.enviados ? " e " + drive.enviados + (drive.enviados > 1 ? " arquivos" : " arquivo") : "") +
        ". Guarde o número do protocolo.</p>";
      html += '<p>Acompanhe o andamento e aprove a prévia por aqui: <a href="acompanhar.html?codigo=' + encodeURIComponent(prot) + '">acompanhar meu pedido</a>.</p>';
      if (kind !== "refatoracao") html += '<p>Para pedir alterações depois, use este código no formulário de alterações: seus dados entram sozinhos. <a href="refatoracao.html?codigo=' + encodeURIComponent(prot) + '">Guardar o link de alterações</a>.</p>';
      if (drive.falhas.length) html += "<p>Não conseguimos receber: " + esc(drive.falhas.join(", ")) + ". Envie esses pelo WhatsApp.</p>";
    } else if (driveErr) {
      html += "<p>Não conseguimos salvar seus arquivos agora. Envie o pedido pelo WhatsApp e mande os arquivos por lá.</p>";
    }
    if (wa) {
      html += "<p>Toque no botão abaixo para enviar o pedido no WhatsApp da MK6. A mensagem já vai preenchida.</p>";
    } else {
      html += "<p>Copie o resumo e envie para a equipe MK6.</p>";
    }
    html += '<div class="actions">';
    if (wa) html += '<a class="btn btn-primary" id="wa-btn" href="' + esc(wa) + '" target="_blank" rel="noopener">Enviar no WhatsApp</a>';
    html += '<button class="btn btn-ghost" type="button" id="copy-btn">Copiar resumo</button>';
    html += '<a class="btn btn-ghost" href="' + esc(location.pathname.split("/").pop() || "index.html") + '">Nova solicitação</a>';
    html += "</div></div>";
    resultEl.innerHTML = html;
    resultEl.classList.remove("hidden");
    form.classList.add("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });

    document.getElementById("copy-btn").addEventListener("click", function (e) {
      var btn = e.currentTarget;
      var done = function () { btn.textContent = "Copiado ✓"; };
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      } else { fallbackCopy(text); done(); }
    });
    if (wa) window.open(wa, "_blank", "noopener");
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (val("website_hp")) return; // honeypot
    if (!validate()) return;
    statusEl.textContent = "";
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true;

    var prot = protocolo();
    var text = kind === "refatoracao" ? buildRefatoracao(prot) : buildNovoProjeto(prot);
    var data = {};
    new FormData(form).forEach(function (v, k) {
      if (k === "website_hp") return;
      if (k === "protocolo_origem" && !(codigoIn && codigoIn.dataset.ok)) return;
      data[k] = data[k] ? data[k] + ", " + v : v;
    });
    if (itemsBox) {
      data.alteracoes = [];
      itemsBox.querySelectorAll(".item").forEach(function (it) {
        var o = {};
        it.querySelectorAll("[data-f]").forEach(function (f) { o[f.dataset.f] = f.value.trim(); });
        data.alteracoes.push(o);
      });
    }
    var nArq = pendingFiles().length;
    if (nArq) data.arquivos_enviados = pendingFiles().map(function (x) { return x.file.name; });
    var payload = { tipo: kind, protocolo: prot, enviado_em: new Date().toISOString(), dados: data, resumo: text };

    sendToDrive(payload).then(function (drive) {
      var msg = text;
      if (drive) {
        msg += "\n*Arquivos enviados:* " + drive.enviados + "\n*Pasta no Drive (equipe MK6):* " + drive.folderUrl + "\n";
      } else if (nArq) {
        msg += "\n*Arquivos:* vou enviar por aqui\n";
      }
      btn.disabled = false;
      showResult(prot, msg, drive, false);
    }, function () {
      btn.disabled = false;
      var msg = text + (nArq ? "\n*Arquivos:* vou enviar por aqui\n" : "");
      showResult(prot, msg, null, true);
    });
  });
})();
