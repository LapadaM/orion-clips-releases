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
  function ligarBotao(id, fn) { var el = $(id); if (el) el.onclick = fn; }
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
  async function suporte(corpo) {
    var s = sessao();
    if (!s) return { ok: false,
      mensagem: "Entre como administrador primeiro." };
    var d = await chamar("/functions/v1/suporte", corpo, s.access_token);
    // Token vencido na abertura (conta.js renova em paralelo) nao
    // significa "sem permissao": espera a renovacao e tenta de novo
    // com a sessao nova guardada.
    if (!d.ok && (d._status === 401 || d._status === 403)) {
      await new Promise(function (r) { setTimeout(r, 1200); });
      var nova = sessao();
      if (nova && nova.access_token !== s.access_token) {
        d = await chamar("/functions/v1/suporte", corpo,
          nova.access_token);
      }
    }
    return d;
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

  // Resposta de outra funcao (ex.: pagamento) numa tela da
  // Administracao = arquivo trocado ao republicar no Supabase.
  // Mostrar o passo certo, nunca a mensagem de pagamento em
  // Clientes/Equipe (print do Pedro, 22/12/2026).
  function mensagemAdmin(d, funcao) {
    if (d && (d.codigo === "pagamento_nao_configurado" ||
        /Pagamento ainda/.test(d.mensagem || ""))) {
      return "O servidor respondeu como se fosse a função de " +
        "pagamento. Republicar no Supabase a função " + funcao +
        " pelo arquivo supabase/copiar-e-colar/" + funcao +
        ".ts do pacote novo (Verify JWT ligado) e atualizar " +
        "esta página.";
    }
    return (d && d.mensagem) || "Não consegui carregar agora.";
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
        m.diagnostico ? "📋 Diagnóstico do programa" : cliente ? "Cliente" : (m.autor_nome || "Assistência ORION")));
      if (m.diagnostico) {
        var det = el("details");
        det.appendChild(el("summary", null,
          "Ver diagnóstico (apagado sozinho em 7 dias)"));
        det.appendChild(el("div", null, m.texto));
        bolha.appendChild(det);
      } else {
        bolha.appendChild(el("div", null, m.texto));
      }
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

  var filtroClientes = "todos";
  var buscaClientes = "";
  function situacaoCliente(c) {
    var st = String(c.status || "").toLowerCase();
    if (st === "bloqueada" || st === "suspensa") return "suspensos";
    if (st === "ativa" || st === "teste") return "ativos";
    return "falta-pagamento"; // expirada ou sem plano
  }
  async function acaoCliente(acao, c, extra) {
    var corpo = Object.assign({ acao: acao, usuario_id: c.id }, extra || {});
    var d = await adminLicencas(corpo);
    aviso("admin-clientes-aviso",
      d.ok ? "Feito." : (d.mensagem || "Não consegui agora."), d.ok);
    if (d.ok) listarClientes();
  }
  async function listarClientes() {
    var caixa = $("admin-clientes");
    var s = sessao();
    if (!s) return;
    var d = await chamar("/functions/v1/admin-licencas",
      { acao: "listar" }, s.access_token);
    caixa.innerHTML = "";
    if (!d.ok) {
      aviso("admin-clientes-aviso", mensagemAdmin(d, "admin-licencas"));
      caixa.appendChild(el("p", "muda",
        "Não consegui carregar os clientes agora. " +
        "Use Atualizar clientes para tentar de novo."));
      return;
    }
    aviso("admin-clientes-aviso", "");
    var clientes = (d.clientes || d.usuarios || []).filter(function (c) {
      return String(c.papel || "cliente") === "cliente";
    });
    dadosResumo.clientes = clientes;
    desenharResumo();
    var cont = { todos: clientes.length, ativos: 0,
      "falta-pagamento": 0, suspensos: 0 };
    clientes.forEach(function (c) { cont[situacaoCliente(c)]++; });
    var resumo = el("div", "painel-stats");
    [["Clientes", cont.todos, "todos"], ["Ativos", cont.ativos, "ativos"],
     ["Falta de pagamento", cont["falta-pagamento"], "falta-pagamento"],
     ["Suspensos", cont.suspensos, "suspensos"]].forEach(function (item) {
      var card = el("button", "stat");
      card.type = "button";
      card.style.textAlign = "left";
      card.style.cursor = "pointer";
      if (filtroClientes === item[2]) {
        card.style.outline = "2px solid var(--ac)";
      }
      card.appendChild(el("span", null, item[0]));
      card.appendChild(el("strong", null, String(item[1])));
      card.onclick = function () {
        filtroClientes = item[2]; listarClientes();
      };
      resumo.appendChild(card);
    });
    caixa.appendChild(resumo);
    var busca = document.createElement("input");
    busca.type = "search";
    busca.placeholder = "Buscar cliente por nome ou e-mail";
    busca.value = buscaClientes;
    busca.setAttribute("aria-label", "Buscar cliente");
    busca.style.margin = "14px 0";
    busca.oninput = function () {
      buscaClientes = busca.value; listarClientes();
      var novo = $("admin-clientes").querySelector("input[type=search]");
      if (novo) { novo.focus(); novo.setSelectionRange(
        novo.value.length, novo.value.length); }
    };
    caixa.appendChild(busca);
    var visiveis = clientes.filter(function (c) {
      var texto = ((c.nome || "") + " " + (c.email || "")).toLowerCase();
      return (filtroClientes === "todos" ||
        situacaoCliente(c) === filtroClientes) &&
        texto.indexOf(buscaClientes.trim().toLowerCase()) >= 0;
    });
    if (!visiveis.length) {
      caixa.appendChild(el("p", "muda",
        clientes.length ? "Nenhum cliente neste filtro."
          : "Nenhum cliente ainda."));
      return;
    }
    visiveis.forEach(function (c) {
      var sit = situacaoCliente(c);
      var rotuloSit = sit === "ativos" ? "Ativo"
        : sit === "suspensos" ? "Suspenso" : "Falta de pagamento";
      var linha = el("div");
      linha.style.cssText = "border-top:1px solid var(--borda);" +
        "padding:12px 0";
      linha.appendChild(el("b", null,
        (c.nome || c.email || "Cliente") + " — " + rotuloSit));
      linha.appendChild(el("div", "muda",
        (c.email || "") + " · " + (c.plano || "sem plano") +
        (c.valida_ate ? " · válido até " + quando(c.valida_ate) : "") +
        (c.dispositivo ? " · PC: " + (c.dispositivo.nome || "ativo") : "")));
      var botoes = el("div");
      botoes.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;" +
        "margin-top:8px";
      function botao(rotulo, fn) {
        var b = el("button", "botao secundario", rotulo);
        b.type = "button"; b.onclick = fn; botoes.appendChild(b);
      }
      botao("Renovar +30 dias", function () {
        acaoCliente("renovar", c, { dias: 30 });
      });
      if (sit === "suspensos") {
        botao("Desbloquear", function () {
          acaoCliente("desbloquear", c);
        });
      } else {
        botao("Suspender", function () {
          if (window.confirm("Suspender o acesso de " +
              (c.nome || c.email) + "?")) {
            acaoCliente("bloquear", c);
          }
        });
      }
      botao("Liberar troca de PC", function () {
        acaoCliente("liberar-troca", c);
      });
      linha.appendChild(botoes);
      caixa.appendChild(linha);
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
      // Erro ao listar NUNCA esconde os cartoes: esconder fazia
      // Equipe/Clientes/Cursos sumirem e a Administracao abrir
      // vazia (prints do Pedro, 22/12/2026). Quem e assistente ja
      // nao ve essas secoes pelo papel (conta.js); aqui so avisa.
      aviso("admin-equipe-aviso", mensagemAdmin(d, "admin-licencas"));
      caixa.innerHTML = "";
      caixa.appendChild(el("p", "muda",
        "Não consegui carregar a equipe agora. Recarregue a " +
        "página para tentar de novo."));
      return;
    }
    aviso("admin-equipe-aviso", "");
    ["admin-equipe-cartao", "admin-clientes-cartao",
     "admin-cursos-cartao"].forEach(function (id) {
      if ($(id) && window.ORION_PAPEL !== "assistente" &&
          window.ORION_PAPEL !== "cliente") $(id).hidden = false;
    });
    dadosResumo.equipe = d.equipe;
    desenharResumo();
    listarIas();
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

  // ---- Convite de IA da Assistencia (1.0.46): nome + cargo, sem
  // e-mail; o servidor gera o link e ele aparece uma unica vez ----
  async function listarIas() {
    var caixa = $("admin-ias");
    if (!caixa) return;
    var d = await adminLicencas({ acao: "listar-convites-ia" });
    caixa.innerHTML = "";
    if (!d.ok) {
      caixa.appendChild(el("p", "muda",
        mensagemAdmin(d, "admin-licencas")));
      return;
    }
    if (!d.agentes_ia.length) {
      caixa.appendChild(el("p", "muda",
        "Nenhuma IA convidada ainda. Escreva o nome e o cargo aqui " +
        "em cima e gere o link."));
      return;
    }
    d.agentes_ia.forEach(function (ia) {
      var linha = el("div");
      linha.style.cssText = "border-top:1px solid var(--borda,#2a3a5f);" +
        "padding:10px 0";
      var estado = ia.estado === "ativo" ? "link ativo"
        : ia.estado === "expirado" ? "link expirado" : "link revogado";
      linha.appendChild(el("b", null,
        ia.nome + (ia.cargo ? " · " + ia.cargo : "") + " — " + estado));
      linha.appendChild(el("div", "muda",
        (ia.expira_em ? "válido até " + quando(ia.expira_em) : "") +
        (ia.ultimo_uso_em
          ? " · último uso " + quando(ia.ultimo_uso_em)
          : " · ainda não usou")));
      if (ia.estado === "ativo") {
        var b = el("button", "botao secundario", "Revogar link");
        b.type = "button";
        b.style.marginTop = "8px";
        b.onclick = async function () {
          if (!confirm("Revogar o link de " + ia.nome +
              "? A IA perde o acesso à Assistência na hora.")) return;
          var r = await adminLicencas({ acao: "revogar-convite-ia",
            agente_ia_id: ia.id });
          aviso("admin-ia-aviso",
            r.ok ? "Link revogado." : r.mensagem, r.ok);
          listarIas();
        };
        linha.appendChild(b);
      }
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
    var chamados = dadosResumo.chamados || [];
    var abertos = chamados.filter(function (c) {
      return c.status !== "resolvido";
    });
    var semAtendente = abertos.filter(function (c) {
      return !c.assumido_por;
    });
    var clientes = dadosResumo.clientes || [];
    var ativos = clientes.filter(function (c) {
      return c.status === "ativa" || c.status === "teste";
    }).length;
    var extra = window.ORION_ADMIN_RESUMO || {};
    caixa.innerHTML = "";
    var grade = el("div", "painel-stats");
    [[abertos.length, "chamados abertos"],
     [extra.reembolsosPendentes || 0, "reembolsos pendentes"],
     [extra.saquesPedidos || 0, "saques pedidos"],
     [ativos, "clientes ativos"]].forEach(function (item) {
      var card = el("div", "stat");
      card.appendChild(el("strong", null, String(item[0])));
      card.appendChild(el("span", null, item[1]));
      grade.appendChild(card);
    });
    caixa.appendChild(grade);
    var precisa = el("div", "cartao");
    precisa.style.marginTop = "16px";
    precisa.appendChild(el("h4", null, "Precisa de você agora"));
    var itens = [];
    (extra.reembolsos || []).filter(function (r) {
      return r.status === "pendente";
    }).forEach(function (r) {
      itens.push(["Reembolso de " +
        (r.cliente_nome || r.cliente_email || "cliente"),
        "Analisar", "admin-parceiros-conteudo"]);
    });
    semAtendente.forEach(function (c) {
      itens.push(["Chamado sem atendente: " + (c.assunto || "assistência"),
        "Atender", "admin-fila-cartao"]);
    });
    (extra.saques || []).filter(function (x) {
      return x.status === "solicitado";
    }).forEach(function (x) {
      itens.push(["Saque aguardando aprovação", "Ver saque",
        "admin-parceiros-conteudo"]);
    });
    if (!itens.length) {
      precisa.appendChild(el("p", "muda", "Nada esperando você agora."));
    }
    itens.slice(0, 8).forEach(function (item) {
      var linha = el("div");
      linha.style.cssText = "display:flex;justify-content:space-between;" +
        "gap:12px;align-items:center;border-top:1px solid var(--borda);" +
        "padding:12px 0;flex-wrap:wrap";
      linha.appendChild(el("span", null, item[0]));
      var b = el("button", "botao secundario", item[1]);
      b.type = "button";
      b.onclick = function () {
        var alvo = document.querySelector(
          '[data-admin-ir="' + item[2] + '"]');
        if (alvo) alvo.click();
      };
      linha.appendChild(b);
      precisa.appendChild(linha);
    });
    caixa.appendChild(precisa);
  }
  window.ORION_DESENHAR_RESUMO = desenharResumo;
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
  if ($("equipe-criar")) $("equipe-criar").onclick = async function () {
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

  // Funcoes do antigo ABRIR-PAINEL-ADMIN, agora dentro do site:
  // liberar plano de conta existente e link convite.
  async function listarConvitesAdmin() {
    var caixa = $("admin-convites");
    if (!caixa) return;
    var d = await adminLicencas({ acao: "listar-convites" });
    caixa.innerHTML = "";
    if (!d.ok) {
      caixa.appendChild(el("p", "muda",
        mensagemAdmin(d, "admin-licencas")));
      return;
    }
    if (!d.convites.length) {
      caixa.appendChild(el("p", "muda", "Nenhum convite gerado ainda."));
      return;
    }
    d.convites.forEach(function (c) {
      var linha = el("div");
      linha.style.cssText = "border-top:1px solid var(--borda);padding:10px 0";
      linha.appendChild(el("b", null,
        c.plano + " · " + c.estado + " · expira " + quando(c.expira_em)));
      linha.appendChild(el("div", "muda",
        (c.dias_plano > 0 ? c.dias_plano + " dias de plano" : "sem vencimento") +
        (c.usado_por_email ? " · usado por " + c.usado_por_email : "")));
      if (c.estado === "ativo") {
        var b = el("button", "botao secundario", "Revogar");
        b.type = "button";
        b.onclick = async function () {
          if (!window.confirm("Revogar este convite?")) return;
          var r = await adminLicencas(
            { acao: "revogar-convite", convite_id: c.id });
          aviso("admin-convites-aviso",
            r.ok ? "Convite revogado." : r.mensagem, r.ok);
          listarConvitesAdmin();
        };
        linha.appendChild(b);
      }
      caixa.appendChild(linha);
    });
  }
  if ($("admin-criar-cliente")) {
    $("admin-criar-cliente").onclick = async function () {
      var d = await adminLicencas({ acao: "criar-cliente",
        email: $("admin-novo-email").value.trim(),
        nome: $("admin-novo-nome").value.trim(),
        plano: $("admin-novo-plano").value,
        dias: parseInt($("admin-novo-dias").value, 10) || 30 });
      aviso("admin-convites-aviso",
        d.ok ? "Cliente/plano salvo." : d.mensagem, d.ok);
      if (d.ok) listarClientes();
    };
    $("admin-gerar-convite").onclick = async function () {
      var d = await adminLicencas({ acao: "criar-convite",
        plano: $("admin-convite-plano").value,
        dias_plano: parseInt($("admin-convite-dias").value, 10) || 30,
        validade_horas:
          (parseInt($("admin-convite-validade").value, 10) || 3) * 24 });
      if (!d.ok) {
        aviso("admin-convites-aviso", d.mensagem, false);
        return;
      }
      $("admin-link-convite").value =
        "https://orionclips.com.br/convite/?t=" + d.token;
      $("admin-convite-gerado").hidden = false;
      aviso("admin-convites-aviso",
        "Convite gerado. Copie o link agora, ele não aparece de novo.", true);
      listarConvitesAdmin();
    };
    $("admin-copiar-convite").onclick = async function () {
      var campo = $("admin-link-convite");
      campo.select();
      try {
        await navigator.clipboard.writeText(campo.value);
        aviso("admin-convites-aviso", "Link copiado!", true);
      } catch (e) {
        aviso("admin-convites-aviso",
          "Link selecionado: aperte Ctrl+C para copiar.", true);
      }
    };
    $("admin-atualizar-convites").onclick = listarConvitesAdmin;
    listarConvitesAdmin();
  }


  ligarBotao("ia-convite-gerar", async function () {
    var nome = $("ia-convite-nome").value.trim();
    if (!nome) {
      aviso("admin-ia-aviso",
        "Escreva o nome da IA (ex.: Muse). Não precisa de e-mail.");
      return;
    }
    this.disabled = true;
    var d = await adminLicencas({ acao: "criar-convite-ia",
      nome: nome,
      cargo: $("ia-convite-cargo").value.trim(),
      validade_dias: parseInt($("ia-convite-validade").value, 10) || 90 });
    aviso("admin-ia-aviso", d.mensagem || "", d.ok);
    if (d.ok && d.token) {
      // Token no fragmento (#): nao vai para servidor nem log.
      $("ia-link-convite").value =
        "https://orionclips.com.br/conta#assistencia-ia=" + d.token;
      $("ia-convite-gerado").hidden = false;
      $("ia-convite-nome").value = "";
      $("ia-convite-cargo").value = "";
      listarIas();
    }
    this.disabled = false;
  });
  ligarBotao("ia-copiar-convite", async function () {
    var campo = $("ia-link-convite");
    campo.select();
    try {
      await navigator.clipboard.writeText(campo.value);
      aviso("admin-ia-aviso", "Link copiado!", true);
    } catch (e) {
      aviso("admin-ia-aviso",
        "Link selecionado: aperte Ctrl+C para copiar.", true);
    }
  });
  ligarBotao("admin-atualizar", listarChamados);
  ligarBotao("admin-atualizar-clientes", listarClientes);
  ligarBotao("admin-assumir", function () { acaoConversa("assumir"); });
  ligarBotao("admin-liberar", function () { acaoConversa("liberar"); });
  ligarBotao("admin-resolver", function () { acaoConversa("resolver"); });
  ligarBotao("admin-reabrir", function () { acaoConversa("reabrir"); });
  ligarBotao("admin-enviar", async function () {
    var texto = $("admin-resposta").value.trim();
    if (!texto) {
      aviso("admin-resposta-aviso", "Escreva a resposta antes de enviar.");
      return;
    }
    var d = await acaoConversa("enviar", { texto: texto });
    if (d && d.ok) $("admin-resposta").value = "";
  });
  document.querySelectorAll("[data-previsao]").forEach(function (b) {
    b.onclick = function () {
      $("admin-previsao").value = b.getAttribute("data-previsao");
    };
  });
  ligarBotao("admin-enviar-previsao", async function () {
    var texto = $("admin-previsao").value.trim();
    if (!texto) {
      aviso("admin-resposta-aviso", "Escreva a previsão antes de enviar.");
      return;
    }
    var d = await acaoConversa("previsao", { texto: texto });
    if (d && d.ok) $("admin-previsao").value = "";
  });
  ligarBotao("admin-sair", function () {
    apagarSessao();
    if (relogio) clearInterval(relogio);
    if ($("admin-painel")) $("admin-painel").hidden = true;
    if ($("admin-login")) $("admin-login").hidden = false;
  });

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
