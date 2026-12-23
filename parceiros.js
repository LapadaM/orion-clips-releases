// ORION CLIPS — PARCEIROS (1.0.41) dentro do PAINEL UNICO (conta):
// "Quero virar parceiro" (afiliado/streamer), Indique e ganhe, saldo,
// comissoes, saque e, para administrador, a secao Administracao
// (parceiros, precos/promocoes, saques e financeiro) no mesmo painel.
// Quem manda e a Edge Function "parceiros"; aqui so mostra e pede.
"use strict";
(function () {
  var CFG = window.ORION_CONFIG || {};
  var URL_BASE = String(CFG.SUPABASE_URL || "").replace(/\/+$/, "");
  var CHAVE = String(CFG.SUPABASE_CHAVE || "");
  function $(id) { return document.getElementById(id); }
  function sessao() {
    try {
      var s = JSON.parse(localStorage.getItem("orion_site_sessao") || "null");
      return s && s.access_token ? s : null;
    } catch (e) { return null; }
  }
  function reais(v) {
    return "R$ " + Number(v || 0).toFixed(2).replace(".", ",");
  }
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
               "'": "&#39;" }[c];
    });
  }
  async function chamar(corpo) {
    var s = sessao();
    try {
      var resp = await fetch(URL_BASE + "/functions/v1/parceiros", {
        method: "POST",
        headers: { "apikey": CHAVE, "Content-Type": "application/json",
          "Authorization": "Bearer " + (s ? s.access_token : "") },
        body: JSON.stringify(corpo || {})
      });
      var dados = {};
      try { dados = await resp.json(); } catch (e) {}
      if (!dados || typeof dados !== "object") dados = {};
      dados._status = resp.status;
      return dados;
    } catch (e) {
      return { ok: false, _status: 0, mensagem:
        "Não consegui falar com o servidor. Confira sua internet " +
        "e tente de novo." };
    }
  }
  function aviso(id, texto) {
    var el = $(id);
    if (el) { el.textContent = texto || ""; el.hidden = !texto; }
  }

  var dadosAtuais = null;
  function desenhar(d) {
    dadosAtuais = d;
    var caixa = $("parceiro-conteudo");
    if (!caixa) return;
    if (!d || d.ok === false) {
      caixa.innerHTML = "<p class='muda'>" +
        esc((d && d.mensagem) ||
          "O programa de parceiros ainda está sendo ativado.") + "</p>";
      return;
    }
    if (!d.parceiro) {
      caixa.innerHTML =
        "<p class='muda' style='font-size:14.5px'>Indique o ORION " +
        "CLIPS e ganhe comissão na <b>primeira compra</b> de cada " +
        "cliente que assinar pelo seu link ou código. Afiliado: " +
        "<b>" + d.comissao_afiliado + "%</b> da primeira compra, " +
        "ativo na hora. Streamer parceiro: <b>" +
        d.comissao_streamer + "%</b>, com aprovação da nossa equipe. " +
        "Renovação não gera comissão, compra própria não vale, e o " +
        "saldo fica disponível para saque (mínimo " +
        reais(d.saque_minimo) + ") depois do prazo de segurança de " +
        "7 dias. Estorno cancela a comissão ainda não paga.</p>" +
        "<label for='parceiro-tipo'>Quero virar</label>" +
        "<select id='parceiro-tipo'>" +
        "<option value='afiliado'>Afiliado — indico e ganho comissão</option>" +
        "<option value='streamer'>Streamer parceiro — divulgo nas lives</option>" +
        "</select>" +
        "<label for='parceiro-nome'>Seu nome ou canal</label>" +
        "<input id='parceiro-nome' type='text' placeholder='Ex.: Canal do João'>" +
        "<label for='parceiro-pix'>Chave Pix para receber (opcional agora)</label>" +
        "<input id='parceiro-pix' type='text' placeholder='Sua chave Pix'>" +
        "<button type='button' class='botao bloco' id='parceiro-virar' " +
        "style='margin-top:14px'>Quero virar parceiro</button>" +
        "<div class='aviso' id='parceiro-aviso' role='alert'></div>";
      $("parceiro-virar").addEventListener("click", async function () {
        aviso("parceiro-aviso", "Um instante…");
        var r = await chamar({ acao: "quero-virar",
          tipo: $("parceiro-tipo").value,
          nome_publico: $("parceiro-nome").value,
          chave_pix: $("parceiro-pix").value });
        desenhar(r);
      });
      return;
    }
    var p = d.parceiro;
    var link = location.origin + "/?ref=" + encodeURIComponent(p.codigo);
    var estado = { ativo: "Ativo", pendente: "Aguardando aprovação",
      suspenso: "Suspenso", encerrado: "Encerrado" }[p.status] || p.status;
    var html =
      "<p class='muda' style='font-size:14.5px'>" +
      (p.tipo === "streamer" ? "Streamer parceiro" : "Afiliado") +
      " · <b>" + esc(estado) + "</b> · comissão de " +
      (p.comissao_tipo === "fixa" ? reais(p.comissao_valor) + " fixo"
        : p.comissao_valor + "%") +
      " na primeira compra de cada cliente indicado.</p>" +
      "<label>Seu link de indicação</label>" +
      "<input id='parceiro-link' type='text' readonly value='" +
      esc(link) + "'>" +
      "<p class='muda' style='font-size:13.5px'>Seu código/cupom: " +
      "<b>" + esc(p.codigo) + "</b> — quem assinar com ele também " +
      "conta como sua indicação.</p>" +
      "<div class='estado-plano'>" +
      linha("Cliques no link", p.cliques) +
      linha("Cadastros indicados", d.cadastros) +
      linha("Vendas (1ª compra)", d.vendas) +
      linha("Comissão a liberar", reais(d.pendente)) +
      linha("Saldo disponível", reais(d.disponivel)) +
      linha("Já recebido", reais(d.pago)) +
      "</div>";
    if (p.status === "pendente") {
      html += "<p class='muda'>Seu pedido de streamer está com a " +
        "nossa equipe. Assim que aprovar, seu link já vale.</p>";
    }
    html +=
      "<label for='parceiro-pix2'>Chave Pix para receber</label>" +
      "<input id='parceiro-pix2' type='text' placeholder='" +
      (p.tem_chave_pix ? "Chave já cadastrada — digite para trocar"
                        : "Sua chave Pix") + "'>" +
      "<button type='button' class='botao secundario bloco' " +
      "id='parceiro-salvar-pix' style='margin-top:10px'>" +
      "Salvar chave Pix</button>" +
      "<label for='parceiro-saque-valor'>Pedir saque (mínimo " +
      reais(d.saque_minimo) + ")</label>" +
      "<input id='parceiro-saque-valor' type='number' min='0' step='0.01' " +
      "value='" + Number(d.disponivel || 0).toFixed(2) + "'>" +
      "<button type='button' class='botao bloco' id='parceiro-sacar' " +
      "style='margin-top:10px'>Pedir saque</button>" +
      "<div class='aviso' id='parceiro-aviso' role='alert'></div>";
    if (d.comissoes && d.comissoes.length) {
      html += "<h4 style='margin-top:20px'>Suas comissões</h4>" +
        d.comissoes.map(function (c) {
          return "<p class='muda' style='font-size:14px'>" +
            esc(new Date(c.criado_em).toLocaleDateString("pt-BR")) +
            " · venda de " + reais(c.valor_base) + " · comissão " +
            "<b>" + reais(c.valor_comissao) + "</b> · " +
            esc(c.status) + "</p>";
        }).join("");
    }
    if (d.saques && d.saques.length) {
      html += "<h4 style='margin-top:20px'>Seus saques</h4>" +
        d.saques.map(function (s) {
          return "<p class='muda' style='font-size:14px'>" +
            esc(new Date(s.criado_em).toLocaleDateString("pt-BR")) +
            " · " + reais(s.valor) + " · " + esc(s.metodo) + " · " +
            esc(s.status) + "</p>";
        }).join("");
    }
    caixa.innerHTML = html;
    $("parceiro-salvar-pix").addEventListener("click", async function () {
      desenhar(await chamar({ acao: "salvar-pix",
        chave_pix: $("parceiro-pix2").value }));
    });
    $("parceiro-sacar").addEventListener("click", async function () {
      var r = await chamar({ acao: "pedir-saque",
        valor: Number($("parceiro-saque-valor").value),
        chave_pix: $("parceiro-pix2").value || undefined });
      if (r && r.ok === false) aviso("parceiro-aviso", r.mensagem);
      else desenhar(r);
    });
  }
  function linha(rotulo, valor) {
    return "<div class='linha'><span class='rotulo'>" + esc(rotulo) +
      "</span><span class='valor'>" + esc(valor) + "</span></div>";
  }

  // ---- Reembolso: pedido com aprovacao, NUNCA automatico ----
  var ESTADO_REEMBOLSO = { pendente: "Aguardando aprovação da nossa equipe",
    aprovado: "Aprovado — devolução a caminho",
    recusado: "Recusado pela nossa equipe",
    pago: "Devolvido" };
  async function desenharReembolso() {
    var caixa = $("reembolso-conteudo");
    if (!caixa) return;
    var d = await chamar({ acao: "reembolso-meu" });
    if (!d || d.ok === false) {
      caixa.innerHTML = "<p class='muda'>Não consegui carregar agora. " +
        "Fale com a assistência que a gente resolve.</p>";
      return;
    }
    var html = "<p class='muda' style='font-size:14.5px'>O reembolso " +
      "<b>não é automático</b>: você pede aqui, nossa equipe analisa " +
      "e <b>aprova ou recusa</b>. Nenhum valor é devolvido sem a " +
      "aprovação da administração. Em até 7 dias da compra, você pode " +
      "pedir sem justificar (direito de arrependimento); a gente tenta " +
      "resolver e aprova.</p>";
    if (!d.ativado) {
      html += "<p class='muda'>O pedido de reembolso ainda está " +
        "sendo ativado. Fale com a assistência que a gente resolve.</p>";
    } else if (!d.pagamentos || !d.pagamentos.length) {
      html += "<p class='muda'>Você ainda não tem pagamento " +
        "aprovado nesta conta.</p>";
    } else {
      html += "<label for='reembolso-pagamento'>Pagamento</label>" +
        "<select id='reembolso-pagamento'>" +
        d.pagamentos.map(function (p) {
          return "<option value='" + esc(p.mp_payment_id) + "'>" +
            esc(new Date(p.criado_em).toLocaleDateString("pt-BR")) +
            " · " + reais(p.valor) +
            (p.metodo ? " · " + esc(p.metodo) : "") + "</option>";
        }).join("") + "</select>" +
        "<label for='reembolso-motivo'>Motivo do pedido</label>" +
        "<textarea id='reembolso-motivo' rows='3' maxlength='500' " +
        "placeholder='Opcional em até 7 dias da compra; depois, conte o que aconteceu…'></textarea>" +
        "<button type='button' class='botao bloco' " +
        "id='reembolso-pedir' style='margin-top:10px'>" +
        "Pedir reembolso (aguarda aprovação)</button>" +
        "<div class='aviso' id='reembolso-aviso' role='alert'></div>";
    }
    if (d.reembolsos && d.reembolsos.length) {
      html += "<h4 style='margin-top:20px'>Meus pedidos</h4>" +
        d.reembolsos.map(function (r) {
          return "<p class='muda' style='font-size:14px'>" +
            esc(new Date(r.criado_em).toLocaleDateString("pt-BR")) +
            " · " + reais(r.valor) + " · <b>" +
            esc(ESTADO_REEMBOLSO[r.status] || r.status) + "</b>" +
            (r.resposta_adm
              ? "<br>" + esc(r.resposta_adm) : "") + "</p>";
        }).join("");
    }
    caixa.innerHTML = html;
    var botao = $("reembolso-pedir");
    if (botao) botao.addEventListener("click", async function () {
      aviso("reembolso-aviso", "Um instante…");
      var r = await chamar({ acao: "pedir-reembolso",
        mp_payment_id: $("reembolso-pagamento").value,
        motivo: $("reembolso-motivo").value });
      if (r && r.ok === false) aviso("reembolso-aviso", r.mensagem);
      else desenharReembolso();
    });
  }

  // ---- Administracao no mesmo painel (so papel admin) ----
  async function desenharAdmin() {
    var secao = $("administracao-painel");
    var caixa = $("admin-parceiros-conteudo");
    if (!secao || !caixa) return;
    var d = await chamar({ acao: "admin-resumo" });
    if (!d || d.ok === false) {
      // Nunca sumir em silencio para quem e da equipe ou veio pelo
      // endereco da Administracao: abre explicando o que houve.
      var papel = window.ORION_PAPEL || "";
      if (papel === "admin" || papel === "assistente" ||
          location.hash === "#administracao-painel") {
        secao.hidden = false;
        var avisoEl = $("admin-sem-acesso");
        if (avisoEl) {
          avisoEl.textContent = (d && d.mensagem) ||
            "Não consegui abrir a Administração agora: o servidor " +
            "não reconheceu o papel de administrador desta conta. " +
            "Confira se entrou com o e-mail certo e recarregue a página.";
          avisoEl.className = "aviso info";
        }
        caixa.innerHTML = "<p class='muda'>" +
          esc((d && d.mensagem) ||
            "Não consegui carregar esta parte agora. " +
            "Recarregue a página para tentar de novo.") + "</p>";
      } else {
        secao.hidden = true;
      }
      return;
    }
    secao.hidden = false;
    var nav = $("nav-administracao");
    if (nav) nav.hidden = false;
    var f = d.financeiro || {};
    window.ORION_ADMIN_RESUMO = {
      reembolsosPendentes: (d.reembolsos || []).filter(function (r) {
        return r.status === "pendente"; }).length,
      saquesPedidos: (d.saques || []).filter(function (x) {
        return x.status === "solicitado"; }).length,
      reembolsos: d.reembolsos || [], saques: d.saques || [] };
    if (window.ORION_DESENHAR_RESUMO) window.ORION_DESENHAR_RESUMO();
    var html = "<div class='estado-plano'>" +
      linha("Comissões a liberar", reais(f.comissoes_pendentes)) +
      linha("Comissões disponíveis", reais(f.comissoes_disponiveis)) +
      linha("Comissões pagas", reais(f.comissoes_pagas)) +
      linha("Saques aguardando", reais(f.saques_aguardando)) +
      linha("Reembolsos aguardando aprovação",
        reais(f.reembolsos_pendentes)) +
      linha("Reembolsos aprovados a devolver",
        reais(f.reembolsos_aprovados)) +
      "</div><h4 style='margin-top:20px'>Reembolsos " +
      "(só com a sua aprovação — nunca automático)</h4>" +
      ((d.reembolsos || []).map(function (r) {
        var botoes = "";
        if (r.status === "pendente") {
          botoes = " <button type='button' class='link-botao' " +
            "data-reembolso-aprovar='" + r.id + "'>aprovar</button>" +
            " <button type='button' class='link-botao' " +
            "data-reembolso-recusar='" + r.id + "'>recusar</button>";
        } else if (r.status === "aprovado") {
          botoes = " <button type='button' class='link-botao' " +
            "data-reembolso-pago='" + r.id +
            "'>registrar devolvido</button>" +
            " <button type='button' class='link-botao' " +
            "data-reembolso-recusar='" + r.id + "'>recusar</button>";
        }
        return "<p class='muda' style='font-size:14px'><b>" +
          esc(r.cliente_nome || r.cliente_email || "cliente") +
          "</b> · " + reais(r.valor) + " · " +
          esc(ESTADO_REEMBOLSO[r.status] || r.status) +
          (r.motivo ? "<br>“" + esc(r.motivo) + "”" : "") +
          botoes + "</p>";
      }).join("") || "<p class='muda'>Nenhum pedido de reembolso.</p>") +
      "<h4 style='margin-top:20px'>Parceiros</h4>";
    html += (d.parceiros || []).map(function (p) {
      return "<p class='muda' style='font-size:14px'><b>" +
        esc(p.codigo) + "</b> · " + esc(p.tipo) + " · " + esc(p.status) +
        " · " + (p.comissao_tipo === "fixa"
          ? reais(p.comissao_valor) : p.comissao_valor + "%") +
        " · cliques " + (p.cliques || 0) +
        " <button type='button' class='link-botao' data-aprovar='" +
        p.id + "'>aprovar/ativar</button>" +
        " <button type='button' class='link-botao' data-suspender='" +
        p.id + "'>suspender</button>" +
        "<br><label>Contrato <select data-contrato-tipo='" + p.id + "'>" +
        "<option value='afiliado'" + (p.tipo === "afiliado" ? " selected" : "") + ">Afiliado</option>" +
        "<option value='streamer'" + (p.tipo === "streamer" ? " selected" : "") + ">Streamer</option></select></label>" +
        " <label>Comissão <select data-comissao-tipo='" + p.id + "'>" +
        "<option value='percentual'" + (p.comissao_tipo === "percentual" ? " selected" : "") + ">%</option>" +
        "<option value='fixa'" + (p.comissao_tipo === "fixa" ? " selected" : "") + ">R$ fixo</option></select></label>" +
        " <input type='number' min='0' step='0.01' data-comissao-valor='" + p.id + "' value='" + p.comissao_valor + "' style='width:90px'>" +
        " <button type='button' class='link-botao' data-editar-parceiro='" + p.id + "'>salvar contrato/comissão</button></p>";
    }).join("") || "<p class='muda'>Nenhum parceiro ainda.</p>";
    html += "<h4 style='margin-top:20px'>Saques</h4>" +
      ((d.saques || []).map(function (s) {
        var dono = (d.parceiros || []).filter(function (x) {
          return x.id === s.parceiro_id; })[0] || {};
        return "<p class='muda' style='font-size:14px'>" +
          reais(s.valor) + " · " + esc(dono.nome_publico || dono.codigo || "parceiro") +
          " · Pix: " + esc(s.chave_pix || dono.chave_pix || "sem chave") +
          " · " + esc(s.metodo) + " · " + esc(s.status) +
          (s.status === "solicitado"
            ? " <button type='button' class='link-botao' data-saque-pago='" +
              s.id + "'>registrar pago</button>" +
              " <button type='button' class='link-botao' data-saque-recusar='" +
              s.id + "'>recusar</button>" : "") + "</p>";
      }).join("") || "<p class='muda'>Nenhum saque.</p>");
    html += "<h4 style='margin-top:20px'>Preço e promoção</h4>" +
      "<p class='muda'>Plano atual: <b>Plano Fundador</b> · preço vigente " + reais(d.preco_atual || 49.5) + "/mês. Alterar abaixo muda só para novas assinaturas; fundador antigo mantém o preço travado.</p>" +
      "<label for='admin-preco'>Preço do plano (R$)</label>" +
      "<input id='admin-preco' type='number' min='0' step='0.01' value='" + (d.preco_atual || 49.5) + "'>" +
      "<label for='admin-preco-promo'>Preço promocional (opcional)</label>" +
      "<input id='admin-preco-promo' type='number' min='0' step='0.01' value='" + (((d.precos||[]).filter(function(x){return x.ativo;})[0]||{}).preco_promocional || "") + "'>" +
      "<label for='admin-cupom'>Cupom (opcional)</label>" +
      "<input id='admin-cupom' type='text' placeholder='Ex.: LANCAMENTO' value='" + esc(((d.precos||[]).filter(function(x){return x.ativo;})[0]||{}).cupom || "") + "'>" +
      "<label for='admin-cupom-desconto'>Desconto do cupom (%)</label>" +
      "<input id='admin-cupom-desconto' type='number' min='0' max='99' step='1' value='" + (((d.precos||[]).filter(function(x){return x.ativo;})[0]||{}).cupom_desconto_percentual || "") + "'>" +
      "<button type='button' class='botao bloco' id='admin-salvar-preco' " +
      "style='margin-top:12px'>Salvar preço/promoção</button>" +
      "<div class='aviso' id='admin-parceiros-aviso' role='alert'></div>";
    caixa.innerHTML = html;
    function ligar(atributo, fn) {
      Array.prototype.forEach.call(
        caixa.querySelectorAll("[" + atributo + "]"), function (b) {
          b.addEventListener("click", function () {
            fn(b.getAttribute(atributo));
          });
        });
    }
    // Toda acao mostra o resultado: antes aprovar/suspender
    // ignoravam a resposta e redesenhavam igual, parecendo
    // botao morto quando o servidor recusava (22/12/2026).
    async function acaoAdmin(corpo, sucesso) {
      aviso("admin-parceiros-aviso", "Um instante…");
      var r = await chamar(corpo);
      if (!r || r.ok === false) {
        aviso("admin-parceiros-aviso",
          (r && r.mensagem) || "Não consegui agora. Tente de novo.");
        return false;
      }
      await desenharAdmin();
      aviso("admin-parceiros-aviso", sucesso);
      return true;
    }
    ligar("data-aprovar", async function (id) {
      await acaoAdmin({ acao: "admin-parceiro", id: id,
        status: "ativo" }, "Parceiro aprovado e ativo.");
    });
    ligar("data-editar-parceiro", async function (id) {
      var tipo = caixa.querySelector("[data-contrato-tipo='" + id + "']");
      var ct = caixa.querySelector("[data-comissao-tipo='" + id + "']");
      var cv = caixa.querySelector("[data-comissao-valor='" + id + "']");
      await acaoAdmin({ acao: "admin-parceiro", id: id,
        tipo: tipo.value, comissao_tipo: ct.value,
        comissao_valor: Number(cv.value) },
        "Contrato/comissão guardados.");
    });
    ligar("data-suspender", async function (id) {
      await acaoAdmin({ acao: "admin-parceiro", id: id,
        status: "suspenso" }, "Parceiro suspenso.");
    });
    ligar("data-saque-pago", async function (id) {
      var comprovante = prompt(
        "Comprovante/id do Pix que você pagou (obrigatório):");
      if (!comprovante) return;
      var r = await chamar({ acao: "admin-saque", id: id,
        status: "pago", comprovante: comprovante });
      if (r && r.ok === false) aviso("admin-parceiros-aviso", r.mensagem);
      desenharAdmin();
    });
    ligar("data-saque-recusar", async function (id) {
      await acaoAdmin({ acao: "admin-saque", id: id,
        status: "recusado",
        motivo: "Recusado pela administração" }, "Saque recusado.");
    });
    ligar("data-reembolso-aprovar", async function (id) {
      if (!confirm("Aprovar este reembolso? Depois você devolve o " +
          "valor no Mercado Pago e registra o comprovante aqui.")) return;
      var r = await chamar({ acao: "admin-reembolso", id: id,
        status: "aprovado",
        resposta_adm: "Pedido aprovado pela nossa equipe. " +
          "A devolução será feita para o mesmo meio de pagamento." });
      if (r && r.ok === false) aviso("admin-parceiros-aviso", r.mensagem);
      desenharAdmin();
    });
    ligar("data-reembolso-recusar", async function (id) {
      var resposta = prompt(
        "Motivo da recusa (o cliente vê esta resposta):");
      if (!resposta) return;
      var r = await chamar({ acao: "admin-reembolso", id: id,
        status: "recusado", resposta_adm: resposta });
      if (r && r.ok === false) aviso("admin-parceiros-aviso", r.mensagem);
      desenharAdmin();
    });
    ligar("data-reembolso-pago", async function (id) {
      var comprovante = prompt(
        "Comprovante/id da devolução no Mercado Pago (obrigatório):");
      if (!comprovante) return;
      var r = await chamar({ acao: "admin-reembolso", id: id,
        status: "pago", comprovante: comprovante,
        resposta_adm: "Valor devolvido para o mesmo meio de " +
          "pagamento. Qualquer dúvida, fale com a assistência." });
      if (r && r.ok === false) aviso("admin-parceiros-aviso", r.mensagem);
      desenharAdmin();
    });
    $("admin-salvar-preco").addEventListener("click", async function () {
      var r = await chamar({ acao: "admin-preco",
        preco: Number($("admin-preco").value),
        preco_promocional: Number($("admin-preco-promo").value) || null,
        cupom: $("admin-cupom").value || null,
        cupom_desconto_percentual:
          Number($("admin-cupom-desconto").value) || null });
      aviso("admin-parceiros-aviso", r && r.ok
        ? "Preço salvo. Vale para as próximas assinaturas."
        : ((r && r.mensagem) || "Não consegui salvar agora."));
    });
  }

  var ultimoToken = "";
  async function iniciar(forcar) {
    var s = sessao();
    if (!s || !$("parceiro-conteudo")) return;
    // Voltar o foco nao pode apagar formulario digitado: so
    // recarrega se a conta mudou ou o login acabou de acontecer.
    if (!forcar && s.access_token === ultimoToken) return;
    ultimoToken = s.access_token;
    try {
      desenhar(await chamar({ acao: "meu" }));
      desenharReembolso();
      desenharAdmin();
    } catch (e) { /* painel segue sem parceiros */ }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else iniciar();
  // Conta pode logar depois do carregamento: tenta de novo ao voltar.
  window.addEventListener("focus", function () { iniciar(false); });
  window.addEventListener("orion-login", function () { iniciar(true); });
  window.addEventListener("orion-sair", function () {
    ultimoToken = ""; dadosAtuais = null;
    ["parceiro-conteudo", "reembolso-conteudo",
     "admin-parceiros-conteudo"].forEach(function (id) {
      if ($(id)) $(id).innerHTML = "";
    });
  });
})();
