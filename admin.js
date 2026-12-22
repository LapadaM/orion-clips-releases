// ORION CLIPS — Painel ADM do site (1.0.39).
// Pedro entra com a conta de administrador (profiles.papel='admin' no
// servidor confere de verdade; esta pagina so mostra). Ve os problemas
// e chats da Assistencia, clica "Iniciei a assistencia" para assumir
// uma conversa (fica indicado; Muse e outros agentes de plantao veem
// o nome e nao se metem no mesmo chat), responde o cliente, libera,
// resolve e manda previsao de conserto. Tambem lista os clientes.
// Sessao so nesta aba (sessionStorage); senha nunca salva em arquivo.
"use strict";

(function () {
  var CFG = (typeof window !== "undefined" && window.ORION_CONFIG) || {};
  var SUPABASE_URL = String(CFG.SUPABASE_URL || "").replace(/\/+$/, "");
  var SUPABASE_CHAVE = String(CFG.SUPABASE_CHAVE || "");
  var CHAVE = "orion_admin_sessao"; // legado
  var CHAVE_SITE = "orion_site_sessao"; // login unico do painel
  var atual = null;
  var relogio = null;
  var dadosResumo = { chamados: null, clientes: null, equipe: null };

  function $(id) { return document.getElementById(id); }
  if (CFG.HORARIO_ATUALIZACAO_DIARIA && $("admin-horario")) {
    $("admin-horario").textContent = CFG.HORARIO_ATUALIZACAO_DIARIA;
  }

  function sessao() {
    try {
      var s = JSON.parse(sessionStorage.getItem(CHAVE) || "null") ||
        JSON.parse(localStorage.getItem(CHAVE_SITE) || "null");
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }
  function guardarSessao(s) {
    try { sessionStorage.setItem(CHAVE, JSON.stringify(s)); } catch (e) {}
  }
  function apagarSessao() {
    try { sessionStorage.removeItem(CHAVE); } catch (e) {}
  }

  async function chamar(caminho, corpo, token) {
    var resp;
    try {
      resp = await fetch(SUPABASE_URL + caminho, {
        method: "POST",
        headers: {
          "apikey": SUPABASE_CHAVE,
          "Content-Type": "application/json",
          ...(token ? { "Authorization": "Bearer " + token } : {})
        },
        body: JSON.stringify(corpo || {})
      });
    } catch (e) {
      return { ok: false, mensagem: "Não consegui falar com o " +
        "servidor. Confira sua internet e tente de novo." };
    }
    var dados = {};
    try { dados = await resp.json(); } catch (e) { dados = {}; }
    dados._status = resp.status;
    if (!dados.ok && !dados.mensagem) {
      dados.mensagem = resp.status === 403
        ? "Esta conta não é de administrador."
        : resp.status === 401
          ? "Sua sessão expirou. Entre de novo."
          : "Algo deu errado no servidor. Tente de novo em instantes.";
    }
    return dados;
  }
  function contaFuncao(corpo) {
    var s = sessao();
    if (!s) return Promise.resolve({ ok: false,
      mensagem: "Entre como administrador primeiro." });
    return chamar("/functions/v1/conta", corpo, s.access_token);
  }
  function suporte(corpo) {
    var s = sessao();
    if (!s) return Promise.resolve({ ok: false,
      mensagem: "Entre como administrador primeiro." });
    return chamar("/functions/v1/suporte", corpo, s.access_token);
  }

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function quando(iso) {
    try { return new Date(iso).toLocaleString("pt-BR"); }
    catch (e) { return ""; }
  }
  function estadoTxt(c) {
    if (c.status === "resolvido") return "Resolvido";
    if (c.assumido_por) {
      return c.assumido_por + " iniciou a assistência";
    }
    return "Aguardando atendimento";
  }
  function aviso(id, texto, ok) {
    var caixa = $(id);
    if (!caixa) return;
    caixa.textContent = texto || "";
    caixa.className = "aviso" + (texto ? (ok ? " ok" : " erro") : "");
    caixa.style.display = texto ? "block" : "none";
  }

  async function listarChamados() {
    var caixa = $("admin-chamados");
    var d = await suporte({ acao: "listar-todos" });
    caixa.innerHTML = "";
    if (!d.ok) {
      aviso("admin-aviso", d.mensagem);
      caixa.appendChild(el("p", "muda",
        "Não consegui carregar a fila agora."));
      return;
    }
    aviso("admin-aviso", "");
    dadosResumo.chamados = d.chamados;
    desenharResumo();
    if (!d.chamados.length) {
      caixa.appendChild(el("p", "muda",
        "Nenhum chamado ainda. Quando um cliente reportar um problema " +
        "no programa ou no site, aparece aqui."));
      return;
    }
    d.chamados.forEach(function (c) {
      var quem = c.cliente_nome || c.cliente_email || "Cliente";
      var rotulo = c.assunto + " — " + quem + " · " + estadoTxt(c) +
        (c.versao ? " · v" + c.versao : "") +
        (c.tela ? " · " + c.tela : "") +
        " · " + quando(c.ultima_mensagem_em);
      var b = el("button", "botao secundario", rotulo);
      b.type = "button";
      b.style.display = "block";
      b.style.margin = "6px 0";
      b.style.textAlign = "left";
      b.onclick = function () { abrir(c); };
      caixa.appendChild(b);
    });
  }

  async function abrir(c) {
    atual = c;
    $("admin-conversa").hidden = false;
    await mensagens();
    if (relogio) clearInterval(relogio);
    relogio = setInterval(function () {
      if (!document.hidden) { mensagens(); listarChamados(); }
    }, 20000);
  }

  async function mensagens() {
    if (!atual) return;
    var d = await suporte({ acao: "mensagens", chamado_id: atual.id });
    if (!d.ok) { aviso("admin-resposta-aviso", d.mensagem); return; }
    atual = Object.assign({}, atual, d.chamado);
    $("admin-conversa-titulo").textContent = atual.assunto;
    $("admin-conversa-estado").textContent =
      (atual.cliente_nome || atual.cliente_email || "Cliente") +
      " · " + estadoTxt(atual) +
      (atual.versao ? " · versão " + atual.versao : "") +
      (atual.tela ? " · tela " + atual.tela : "") +
      (atual.previsao ? " · Previsão: " + atual.previsao : "");
    var dono = atual.assumido_por;
    $("admin-assumir").textContent = !dono
      ? "Iniciei a assistência"
      : dono + " iniciou a assistência nesta conversa";
    $("admin-assumir").disabled = !!dono;
    var caixa = $("admin-mensagens");
    caixa.innerHTML = "";
    d.mensagens.forEach(function (m) {
      var cliente = m.autor === "cliente";
      var bolha = el("div");
      bolha.style.cssText =
        "max-width:85%;padding:9px 12px;border-radius:12px;" +
        "white-space:pre-wrap;" + (cliente
          ? "align-self:flex-start;background:var(--card2,#10244F)"
          : "align-self:flex-end;background:var(--primaria,#075BFF);color:#fff");
      bolha.appendChild(el("b", null,
        cliente ? "Cliente" : (m.autor_nome || "Assistência ORION")));
      bolha.appendChild(el("div", null, m.texto));
      bolha.appendChild(el("small", "muda", quando(m.criado_em)));
      caixa.appendChild(bolha);
    });
    caixa.scrollTop = caixa.scrollHeight;
  }

  async function acaoConversa(acao, extra) {
    if (!atual) return;
    var d = await suporte(Object.assign(
      { acao: acao, chamado_id: atual.id }, extra || {}));
    aviso("admin-resposta-aviso", d.mensagem || "", d.ok);
    await mensagens();
    await listarChamados();
    return d;
  }

  async function listarClientes() {
    var caixa = $("admin-clientes");
    var s = sessao();
    if (!s) return;
    var d = await chamar("/functions/v1/admin-licencas",
      { acao: "listar" }, s.access_token);
    caixa.innerHTML = "";
    if (!d.ok) {
      aviso("admin-clientes-aviso", d.mensagem);
      return;
    }
    aviso("admin-clientes-aviso", "");
    var clientes = d.clientes || d.usuarios || [];
    dadosResumo.clientes = clientes;
    desenharResumo();
    if (!clientes.length) {
      caixa.appendChild(el("p", "muda", "Nenhum cliente ainda."));
      return;
    }
    clientes.forEach(function (c) {
      var lic = c.licenca || {};
      var linha = (c.nome || c.email || "Cliente") +
        (c.email ? " · " + c.email : "") +
        " · " + (lic.plano || c.plano || "sem plano") +
        " · " + (lic.status || c.status || "") +
        ((lic.valida_ate || c.valida_ate)
          ? " · válido até " + quando(lic.valida_ate || c.valida_ate)
          : "");
      caixa.appendChild(el("p", "muda", linha));
    });
  }


  // ---- Equipe de atendimento (assistente/admin com nome e cargo) ----
  async function adminLicencas(corpo) {
    var s = sessao();
    if (!s) return { ok: false, mensagem: "Entre primeiro." };
    return chamar("/functions/v1/admin-licencas", corpo, s.access_token);
  }

  async function listarEquipe() {
    var caixa = $("admin-equipe");
    var d = await adminLicencas({ acao: "listar-equipe" });
    if (!d.ok) {
      // Assistente nao gerencia equipe/clientes: esconde as secoes.
      $("admin-equipe-cartao").hidden = true;
      $("admin-clientes-cartao").hidden = true;
      if ($("admin-cursos-cartao")) $("admin-cursos-cartao").hidden = true;
      return;
    }
    $("admin-equipe-cartao").hidden = false;
    $("admin-clientes-cartao").hidden = false;
    if ($("admin-cursos-cartao")) $("admin-cursos-cartao").hidden = false;
    dadosResumo.equipe = d.equipe;
    desenharResumo();
    caixa.innerHTML = "";
    if (!d.equipe.length) {
      caixa.appendChild(el("p", "muda", "Ninguém na equipe ainda."));
      return;
    }
    d.equipe.forEach(function (pessoa) {
      var linha = el("div");
      linha.style.cssText = "border-top:1px solid var(--borda,#2a3a5f);" +
        "padding:10px 0";
      var papelTxt = pessoa.papel === "admin"
        ? "Administrador" : "Assistente";
      linha.appendChild(el("b", null,
        (pessoa.nome || pessoa.email) + " — " + papelTxt +
        (pessoa.cargo ? " · " + pessoa.cargo : "")));
      linha.appendChild(el("div", "muda", pessoa.email));
      var cargo = document.createElement("input");
      cargo.type = "text";
      cargo.value = pessoa.cargo || "";
      cargo.placeholder = "Cargo (ex.: Suporte da noite)";
      cargo.setAttribute("aria-label", "Cargo de " + (pessoa.nome || pessoa.email));
      linha.appendChild(cargo);
      var botoes = el("div");
      botoes.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px";
      function botao(rotulo, fn) {
        var b = el("button", "botao secundario", rotulo);
        b.type = "button";
        b.onclick = fn;
        botoes.appendChild(b);
        return b;
      }
      botao("Salvar cargo", async function () {
        var r = await adminLicencas({ acao: "alterar-assistente",
          usuario_id: pessoa.id, cargo: cargo.value.trim() });
        aviso("admin-equipe-aviso",
          r.ok ? "Cargo guardado." : r.mensagem, r.ok);
        if (r.ok) listarEquipe();
      });
      botao(pessoa.papel === "admin"
          ? "Voltar para assistente" : "Promover a administrador",
        async function () {
          var r = await adminLicencas({ acao: "alterar-assistente",
            usuario_id: pessoa.id,
            papel: pessoa.papel === "admin" ? "assistente" : "admin" });
          aviso("admin-equipe-aviso",
            r.ok ? "Acesso atualizado." : r.mensagem, r.ok);
          if (r.ok) listarEquipe();
        });
      botao("Revogar acesso", async function () {
        if (!confirm("Revogar o acesso de " +
            (pessoa.nome || pessoa.email) + " ao painel?")) return;
        var r = await adminLicencas({ acao: "revogar-assistente",
          usuario_id: pessoa.id });
        aviso("admin-equipe-aviso",
          r.ok ? "Acesso revogado." : r.mensagem, r.ok);
        if (r.ok) listarEquipe();
      });
      linha.appendChild(botoes);
      caixa.appendChild(linha);
    });
  }



  // ---- Cursos gravados (1.0.45): cadastro pelo ADM ----
  // Titulo descrito pelo Pedro + link do YouTube nao listado.
  // Quem confere papel e plano e o servidor (funcao conta).
  var cursoEditando = null;
  async function listarCursos() {
    var caixa = $("admin-cursos");
    if (!caixa) return;
    var d = await contaFuncao({ acao: "admin-cursos" });
    caixa.innerHTML = "";
    if (!d.ok) {
      aviso("admin-cursos-aviso", d.mensagem);
      caixa.appendChild(el("p", "muda",
        "Não consegui carregar os cursos agora."));
      return;
    }
    aviso("admin-cursos-aviso", "");
    if (!d.cursos.length) {
      caixa.appendChild(el("p", "muda",
        "Nenhum curso cadastrado ainda. Cadastre o primeiro aqui em " +
        "cima: título, link do YouTube não listado e Cadastrar."));
      return;
    }
    d.cursos.forEach(function (curso) {
      var linha = el("div");
      linha.style.cssText = "border-top:1px solid var(--borda,#2a3a5f);" +
        "padding:10px 0";
      linha.appendChild(el("b", null, curso.titulo));
      linha.appendChild(el("div", "muda",
        (curso.publicado ? "Publicado" : "Não publicado") +
        " · " + curso.url));
      if (curso.descricao) {
        linha.appendChild(el("div", "muda", curso.descricao));
      }
      var botoes = el("div");
      botoes.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px";
      function botao(rotulo, fn) {
        var b = el("button", "botao secundario", rotulo);
        b.type = "button";
        b.onclick = fn;
        botoes.appendChild(b);
      }
      botao("Editar", function () {
        cursoEditando = curso.id;
        $("curso-titulo").value = curso.titulo || "";
        $("curso-descricao").value = curso.descricao || "";
        $("curso-url").value = curso.url || "";
        $("curso-publicado").checked = !!curso.publicado;
        $("curso-cadastrar").textContent = "Salvar curso";
        $("curso-cancelar-edicao").hidden = false;
        $("curso-titulo").focus();
      });
      botao(curso.publicado ? "Despublicar" : "Publicar", async function () {
        var r = await contaFuncao({ acao: "admin-curso-alterar",
          id: curso.id, titulo: curso.titulo,
          descricao: curso.descricao || "", url: curso.url,
          publicado: !curso.publicado });
        aviso("admin-cursos-aviso", r.mensagem || "", r.ok);
        if (r.ok) listarCursos();
      });
      botao("Remover", async function () {
        if (!confirm("Remover o curso “" + curso.titulo +
            "” do painel dos clientes?")) return;
        var r = await contaFuncao({ acao: "admin-curso-remover",
          id: curso.id });
        aviso("admin-cursos-aviso", r.mensagem || "", r.ok);
        if (r.ok) listarCursos();
      });
      linha.appendChild(botoes);
      caixa.appendChild(linha);
    });
  }
  function limparFormularioCurso() {
    cursoEditando = null;
    $("curso-titulo").value = "";
    $("curso-descricao").value = "";
    $("curso-url").value = "";
    $("curso-publicado").checked = true;
    $("curso-cadastrar").textContent = "Cadastrar curso gravado";
    $("curso-cancelar-edicao").hidden = true;
  }

  // Resumo do dia (1.0.39): o que importa hoje, de relance.
  function desenharResumo() {
    var caixa = $("admin-resumo");
    if (!caixa) return;
    var hoje = new Date().toDateString();
    var linhas = [];
    var chamados = dadosResumo.chamados;
    if (chamados) {
      var abertos = chamados.filter(function (c) {
        return c.status !== "resolvido";
      });
      var aguardando = abertos.filter(function (c) {
        return !c.assumido_por;
      }).length;
      var resolvidosHoje = chamados.filter(function (c) {
        return c.status === "resolvido" &&
          new Date(c.ultima_mensagem_em).toDateString() === hoje;
      }).length;
      var porAtendente = {};
      abertos.forEach(function (c) {
        if (c.assumido_por) {
          porAtendente[c.assumido_por] =
            (porAtendente[c.assumido_por] || 0) + 1;
        }
      });
      linhas.push("💬 Assistência: " + abertos.length +
        " conversa(s) aberta(s), " + aguardando +
        " aguardando atendimento, " + resolvidosHoje +
        " resolvida(s) hoje.");
      var nomes = Object.keys(porAtendente);
      if (nomes.length) {
        linhas.push("🙋 Atendendo agora: " + nomes.map(function (n) {
          return n + " (" + porAtendente[n] + ")";
        }).join(", ") + ".");
      }
      if (aguardando) {
        linhas.push("⚠️ Tem cliente esperando: assuma um ticket " +
          "clicando em Iniciei a assistência.");
      }
    }
    var clientes = dadosResumo.clientes;
    if (clientes) {
      var ativos = clientes.filter(function (c) {
        return c.status === "ativa" || c.status === "teste";
      }).length;
      var vencendo = clientes.filter(function (c) {
        if (!c.valida_ate) return false;
        var dias = (new Date(c.valida_ate) - Date.now()) / 86400000;
        return dias >= 0 && dias <= 7;
      }).length;
      linhas.push("👥 Clientes: " + ativos + " com plano ativo de " +
        clientes.length + " conta(s)" +
        (vencendo ? ", " + vencendo + " vencendo em até 7 dias." : "."));
    }
    if (dadosResumo.equipe) {
      linhas.push("🧑‍🤝‍🧑 Equipe: " + dadosResumo.equipe.length +
        " pessoa(s) com acesso ao painel.");
    }
    linhas.push("🕕 Atualização de hoje às " +
      (CFG.HORARIO_ATUALIZACAO_DIARIA || "18:00") +
      " (relatos até " + (CFG.HORARIO_CORTE_RELATOS || "15:00") +
      " entram nela).");
    caixa.innerHTML = "";
    linhas.forEach(function (texto) {
      var p = el("p", null, texto);
      p.style.margin = "6px 0";
      caixa.appendChild(p);
    });
  }

  function mostrarPainel() {
    if ($("admin-login")) $("admin-login").hidden = true;
    if ($("admin-painel")) $("admin-painel").hidden = false;
    var secao = $("administracao-painel");
    if (secao) secao.hidden = false;
    listarChamados();
    listarClientes();
    listarEquipe();
    listarCursos();
  }

  if ($("admin-formulario")) $("admin-formulario").addEventListener("submit", async function (e) {
    e.preventDefault();
    var email = $("admin-email").value.trim();
    var senha = $("admin-senha").value;
    if (!email || !senha) {
      aviso("admin-aviso-login", "Preencha e-mail e senha.");
      return;
    }
    $("admin-entrar").disabled = true;
    var d = await chamar("/auth/v1/token?grant_type=password",
      { email: email, password: senha });
    if (!d.access_token) {
      aviso("admin-aviso-login",
        "E-mail ou senha incorretos, ou esta conta não é de " +
        "administrador.");
      $("admin-entrar").disabled = false;
      return;
    }
    guardarSessao({ access_token: d.access_token,
      refresh_token: d.refresh_token || "" });
    // Confere de verdade se e admin: a fila so abre para administrador.
    var fila = await suporte({ acao: "listar-todos" });
    if (!fila.ok) {
      apagarSessao();
      aviso("admin-aviso-login", fila.mensagem);
      $("admin-entrar").disabled = false;
      return;
    }
    aviso("admin-aviso-login", "");
    mostrarPainel();
  });

  if ($("curso-cadastrar")) $("curso-cadastrar").onclick = async function () {
    var titulo = $("curso-titulo").value.trim();
    var url = $("curso-url").value.trim();
    if (!titulo) {
      aviso("admin-cursos-aviso",
        "Escreva o título do curso do jeito que o cliente vai ver.");
      return;
    }
    if (!url) {
      aviso("admin-cursos-aviso",
        "Cole o link do vídeo do YouTube (não listado).");
      return;
    }
    this.disabled = true;
    var corpo = { titulo: titulo,
      descricao: $("curso-descricao").value.trim(), url: url,
      publicado: $("curso-publicado").checked };
    var d = cursoEditando
      ? await contaFuncao(Object.assign(
          { acao: "admin-curso-alterar", id: cursoEditando }, corpo))
      : await contaFuncao(Object.assign(
          { acao: "admin-curso-criar" }, corpo));
    aviso("admin-cursos-aviso", d.mensagem || "", d.ok);
    if (d.ok) { limparFormularioCurso(); listarCursos(); }
    this.disabled = false;
  };
  if ($("curso-cancelar-edicao")) {
    $("curso-cancelar-edicao").onclick = limparFormularioCurso;
  }
  $("equipe-criar").onclick = async function () {
    var nome = $("equipe-nome").value.trim();
    var email = $("equipe-email").value.trim();
    if (!nome || !email) {
      aviso("admin-equipe-aviso",
        "Preencha o nome e o e-mail da pessoa da equipe.");
      return;
    }
    this.disabled = true;
    var d = await adminLicencas({ acao: "criar-assistente",
      nome: nome, email: email,
      cargo: $("equipe-cargo").value.trim(),
      papel: $("equipe-papel").value });
    aviso("admin-equipe-aviso", d.mensagem || "", d.ok);
    if (d.ok) {
      $("equipe-nome").value = "";
      $("equipe-email").value = "";
      $("equipe-cargo").value = "";
      listarEquipe();
    }
    this.disabled = false;
  };
  $("admin-atualizar").onclick = listarChamados;
  $("admin-atualizar-clientes").onclick = listarClientes;
  $("admin-assumir").onclick = function () { acaoConversa("assumir"); };
  $("admin-liberar").onclick = function () { acaoConversa("liberar"); };
  $("admin-resolver").onclick = function () { acaoConversa("resolver"); };
  $("admin-reabrir").onclick = function () { acaoConversa("reabrir"); };
  $("admin-enviar").onclick = async function () {
    var texto = $("admin-resposta").value.trim();
    if (!texto) {
      aviso("admin-resposta-aviso", "Escreva a resposta antes de enviar.");
      return;
    }
    var d = await acaoConversa("enviar", { texto: texto });
    if (d && d.ok) $("admin-resposta").value = "";
  };
  document.querySelectorAll("[data-previsao]").forEach(function (b) {
    b.onclick = function () {
      $("admin-previsao").value = b.getAttribute("data-previsao");
    };
  });
  $("admin-enviar-previsao").onclick = async function () {
    var texto = $("admin-previsao").value.trim();
    if (!texto) {
      aviso("admin-resposta-aviso", "Escreva a previsão antes de enviar.");
      return;
    }
    var d = await acaoConversa("previsao", { texto: texto });
    if (d && d.ok) $("admin-previsao").value = "";
  };
  $("admin-sair").onclick = function () {
    apagarSessao();
    if (relogio) clearInterval(relogio);
    if ($("admin-painel")) $("admin-painel").hidden = true;
    if ($("admin-login")) $("admin-login").hidden = false;
  };

  if (sessao()) {
    suporte({ acao: "listar-todos" }).then(function (d) {
      if (d.ok) mostrarPainel();
      else if (location.hash === "#administracao-painel" ||
               window.ORION_PAPEL === "admin" ||
               window.ORION_PAPEL === "assistente") {
        // Veio para a Administracao e o servidor nao reconheceu:
        // mostra a secao com a explicacao, nunca some em silencio.
        var secao = $("administracao-painel");
        if (secao) secao.hidden = false;
        aviso("admin-sem-acesso",
          d.mensagem || "O servidor não reconheceu o papel de " +
          "administrador desta conta. Confira o e-mail de entrada " +
          "e recarregue a página.", false);
      }
    });
  }
})();
