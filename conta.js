// ORION CLIPS — pagina "Minha conta".
//
// Cadastro/login pelo Supabase Auth (REST), sessao guardada no
// navegador (localStorage). Depois de entrar, quem manda na
// situacao da conta e a Edge Function "conta" (acao "status"):
// ela devolve plano, validade e o link de download da ultima
// versao. Conta nova assina o Plano Fundador para liberar.
// Assinar/renovar chama a Edge Function "pagamento-criar" e
// redireciona para o checkout que ela devolver.
//
// Regra de ouro: o visitante NUNCA ve erro cru (nem em ingles,
// nem codigo). Toda falha vira uma frase em portugues simples.
"use strict";

(function () {
  var CFG = (typeof window !== "undefined" && window.ORION_CONFIG) || {};
  var SUPABASE_URL = String(CFG.SUPABASE_URL || "").replace(/\/+$/, "");
  var SUPABASE_CHAVE = String(CFG.SUPABASE_CHAVE || "");
  var CHAVE_SESSAO = "orion_site_sessao";

  function $(id) { return document.getElementById(id); }

  // ==========================================================
  // Sessao no navegador
  // ==========================================================
  function guardarSessao(sessao) {
    try { localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao)); }
    catch (e) { /* navegador sem armazenamento: segue so nesta aba */ }
  }
  function lerSessao() {
    try {
      var bruto = localStorage.getItem(CHAVE_SESSAO);
      if (!bruto) return null;
      var s = JSON.parse(bruto);
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }
  function apagarSessao() {
    try { localStorage.removeItem(CHAVE_SESSAO); } catch (e) {}
  }
  // Aceita a resposta do Auth (signup/login/refresh/OAuth) e
  // normaliza para o formato guardado.
  function sessaoDaResposta(dados, usuarioAnterior) {
    if (!dados || !dados.access_token) return null;
    var expira = dados.expires_at ||
      (dados.expires_in ? Math.floor(Date.now() / 1000) + Number(dados.expires_in) : 0);
    return {
      access_token: dados.access_token,
      refresh_token: dados.refresh_token || "",
      expires_at: expira,
      user: dados.user || usuarioAnterior || null
    };
  }

  // ==========================================================
  // Chamadas ao Supabase (Auth + Edge Functions)
  // ==========================================================
  // A chave publishable vai SO no cabecalho apikey; quem prova
  // quem e a pessoa e o Bearer com o token da sessao dela.
  async function chamar(caminho, opcoes) {
    opcoes = opcoes || {};
    var cabecalhos = {
      "apikey": SUPABASE_CHAVE,
      "Content-Type": "application/json"
    };
    if (opcoes.token) cabecalhos["Authorization"] = "Bearer " + opcoes.token;
    var resp;
    try {
      resp = await fetch(SUPABASE_URL + caminho, {
        method: opcoes.metodo || "POST",
        headers: cabecalhos,
        body: opcoes.corpo == null ? undefined : JSON.stringify(opcoes.corpo)
      });
    } catch (e) {
      throw new Error("Não consegui falar com o servidor. Confira sua " +
        "internet e tente de novo em instantes.");
    }
    var dados = {};
    try { dados = await resp.json(); } catch (e) { dados = {}; }
    dados._status = resp.status;
    return dados;
  }

  function chamarFuncao(nome, corpo, token) {
    return chamar("/functions/v1/" + nome, { corpo: corpo || {}, token: token });
  }

  // Traduz o erro do Auth para portugues simples (nunca mostra o cru).
  function mensagemErroAuth(dados, contexto) {
    var codigo = String((dados && (dados.error_code || dados.code ||
      dados.error)) || "").toLowerCase();
    var texto = String((dados && (dados.msg || dados.message ||
      dados.error_description)) || "").toLowerCase();
    var status = dados && dados._status;

    if (status === 429 || codigo.indexOf("rate") >= 0 ||
        texto.indexOf("rate limit") >= 0 || texto.indexOf("too many") >= 0) {
      return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
    }
    if (codigo === "invalid_credentials" ||
        texto.indexOf("invalid login credentials") >= 0) {
      return "E-mail ou senha não conferem. Confira os dois e tente de novo. " +
        "Se você criou a conta pelo Google, use o botão “Continuar com o Google”.";
    }
    if (codigo === "email_not_confirmed" ||
        texto.indexOf("email not confirmed") >= 0) {
      return "Seu e-mail ainda não foi confirmado. Abra a mensagem que " +
        "enviamos para ele, clique no link de confirmação e depois entre aqui.";
    }
    if (codigo === "user_already_exists" || codigo === "email_exists" ||
        texto.indexOf("already registered") >= 0 ||
        texto.indexOf("already been registered") >= 0) {
      return "Já existe uma conta com esse e-mail. Use a aba “Já tenho conta” " +
        "para entrar — ou o botão do Google, se foi assim que você se cadastrou.";
    }
    if (codigo === "weak_password" || texto.indexOf("password") >= 0 &&
        (texto.indexOf("weak") >= 0 || texto.indexOf("at least") >= 0)) {
      return "Essa senha é fraca demais. Use pelo menos 8 caracteres, " +
        "misturando letras e números.";
    }
    if (texto.indexOf("invalid email") >= 0 || codigo === "validation_failed") {
      return "Confira o e-mail: ele não parece válido.";
    }
    if (codigo === "signup_disabled" || texto.indexOf("signups not allowed") >= 0) {
      return "O cadastro está temporariamente fechado. Chama a gente no " +
        "WhatsApp que a gente te ajuda a entrar.";
    }
    if (contexto === "cadastro") {
      return "Não consegui criar sua conta agora. Confira os dados e tente " +
        "de novo; se continuar, chama a gente no WhatsApp.";
    }
    return "Não consegui entrar agora. Confira os dados e tente de novo; " +
      "se continuar, chama a gente no WhatsApp.";
  }

  // Renova o token se ele estiver vencido (ou quase). Devolve a
  // sessao valida ou null (a pessoa precisa entrar de novo).
  async function sessaoValida() {
    var sessao = lerSessao();
    if (!sessao) return null;
    var agora = Math.floor(Date.now() / 1000);
    if (!sessao.expires_at || sessao.expires_at > agora + 60) return sessao;
    if (!sessao.refresh_token) { apagarSessao(); return null; }
    var dados = await chamar("/auth/v1/token?grant_type=refresh_token",
      { corpo: { refresh_token: sessao.refresh_token } });
    var nova = sessaoDaResposta(dados, sessao.user);
    if (!nova) { apagarSessao(); return null; }
    guardarSessao(nova);
    return nova;
  }

  async function buscarUsuario(sessao) {
    if (sessao.user && sessao.user.email) return sessao.user;
    var dados = await chamar("/auth/v1/user",
      { metodo: "GET", token: sessao.access_token });
    if (dados && dados.email) {
      sessao.user = dados;
      guardarSessao(sessao);
      return dados;
    }
    return sessao.user || null;
  }

  // ==========================================================
  // Interpretacao da resposta da funcao "conta"
  // (aceita os nomes de campo mais provaveis, sem quebrar se o
  // servidor mudar um nome ou outro)
  // ==========================================================
  function primeiro(dados, nomes) {
    for (var i = 0; i < nomes.length; i++) {
      var v = dados ? dados[nomes[i]] : undefined;
      if (v !== undefined && v !== null && v !== "") return v;
    }
    return undefined;
  }
  function interpretarConta(dados) {
    dados = dados || {};
    var planoBruto = String(primeiro(dados,
      ["plano", "plan", "tipo_plano", "plano_nome"]) || "").toLowerCase();
    var estadoBruto = String(primeiro(dados,
      ["estado", "status", "situacao", "plano_estado"]) || "").toLowerCase();

    var ehTeste = planoBruto.indexOf("teste") >= 0 ||
      planoBruto.indexOf("trial") >= 0 ||
      estadoBruto.indexOf("teste") >= 0 ||
      estadoBruto.indexOf("trial") >= 0 ||
      dados.teste === true || dados.em_teste === true;

    var ativo;
    if (typeof dados.ativo === "boolean") ativo = dados.ativo;
    else if (typeof dados.plano_ativo === "boolean") ativo = dados.plano_ativo;
    else if (typeof dados.liberado === "boolean") ativo = dados.liberado;
    else {
      ativo = ["ativo", "ativa", "teste", "trial", "vigente", "liberado"]
        .indexOf(estadoBruto) >= 0;
    }
    var vencido = !ativo && (estadoBruto.indexOf("venc") >= 0 ||
      estadoBruto.indexOf("expir") >= 0 ||
      estadoBruto.indexOf("cancel") >= 0 ||
      estadoBruto.indexOf("inativ") >= 0 ||
      planoBruto !== "" || dados.ja_teve_plano === true ||
      dados.teste_usado === true);

    var download = primeiro(dados,
      ["download_url", "instalador_url", "url_download", "download"]);
    if (download && typeof download === "object") {
      var versaoObj = download.versao || download.version;
      download = download.url || download.href || "";
      if (versaoObj && !dados.versao) dados.versao = versaoObj;
    }

    var computador = primeiro(dados,
      ["computador", "computador_ativo", "dispositivo", "dispositivo_ativo"]);
    if (computador && typeof computador === "object") {
      computador = computador.nome || computador.name || "1 computador";
    }

    return {
      ok: dados.ok !== false,
      mensagem: typeof dados.mensagem === "string" ? dados.mensagem : "",
      nome: primeiro(dados, ["nome", "name"]) || "",
      email: primeiro(dados, ["email"]) || "",
      planoBruto: planoBruto,
      ehTeste: ehTeste,
      ativo: ativo,
      vencido: vencido,
      validade: primeiro(dados, ["valida_ate", "validade", "validade_ate", "valido_ate",
        "expira_em", "vencimento", "plano_validade", "fim", "ate"]) || "",
      diasRestantes: primeiro(dados,
        ["dias_restantes", "dias", "dias_restante"]),
      downloadUrl: typeof download === "string" ? download : "",
      versao: primeiro(dados, ["versao", "version"]) || "",
      computador: computador ? String(computador) : "",
      papel: String(primeiro(dados, ["papel", "role"]) || "cliente")
        .toLowerCase()
    };
  }

  // O banco guarda o plano sem acento ("padrao"); na tela vai bonito.
  function nomePlanoExibicao(planoBruto) {
    var nomes = {
      "padrao": "Padrão",
      "fundador": "Plano Fundador",
      "plano fundador": "Plano Fundador",
      "teste": "Acesso temporário",
      "mensal": "Mensal",
      "anual": "Anual"
    };
    var chave = String(planoBruto || "").trim().toLowerCase();
    if (nomes[chave]) return nomes[chave];
    return chave ? chave.charAt(0).toUpperCase() + chave.slice(1) : "";
  }

  function formatarValidade(valor) {
    if (!valor) return "";
    var data = new Date(valor);
    if (isNaN(data.getTime())) {
      var m = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
    }
    return data.toLocaleDateString("pt-BR",
      { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  // ==========================================================
  // Tela
  // ==========================================================
  var modo = "entrar"; // ou "cadastrar"
  var ocupado = false;

  function mostrarTela(id) {
    ["tela-carregando", "tela-entrar", "tela-conta"].forEach(function (t) {
      var el = $(t);
      if (el) el.hidden = t !== id;
    });
    var logado = id === "tela-conta";
    document.body.classList.toggle("painel-logado", logado);
    var subtitulo = $("subtitulo-cadastro");
    if (subtitulo) subtitulo.hidden = logado;
    var titulo = $("titulo-conta");
    if (titulo) titulo.textContent = logado ? "Painel do cliente" : "Minha conta";
  }
  function aviso(id, texto, tipo) {
    var el = $(id);
    if (!el) return;
    el.textContent = texto || "";
    el.className = "aviso" + (texto ? " " + (tipo || "erro") : "");
  }
  function definirModo(novo) {
    modo = novo;
    var cadastrar = modo === "cadastrar";
    $("aba-entrar").setAttribute("aria-selected", String(!cadastrar));
    $("aba-cadastrar").setAttribute("aria-selected", String(cadastrar));
    $("campo-nome").hidden = !cadastrar;
    $("campo-senha2").hidden = !cadastrar;
    $("senha").setAttribute("autocomplete",
      cadastrar ? "new-password" : "current-password");
    $("senha").placeholder = cadastrar
      ? "Pelo menos 8 caracteres, com letras e números" : "Sua senha";
    $("botao-enviar").textContent = cadastrar
      ? "Criar conta" : "Entrar no painel";
    aviso("aviso-entrar", "");
  }

  function nomeDaPessoa(usuario, conta) {
    if (conta && conta.nome) return conta.nome;
    var meta = (usuario && usuario.user_metadata) || {};
    return meta.nome || meta.name || meta.full_name || "";
  }

  function desenharConta(usuario, conta) {
    aviso("aviso-conta", "");
    var nome = nomeDaPessoa(usuario, conta);
    var email = (usuario && usuario.email) || conta.email || "";
    $("saudacao").textContent = nome
      ? "Olá, " + String(nome).split(" ")[0] + "!" : "Sua conta";
    $("conta-email").textContent = email;

    var preco = CFG.PLANO_PRECO_TEXTO || "R$ 49,50";
    var estado = $("estado-plano");
    var baixar = $("botao-baixar");
    var assinar = $("botao-assinar");
    var trocarPc = $("botao-trocar-pc");
    var ajuda = $("ajuda-instalacao");
    var texto = $("texto-estado");

    estado.hidden = false;
    $("plano-nome").textContent =
      nomePlanoExibicao(conta.planoBruto) ||
      (CFG.PLANO_NOME || "Plano Fundador");

    var situacao = $("plano-situacao");
    if (conta.ativo && conta.ehTeste) {
      situacao.textContent = "Teste ativo";
      situacao.className = "etiqueta teste";
    } else if (conta.ativo) {
      situacao.textContent = "Ativo";
      situacao.className = "etiqueta ativo";
    } else if (conta.vencido) {
      situacao.textContent = "Vencido";
      situacao.className = "etiqueta vencido";
    } else {
      situacao.textContent = "Sem plano ativo";
      situacao.className = "etiqueta vencido";
    }

    var validadeTexto = formatarValidade(conta.validade);
    $("linha-validade").hidden = !validadeTexto;
    if (validadeTexto) {
      $("validade-rotulo").textContent = conta.ativo
        ? (conta.ehTeste ? "Teste válido até" : "Válido até") : "Venceu em";
      $("plano-validade").textContent = validadeTexto;
    }
    var dias = Number(conta.diasRestantes);
    var temDias = conta.ativo && conta.diasRestantes !== undefined &&
      !isNaN(dias);
    $("linha-dias").hidden = !temDias;
    if (temDias) {
      $("plano-dias").textContent = dias <= 0 ? "último dia"
        : dias === 1 ? "1 dia" : dias + " dias";
    }
    $("linha-computador").hidden = !conta.computador;
    if (conta.computador) $("plano-computador").textContent = conta.computador;

    // Download: so com plano ativo ou teste valendo.
    if (conta.ativo && conta.downloadUrl) {
      baixar.href = conta.downloadUrl;
      baixar.textContent = conta.versao
        ? "Baixar o ORION CLIPS (versão " + conta.versao + ")"
        : "Baixar o ORION CLIPS";
      baixar.hidden = false;
      ajuda.hidden = false;
      var versaoEl = $("versao-download");
      versaoEl.textContent = conta.versao
        ? "Você vai baixar a versão " + conta.versao + ", a mais recente publicada."
        : "";
      versaoEl.hidden = !conta.versao;
    } else {
      baixar.hidden = true;
      ajuda.hidden = true;
      $("versao-download").hidden = true;
    }

    // Assinar/renovar: sempre disponivel (no teste, para ja garantir;
    // ativo pago, para renovar; vencido, para voltar).
    assinar.hidden = false;
    assinar.textContent = (conta.ativo && !conta.ehTeste)
      ? "Renovar por mais um mês — " + preco
      : "Assinar o " + (CFG.PLANO_NOME || "Plano Fundador") + " — " + preco + "/mês";

    trocarPc.hidden = !(conta.ativo || conta.computador);

    // Aulas: beneficio de cliente — so com plano ativo (o
    // administrador tambem ve, para testar o curso que cadastrou).
    var aulas = $("aulas-ao-vivo");
    if (aulas) {
      // Cadastro nao e acesso pago: sem plano ativo, nem o menu
      // Aulas aparece (e o servidor nao devolve curso nenhum).
      var podeAulas = conta.ativo || conta.papel === "admin";
      aulas.hidden = !podeAulas;
      if ($("nav-aulas")) $("nav-aulas").hidden = !podeAulas;
      if (podeAulas && window.ORION_SITE &&
          window.ORION_SITE.montarAulasAoVivo) {
        window.ORION_SITE.montarAulasAoVivo();
      }
      if (podeAulas) carregarCursosGravados();
    }

    if (conta.mensagem) {
      texto.textContent = conta.mensagem;
    } else if (conta.ativo && conta.ehTeste) {
      texto.textContent = "Seu acesso está valendo. Baixe o programa e " +
        "entre com este e-mail e senha ou pelo botão Continuar com o Google.";
    } else if (conta.ativo) {
      texto.textContent = "Seu plano está ativo. Baixe sempre a última versão " +
        "por aqui e entre no programa com este e-mail e senha ou pelo botão Continuar com o Google.";
    } else if (conta.vencido) {
      texto.textContent = "Seu acesso venceu. Assine o Plano Fundador para " +
        "voltar a usar o programa e baixar a última versão.";
    } else {
      texto.textContent = "Você já entrou na conta. Sem plano ativo, aqui " +
        "só dá para assinar: assine o Plano Fundador para liberar o programa " +
        "e o download da última versão. No programa, entre com a mesma conta " +
        "pelo botão Continuar com o Google, sem senha nova.";
    }
    if (conta.ativo && !conta.downloadUrl) {
      aviso("aviso-conta",
        "Seu acesso está liberado, mas o link de download não veio agora. " +
        "Toque em “Atualizar situação da conta” ou chama a gente no WhatsApp.",
        "info");
    }
    // Status da conta (1.0.39): resumo rapido no painel do cliente.
    if ($("status-plano")) {
      $("status-plano").textContent =
        $("plano-nome").textContent + " · " + situacao.textContent;
      $("status-validade").textContent = validadeTexto
        ? validadeTexto + (temDias
            ? " (" + $("plano-dias").textContent + " restantes)" : "")
        : "—";
      $("status-computador").textContent = conta.computador ||
        "nenhum ainda (entra no programa para ativar)";
      $("status-versao").textContent = conta.versao
        ? "v" + conta.versao + " (a mais recente)"
        : "—";
    }
    if ($("banner-saudacao")) $("banner-saudacao").textContent =
      nome ? "Olá, " + String(nome).split(" ")[0] + "!" : "Olá!";
    if ($("banner-plano")) $("banner-plano").textContent =
      $("plano-nome").textContent;
    if ($("banner-plano-estado")) $("banner-plano-estado").textContent =
      situacao.textContent + (validadeTexto
        ? " · válido até " + validadeTexto : "");
    if ($("stat-plano")) $("stat-plano").textContent =
      $("plano-nome").textContent;
    if ($("stat-situacao")) $("stat-situacao").textContent =
      situacao.textContent;
    if ($("stat-validade")) $("stat-validade").textContent =
      validadeTexto || "—";
    if ($("stat-dias")) $("stat-dias").textContent = temDias
      ? $("plano-dias").textContent + " restantes" : "—";
    if ($("stat-computador")) $("stat-computador").textContent =
      conta.computador || "nenhum ainda";
    if ($("stat-versao")) $("stat-versao").textContent = conta.versao
      ? "v" + conta.versao : "—";
    if ($("painel-inicial")) $("painel-inicial").textContent =
      (nome || email || "O").trim().charAt(0).toUpperCase();
    aplicarPapel(usuario, conta, nome, email);
    mostrarTela("tela-conta");
    try { window.dispatchEvent(new Event("orion-login")); } catch (e) {}
    irParaSecao(secaoDoEndereco());
  }


  // Cursos gravados (1.0.45): o servidor so devolve a lista (e o
  // link do YouTube nao listado) para plano ativo ou administrador.
  // Titulo e o que o Pedro descreveu no cadastro, sem trocar nada.
  var cursosCarregados = false;
  async function carregarCursosGravados() {
    var caixa = $("cursos-gravados");
    if (!caixa || cursosCarregados) return;
    var vazio = $("gravacoes-vazio");
    try {
      var sessao = lerSessao();
      if (!sessao) throw new Error("sem sessao");
      var dados = await chamarFuncao("conta", { acao: "cursos" },
        sessao.access_token);
      var cursos = (dados && dados.ok && Array.isArray(dados.cursos))
        ? dados.cursos : [];
      caixa.innerHTML = "";
      cursos.forEach(function (curso) {
        var id = String(curso.youtube_id || "");
        if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
        var bloco = document.createElement("article");
        bloco.className = "curso-gravado";
        var titulo = document.createElement("h4");
        titulo.textContent = curso.titulo || "Videoaula";
        bloco.appendChild(titulo);
        if (curso.descricao) {
          var desc = document.createElement("p");
          desc.className = "muda";
          desc.textContent = curso.descricao;
          bloco.appendChild(desc);
        }
        var video = document.createElement("div");
        video.className = "video-caixa";
        var iframe = document.createElement("iframe");
        iframe.src = "https://www.youtube-nocookie.com/embed/" + id +
          "?rel=0";
        iframe.title = titulo.textContent;
        iframe.allow = "accelerometer; autoplay; encrypted-media; " +
          "picture-in-picture";
        iframe.allowFullscreen = true;
        iframe.loading = "lazy";
        video.appendChild(iframe);
        bloco.appendChild(video);
        caixa.appendChild(bloco);
      });
      cursosCarregados = !!(dados && dados.ok);
      if (vazio) vazio.hidden = caixa.children.length > 0;
    } catch (e) {
      caixa.innerHTML = "";
      if (vazio) vazio.hidden = false;
    }
  }

  // Selo de papel + Administracao em destaque (1.0.43). Quem manda
  // e o servidor (funcao conta devolve o papel); aqui so mostra.
  // Papel nao reconhecido nunca some em silencio: se a pessoa veio
  // pelo endereco da Administracao, a secao abre explicando.
  function aplicarPapel(usuario, conta, nome, email) {
    var papel = conta.papel || "cliente";
    window.ORION_PAPEL = papel;
    var rotulos = { admin: "Administrador", assistente: "Assistente",
      cliente: "Cliente" };
    var selo = $("selo-papel");
    if (selo) {
      selo.textContent = rotulos[papel] || "Cliente";
      selo.className = "selo-papel papel-" + (rotulos[papel] ? papel : "cliente");
    }
    if ($("painel-nome")) $("painel-nome").textContent = nome || "Sua conta";
    if ($("painel-email")) $("painel-email").textContent = email || "";
    var ehEquipe = papel === "admin" || papel === "assistente";
    var nav = $("nav-administracao");
    if (nav) nav.hidden = !ehEquipe;
    if ($("menu-admin-itens")) $("menu-admin-itens").hidden = !ehEquipe;
    // Nao misturar papeis: assistente atende a fila; clientes,
    // equipe/permissoes e financeiro sao so do administrador
    // (o servidor tambem barra, aqui so nao mostra o que nao abre).
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-so-admin]"), function (el) {
        el.hidden = papel !== "admin";
      });
    var secao = $("administracao-painel");
    if (secao) secao.hidden = !ehEquipe;
    if (secao && !ehEquipe &&
        location.hash === "#administracao-painel") {
      secao.hidden = false;
      aviso("admin-sem-acesso",
        "Esta conta entrou como " + (rotulos[papel] || "cliente") +
        ", sem papel de administrador reconhecido pelo servidor, " +
        "por isso a Administração não abre aqui. Se você é o " +
        "administrador, confira se entrou com o e-mail certo; " +
        "continuando assim, fale com a assistência.", "info");
    }
  }

  // Menu lateral do painel unico: uma secao por vez, sem recarregar.
  function secaoDoEndereco() {
    var mapa = { "#administracao-painel": "administracao",
      "#parceiro": "parceiro", "#reembolso": "parceiro",
      "#assistencia-cliente": "assistencia",
      "#aulas-ao-vivo": "aulas" };
    return mapa[location.hash] || "visao-geral";
  }
  function irParaSecao(secao) {
    var botoes = document.querySelectorAll("[data-ir-secao]");
    var existe = false;
    Array.prototype.forEach.call(botoes, function (b) {
      if (b.getAttribute("data-ir-secao") === secao && !b.hidden) {
        existe = true;
      }
    });
    if (!existe && secao !== "administracao") secao = "visao-geral";
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-painel-secao]"), function (el) {
        el.classList.toggle("secao-oculta",
          el.getAttribute("data-painel-secao") !== secao);
      });
    Array.prototype.forEach.call(botoes, function (b) {
      if (b.getAttribute("data-ir-secao") === secao) {
        b.setAttribute("aria-current", "page");
      } else b.removeAttribute("aria-current");
    });
  }
  // Menu escondido no celular (imagem aprovada pelo Pedro): o
  // botao Menu abre a lateral deslizando por cima, com o fundo
  // escurecido atras; fecha no X, tocando fora, no Esc ou ao
  // escolher um item. No PC nada disso aparece e a lateral fica
  // fixa. Administracao continua so para quem tem acesso: quem
  // nao e da equipe nem ve o titulo nem os itens (hidden).
  function fecharMenuCelular() {
    document.body.classList.remove("menu-celular-aberto");
    if ($("menu-celular-fundo")) $("menu-celular-fundo").hidden = true;
    var abrir = $("menu-celular-abrir");
    if (abrir) abrir.setAttribute("aria-expanded", "false");
  }
  function abrirMenuCelular() {
    document.body.classList.add("menu-celular-aberto");
    if ($("menu-celular-fundo")) $("menu-celular-fundo").hidden = false;
    var abrir = $("menu-celular-abrir");
    if (abrir) abrir.setAttribute("aria-expanded", "true");
    var fechar = $("menu-celular-fechar");
    if (fechar) fechar.focus();
  }
  function rotularSecaoCelular(texto) {
    if ($("menu-celular-secao") && texto) {
      $("menu-celular-secao").textContent = texto.trim();
    }
  }
  function ligarMenuCelular() {
    if ($("menu-celular-abrir")) {
      $("menu-celular-abrir").addEventListener("click", abrirMenuCelular);
    }
    if ($("menu-celular-fechar")) {
      $("menu-celular-fechar").addEventListener("click", fecharMenuCelular);
    }
    if ($("menu-celular-fundo")) {
      $("menu-celular-fundo").addEventListener("click", fecharMenuCelular);
    }
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") fecharMenuCelular();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 860) fecharMenuCelular();
    });
  }
  function ligarMenuPainel() {
    ligarMenuCelular();
    // Administracao separada como projetado: um assunto por vez
    // (fila, clientes, equipe, parceiros, cursos, resumo), nada
    // misturado numa pagina comprida.
    function mostrarAdminSecao(id) {
      Array.prototype.forEach.call(
        document.querySelectorAll("[data-admin-secao]"), function (el) {
          var escolhida = el.getAttribute("data-admin-secao") === id;
          el.classList.toggle("secao-oculta", !escolhida);
          // Secao escolhida nunca abre vazia: se um erro anterior
          // escondeu o cartao e a conta e admin, mostra de novo.
          if (escolhida && el.hidden &&
              window.ORION_PAPEL === "admin") el.hidden = false;
        });
      var alvo = document.querySelector(
        '[data-admin-secao="' + id + '"]');
      if (alvo && alvo.hidden) {
        aviso("admin-sem-acesso",
          "Esta parte da Administração é só do administrador. " +
          "Se você é o administrador, confira se entrou com o " +
          "e-mail certo e recarregue a página.", "info");
      }
      Array.prototype.forEach.call(
        document.querySelectorAll("[data-admin-ir]"), function (b) {
          if (b.getAttribute("data-admin-ir") === id) {
            b.setAttribute("aria-current", "page");
          } else b.removeAttribute("aria-current");
        });
    }
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-admin-ir]"), function (b) {
        b.addEventListener("click", function () {
          irParaSecao("administracao");
          mostrarAdminSecao(b.getAttribute("data-admin-ir"));
          rotularSecaoCelular(b.textContent);
          fecharMenuCelular();
        });
      });
    mostrarAdminSecao("admin-resumo-cartao");
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-ir-secao]"), function (b) {
        b.addEventListener("click", function () {
          irParaSecao(b.getAttribute("data-ir-secao"));
          // O botao da propaganda ("Ver meu link") leva ao Parceiro.
          rotularSecaoCelular(
            b.getAttribute("data-ir-secao") === "parceiro"
              ? "Parceiro" : b.textContent);
          fecharMenuCelular();
        });
      });
  }

  // Busca a situacao na funcao "conta".
  async function carregarConta(mensagemSucesso) {
    var sessao = await sessaoValida();
    if (!sessao) {
      mostrarTela("tela-entrar");
      aviso("aviso-entrar",
        "Sua sessão venceu. Entre de novo para continuar.", "info");
      return;
    }
    var dados = await chamarFuncao("conta", { acao: "status", codigo_indicacao: (function(){try{return localStorage.getItem("orion_ref")||"";}catch(e){return "";}})() },
      sessao.access_token);
    if (dados._status === 401) {
      // Token recusado: tenta renovar uma vez antes de desistir.
      apagarSessao();
      var renovada = null;
      if (sessao.refresh_token) {
        var r = await chamar("/auth/v1/token?grant_type=refresh_token",
          { corpo: { refresh_token: sessao.refresh_token } });
        renovada = sessaoDaResposta(r, sessao.user);
      }
      if (renovada) {
        guardarSessao(renovada);
        dados = await chamarFuncao("conta", { acao: "status", codigo_indicacao: (function(){try{return localStorage.getItem("orion_ref")||"";}catch(e){return "";}})() },
          renovada.access_token);
        sessao = renovada;
      }
    }
    if (dados._status === 401 || dados._status === 403) {
      apagarSessao();
      mostrarTela("tela-entrar");
      aviso("aviso-entrar",
        "Sua sessão venceu. Entre de novo para continuar.", "info");
      return;
    }
    var conta = interpretarConta(dados);
    if (!conta.ok) {
      throw new Error(conta.mensagem ||
        "Não consegui conferir a situação da sua conta agora. " +
        "Tente de novo em instantes ou chama a gente no WhatsApp.");
    }
    var usuario = await buscarUsuario(sessao);
    desenharConta(usuario, conta);
    if (mensagemSucesso) aviso("aviso-conta", mensagemSucesso, "ok");
  }

  // ==========================================================
  // Acoes
  // ==========================================================
  async function enviarFormulario(ev) {
    ev.preventDefault();
    if (ocupado) return;
    var email = $("email").value.trim();
    var senha = $("senha").value;
    aviso("aviso-entrar", "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      aviso("aviso-entrar", "Confira o e-mail: ele não parece válido.");
      $("email").focus();
      return;
    }
    if (modo === "cadastrar") {
      var nome = $("nome").value.trim();
      if (nome.length < 2) {
        aviso("aviso-entrar", "Escreva seu nome.");
        $("nome").focus();
        return;
      }
      if (senha.length < 8) {
        aviso("aviso-entrar", "Senha muito curta: use pelo menos 8 " +
          "caracteres, misturando letras e números.");
        $("senha").focus();
        return;
      }
      if (senha !== $("senha2").value) {
        aviso("aviso-entrar", "As duas senhas não são iguais. Confira e tente de novo.");
        $("senha2").focus();
        return;
      }
    } else if (!senha) {
      aviso("aviso-entrar", "Digite sua senha.");
      $("senha").focus();
      return;
    }

    ocupado = true;
    var botao = $("botao-enviar");
    var textoBotao = botao.textContent;
    botao.disabled = true;
    botao.textContent = modo === "cadastrar" ? "Criando sua conta…" : "Entrando…";
    try {
      if (modo === "cadastrar") {
        var dadosCadastro = await chamar("/auth/v1/signup", {
          corpo: { email: email, password: senha,
                   data: { nome: $("nome").value.trim() } }
        });
        var sessaoNova = sessaoDaResposta(dadosCadastro);
        if (sessaoNova) {
          guardarSessao(sessaoNova);
          $("senha").value = ""; $("senha2").value = "";
          await carregarConta("Conta criada! Assine o Plano Fundador " +
            "para liberar o programa e o download.");
          return;
        }
        // Sem sessao na resposta: ou precisa confirmar o e-mail,
        // ou a conta ja existia (o Supabase nao entrega isso de
        // bandeja, para nao vazar quem ja e cadastrado).
        var identidades = dadosCadastro.user &&
          dadosCadastro.user.identities;
        if (dadosCadastro._status < 400 &&
            (!identidades || identidades.length === 0)) {
          definirModo("entrar");
          aviso("aviso-entrar",
            "Esse e-mail já tem conta por aqui. Entre com sua senha — ou " +
            "pelo botão do Google, se foi assim que você se cadastrou.", "info");
          return;
        }
        if (dadosCadastro._status < 400) {
          definirModo("entrar");
          aviso("aviso-entrar",
            "Conta criada! Enviamos um link de confirmação para o seu " +
            "e-mail: clique nele e depois entre aqui para assinar e liberar o programa.",
            "ok");
          return;
        }
        aviso("aviso-entrar", mensagemErroAuth(dadosCadastro, "cadastro"));
      } else {
        var dadosLogin = await chamar(
          "/auth/v1/token?grant_type=password",
          { corpo: { email: email, password: senha } });
        var sessao = sessaoDaResposta(dadosLogin);
        if (!sessao) {
          aviso("aviso-entrar", mensagemErroAuth(dadosLogin, "entrar"));
          return;
        }
        guardarSessao(sessao);
        $("senha").value = "";
        await carregarConta();
      }
    } catch (e) {
      aviso("aviso-entrar", e.message);
    } finally {
      ocupado = false;
      botao.disabled = false;
      botao.textContent = textoBotao;
    }
  }

  function entrarComGoogle() {
    // Volta para esta mesma pagina; o retorno PKCE vem como
    // ?code=... na URL (sem #) e e tratado em
    // tratarRetornoGoogle(). O endereco desta pagina precisa estar
    // liberado no Supabase (Authentication > URL Configuration >
    // Redirect URLs), com e sem www.
    var destino;
    try { destino = new URL("conta", location.href).href; }
    catch (e) { destino = location.href.split("#")[0]; }
    // PKCE: so este navegador, com o verifier guardado, troca o
    // codigo por sessao. Link com token de outra pessoa nao loga.
    var verifier = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(function (b) { return "0123456789abcdef"[b % 16]; }).join("") +
      Date.now().toString(36);
    sessionStorage.setItem("orion_pkce_verifier", verifier);
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
      .then(function (hash) {
        var challenge = btoa(String.fromCharCode.apply(null,
          Array.from(new Uint8Array(hash))))
          .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        location.href = SUPABASE_URL +
          "/auth/v1/authorize?provider=google&flow_type=pkce" +
          "&code_challenge=" + challenge +
          "&code_challenge_method=s256" +
          "&redirect_to=" + encodeURIComponent(destino);
      });
  }

  // Retorno do Google (PKCE): ?code=... na query, SEM hash.
  // Se a pessoa cancelou / algo falhou, o erro pode vir na query
  // (?error=... / ?error_code=...) ou no hash (#error=...).
  // Token solto no endereco nao e mais aceito (login forcado): so o
  // codigo PKCE, trocado com o verifier deste navegador, entra.
  function limparRetornoGoogle(busca) {
    ["code", "error", "error_code", "error_description"].forEach(
      function (chave) { busca.delete(chave); });
    var resto = busca.toString();
    history.replaceState(null, "",
      location.pathname + (resto ? "?" + resto : ""));
  }
  function falharRetornoGoogle() {
    mostrarTela("tela-entrar");
    aviso("aviso-entrar",
      "O login com o Google não foi concluído. Tente de novo pelo " +
      "botão do Google ou entre com e-mail e senha.");
  }
  function tratarRetornoGoogle() {
    var busca = new URLSearchParams(location.search || "");
    var hash = new URLSearchParams(
      (location.hash || "").replace(/^#/, ""));
    if (busca.get("error") || busca.get("error_code") ||
        hash.get("error") || hash.get("error_code")) {
      limparRetornoGoogle(busca);
      falharRetornoGoogle();
      return true;
    }
    var codigo = busca.get("code");
    if (codigo) {
      var verifier = null;
      try { verifier = sessionStorage.getItem("orion_pkce_verifier"); }
      catch (e) { verifier = null; }
      limparRetornoGoogle(busca);
      if (!verifier) {
        // Voltou num navegador/aba sem o verifier (ex.: abriu o
        // retorno em outro lugar): avisa em vez de cair no inicio.
        falharRetornoGoogle();
        return true;
      }
      try { sessionStorage.removeItem("orion_pkce_verifier"); }
      catch (e) {}
      mostrarTela("tela-carregando");
      fetch(SUPABASE_URL + "/auth/v1/token?grant_type=pkce", {
        method: "POST",
        headers: { "Content-Type": "application/json",
          apikey: SUPABASE_CHAVE },
        body: JSON.stringify({ auth_code: codigo,
          code_verifier: verifier })
      }).then(function (r) { return r.json(); })
        .then(function (dados) {
          var sessao = sessaoDaResposta(dados);
          if (!sessao) { falharRetornoGoogle(); return; }
          guardarSessao(sessao);
          return carregarConta().catch(function (e) {
            mostrarTela("tela-conta");
            aviso("aviso-conta", e.message);
          });
        }).catch(function () { falharRetornoGoogle(); });
      return true;
    }
    if (hash.get("access_token")) {
      // Token solto no endereco nao e mais aceito (login forcado).
      limparRetornoGoogle(busca);
      return false;
    }
    return false;
  }

  async function assinar() {
    if (ocupado) return;
    ocupado = true;
    var botao = $("botao-assinar");
    var textoBotao = botao.textContent;
    botao.disabled = true;
    botao.textContent = "Preparando o pagamento…";
    aviso("aviso-conta", "");
    try {
      var sessao = await sessaoValida();
      if (!sessao) {
        mostrarTela("tela-entrar");
        aviso("aviso-entrar", "Sua sessão venceu. Entre de novo para assinar.", "info");
        return;
      }
      var dados = await chamarFuncao("pagamento-criar", { cupom: (document.getElementById("cupom-assinatura")||{}).value || "" }, sessao.access_token);
      var url = primeiro(dados, ["checkout_url", "url_checkout", "url",
        "link", "init_point", "checkout"]);
      if (url && typeof url === "object") url = url.url || url.href;
      if (dados.ok !== false && typeof url === "string" &&
          /^https:\/\//i.test(url)) {
        aviso("aviso-conta",
          "Estamos te levando para a página segura de pagamento…", "info");
        location.href = url;
        return;
      }
      var mensagem = (typeof dados.mensagem === "string" && dados.mensagem) || "";
      if (/não configurado|nao configurado/i.test(mensagem)) {
        mensagem = "O pagamento online está sendo preparado e ainda não " +
          "abriu por aqui. Seu plano atual continua valendo normalmente; " +
          "se precisar renovar agora, chama a gente no WhatsApp.";
      }
      aviso("aviso-conta", mensagem ||
        "Não consegui abrir o pagamento agora. Tente de novo em instantes " +
        "ou chama a gente no WhatsApp que a gente resolve com você.", "info");
    } catch (e) {
      aviso("aviso-conta", e.message, "info");
    } finally {
      ocupado = false;
      botao.disabled = false;
      botao.textContent = textoBotao;
    }
  }

  async function trocarComputador() {
    if (ocupado) return;
    var confirmou = confirm(
      "Trocar de computador?\n\n" +
      "O computador atual vai perder o acesso e o próximo computador em " +
      "que você entrar no programa vira o ativo da sua conta.\n\n" +
      "Use isso só se você realmente trocou de PC.");
    if (!confirmou) return;
    ocupado = true;
    var botao = $("botao-trocar-pc");
    botao.disabled = true;
    aviso("aviso-conta", "");
    try {
      var sessao = await sessaoValida();
      if (!sessao) {
        mostrarTela("tela-entrar");
        aviso("aviso-entrar", "Sua sessão venceu. Entre de novo para continuar.", "info");
        return;
      }
      var dados = await chamarFuncao("conta",
        { acao: "trocar-computador" }, sessao.access_token);
      if (dados.ok === false || dados._status >= 400) {
        aviso("aviso-conta",
          (typeof dados.mensagem === "string" && dados.mensagem) ||
          "Não consegui trocar de computador agora. Tente de novo em " +
          "instantes ou chama a gente no WhatsApp.");
        return;
      }
      await carregarConta(
        (typeof dados.mensagem === "string" && dados.mensagem) ||
        "Pronto! Agora entre no programa pelo computador novo: ele vira o " +
        "ativo da sua conta.");
    } catch (e) {
      aviso("aviso-conta", e.message);
    } finally {
      ocupado = false;
      botao.disabled = false;
    }
  }

  async function sair() {
    var sessao = lerSessao();
    apagarSessao();
    // Troca de conta na mesma aba nao pode mostrar dado da anterior.
    window.ORION_PAPEL = "";
    cursosCarregados = false;
    try { sessionStorage.removeItem("orion_admin_sessao"); } catch (e) {}
    ["cursos-gravados", "admin-clientes", "admin-equipe",
     "admin-cursos", "admin-chamados", "admin-mensagens", "admin-resumo"].forEach(
      function (id) { if ($(id)) $(id).innerHTML = ""; });
    if ($("administracao-painel")) $("administracao-painel").hidden = true;
    if ($("nav-administracao")) $("nav-administracao").hidden = true;
    try { window.dispatchEvent(new Event("orion-sair")); } catch (e) {}
    mostrarTela("tela-entrar");
    definirModo("entrar");
    aviso("aviso-entrar", "Você saiu da conta. Até logo!", "ok");
    if (sessao && sessao.access_token) {
      // Avisa o servidor (sem travar a tela se falhar).
      chamar("/auth/v1/logout", { token: sessao.access_token })
        .catch(function () {});
    }
  }

  // Retorno do checkout: ?pagamento=sucesso / pendente / erro
  function mensagemRetornoPagamento() {
    var params = new URLSearchParams(location.search);
    var valor = (params.get("pagamento") || params.get("retorno") || "")
      .toLowerCase();
    if (!valor) return "";
    history.replaceState(null, "", location.pathname);
    if (["sucesso", "aprovado", "ok", "pago"].indexOf(valor) >= 0) {
      return "Pagamento recebido! Se o plano ainda não aparecer como ativo, " +
        "toque em “Atualizar situação da conta” em alguns instantes.";
    }
    if (["pendente", "processando", "aguardando"].indexOf(valor) >= 0) {
      return "Seu pagamento está sendo confirmado. Assim que aprovar, o " +
        "plano aparece ativo aqui — toque em “Atualizar situação da conta”.";
    }
    return "O pagamento não foi concluído. Você pode tentar de novo pelo " +
      "botão de assinar, sem pressa.";
  }

  async function iniciar() {
    // Link de IA da Assistencia (#assistencia-ia=...): sem e-mail e
    // sem senha; quem mostra a fila e o suporte.js, nao o login.
    if (location.hash.indexOf("#assistencia-ia=") === 0) {
      ["tela-carregando", "tela-entrar", "tela-conta"].forEach(
        function (id) { if ($(id)) $(id).hidden = true; });
      if ($("titulo-conta")) $("titulo-conta").textContent =
        "Assistência ORION CLIPS";
      if ($("subtitulo-cadastro")) $("subtitulo-cadastro").hidden = true;
      return;
    }
    ligarMenuPainel();
    $("aba-entrar").addEventListener("click", function () { definirModo("entrar"); });
    $("aba-cadastrar").addEventListener("click", function () { definirModo("cadastrar"); });
    $("formulario").addEventListener("submit", enviarFormulario);
    $("botao-google").addEventListener("click", entrarComGoogle);
    $("botao-assinar").addEventListener("click", assinar);
    $("botao-trocar-pc").addEventListener("click", trocarComputador);
    $("botao-sair").addEventListener("click", sair);
    var abaVivo = $("aba-aulas-vivo"), abaGrav = $("aba-aulas-gravadas");
    if (abaVivo && abaGrav) {
      var trocarAbaAulas = function (gravadas) {
        abaVivo.setAttribute("aria-selected", String(!gravadas));
        abaGrav.setAttribute("aria-selected", String(gravadas));
        $("painel-aulas-vivo").hidden = gravadas;
        $("painel-aulas-gravadas").hidden = !gravadas;
      };
      abaVivo.addEventListener("click", function () { trocarAbaAulas(false); });
      abaGrav.addEventListener("click", function () { trocarAbaAulas(true); });
    }
    $("botao-atualizar").addEventListener("click", async function () {
      aviso("aviso-conta", "Conferindo sua conta…", "info");
      try { await carregarConta("Situação atualizada."); }
      catch (e) { aviso("aviso-conta", e.message); }
    });

    // Link "conta?criar=1" (botoes de assinar)
    // ja abre na aba de cadastro.
    if (new URLSearchParams(location.search).get("criar") === "1") {
      definirModo("cadastrar");
    } else {
      definirModo("entrar");
    }

    var voltouDoGoogle = tratarRetornoGoogle();
    var mensagemPagamento = mensagemRetornoPagamento();

    if (!lerSessao()) {
      if (!voltouDoGoogle) mostrarTela("tela-entrar");
      return;
    }
    mostrarTela("tela-carregando");
    try {
      await carregarConta(mensagemPagamento || "");
    } catch (e) {
      mostrarTela("tela-conta");
      aviso("aviso-conta", e.message);
    }
  }

  if (typeof document !== "undefined" && document.getElementById("formulario")) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", iniciar);
    } else {
      iniciar();
    }
  }

  // Exportado so para teste automatizado (node); no navegador nao faz nada.
  var api = {
    interpretarConta: interpretarConta,
    formatarValidade: formatarValidade,
    mensagemErroAuth: mensagemErroAuth,
    nomePlanoExibicao: nomePlanoExibicao,
    sessaoDaResposta: sessaoDaResposta,
    tratarRetornoGoogle: tratarRetornoGoogle
  };
  if (typeof window !== "undefined") window.ORION_CONTA = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
