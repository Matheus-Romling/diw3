import { criarRepositorio } from "./repositorio.js";
import { SistemaMatriculas } from "./servicos.js";
import { PAPEIS, TIPOS, Usuario } from "./modelos.js";

const app = document.querySelector("#app");
const mensagem = document.querySelector("#mensagem");
const modalEl = document.querySelector("#editor");
const estado = {
  usuario: null,
  pagina: "inicio",
  aba: "cursos",
  periodoId: null,
  escolhas: {},
  busca: "",
  ocupado: false,
};
let repo, sistema, dados;
const e = (valor) =>
  String(valor ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const data = (valor) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(valor));
const porId = (tabela, id) => dados[tabela].find((r) => r.id === id);
const periodo = () => porId("periodos", estado.periodoId);
const curso = (id) => porId("cursos", id)?.nome ?? "Curso não atribuído";
const disciplina = (oferta) => porId("disciplinas", oferta.disciplina_id);
const abertas = () => Boolean(periodo()?.estaAberto());
const minhasMatriculas = () =>
  dados.matriculas.filter(
    (m) =>
      m.aluno_id === estado.usuario.id &&
      porId("ofertas", m.oferta_id)?.periodo_id === estado.periodoId,
  );
const minhasAtivas = () =>
  minhasMatriculas().filter((m) => m.status === "matriculada");
const ofertasPeriodo = () =>
  dados.ofertas.filter((o) => o.periodo_id === estado.periodoId);
const badge = (texto, tipo = "") =>
  `<span class="badge-soft ${tipo}">${e(texto)}</span>`;
const marca =
  '<a class="brand" href="#inicio" aria-label="Campus, início"><img src="assets/img/marca.svg" alt="">campus<span style="color:#92a287">.</span></a>';

function avisar(texto, erro = false) {
  mensagem.innerHTML = `<div class="alert alert-${erro ? "danger" : "success"}"><span>${e(texto)}</span><button class="btn-close" aria-label="Fechar mensagem" data-action="fechar-mensagem"></button></div>`;
}

async function executar(acao) {
  if (estado.ocupado) return;
  estado.ocupado = true;
  app.setAttribute("aria-busy", "true");
  try {
    await acao();
  } catch (erro) {
    console.error(erro);
    avisar(erro.message || "Não foi possível concluir a operação.", true);
  } finally {
    estado.ocupado = false;
    app.removeAttribute("aria-busy");
  }
}

function login() {
  const demo = repo.modo === "demo";
  app.innerHTML = `<main id="conteudo" class="login-page">
    <section class="login-story" aria-label="Apresentação">${marca}<div class="story-content"><div class="eyebrow">Seu próximo semestre começa aqui</div><h1>Conhecimento<br>abre <span>novos<br>caminhos.</span></h1><p>Organize suas disciplinas, acompanhe suas turmas e dê o próximo passo na sua jornada acadêmica.</p><div class="story-rule"></div></div><div class="story-art" aria-hidden="true"></div><div class="story-footer">PORTAL ACADÊMICO &nbsp; / &nbsp; SISTEMA DE MATRÍCULAS</div></section>
    <section class="login-panel"><div class="login-box"><div class="eyebrow mb-3">Bem-vindo ao Campus</div><h2>Acesse seu portal</h2><p class="text-secondary intro">Tudo o que você precisa para planejar<br>o seu semestre, em um só lugar.</p>
    <form id="login-form"><div class="mb-3"><label class="form-label" for="email">E-mail</label><input type="email" class="form-control" id="email" name="email" autocomplete="username" placeholder="seu.email@universidade.edu.br" required maxlength="254"></div><div class="mb-4"><label class="form-label" for="senha">Senha</label><input type="password" class="form-control" id="senha" name="senha" autocomplete="current-password" placeholder="Sua senha de acesso" required minlength="6" maxlength="128"></div><button class="btn btn-primary w-100" type="submit">Entrar no portal <span class="ms-2" aria-hidden="true">→</span></button></form>
    ${demo ? `<div class="demo-box"><span class="demo-badge">MODO DEMONSTRAÇÃO</span><p class="small mt-3 mb-0">Explore o portal com um dos perfis:</p><div class="demo-options">${["aluno", "professor", "secretaria"].map((p) => `<button type="button" class="btn btn-outline-primary" data-action="conta-demo" data-id="${p}">${PAPEIS[p]}</button>`).join("")}</div><p class="demo-hint">Dados fictícios salvos neste navegador. Senha: <strong>demo123</strong>.</p></div>` : `<p class="small text-secondary mt-4 text-center">Primeiro acesso? <button class="btn btn-link p-0 small" data-action="cadastro">Criar conta de aluno</button></p>`}
    <p class="small text-secondary mt-4 mb-0" style="font-size:.71rem">Laboratório 03 · Desenvolvimento de Interfaces Web</p></div></section></main>`;
}

const navegacao = () => {
  const papel = estado.usuario.papel;
  return [
    ["inicio", "◫", "Visão geral"],
    ...(papel === "aluno"
      ? [
          ["catalogo", "▦", "Disciplinas disponíveis"],
          ["matriculas", "▤", "Minhas matrículas"],
          ["cobrancas", "↗", "Cobranças"],
        ]
      : papel === "professor"
        ? [["turmas", "▦", "Minhas turmas"]]
        : [
            ["gestao", "▦", "Gestão acadêmica"],
            ["cobrancas", "↗", "Cobranças"],
          ]),
    ["orientacoes", "ⓘ", "Como funciona"],
  ];
};

function sincronizarEscolhas() {
  estado.escolhas = Object.fromEntries(
    minhasAtivas().map((m) => [m.oferta_id, m.tipo]),
  );
}

async function atualizar(resetarEscolhas = true) {
  dados = await sistema.carregar();
  estado.usuario = new Usuario(
    porId("perfis", estado.usuario.id) ?? estado.usuario,
  );
  dados.periodos.sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
  if (!porId("periodos", estado.periodoId))
    estado.periodoId =
      dados.periodos.find((p) => p.status === "aberto")?.id ??
      dados.periodos[0]?.id ??
      null;
  if (resetarEscolhas) sincronizarEscolhas();
  renderizar();
}

function renderizar() {
  if (!estado.usuario) {
    login();
    return;
  }
  const usuario = estado.usuario;
  const atual =
    navegacao().find(([id]) => id === estado.pagina) ?? navegacao()[0];
  estado.pagina = atual[0];
  app.innerHTML = `<div class="shell"><aside class="sidebar">${marca}<div class="eyebrow sidebar-label">Área ${usuario.papel === "aluno" ? "do aluno" : usuario.papel === "professor" ? "do professor" : "da secretaria"}</div><nav class="side-nav" aria-label="Menu principal">${navegacao()
    .map(
      ([id, simbolo, nome]) =>
        `<a class="nav-link ${id === estado.pagina ? "active" : ""}" href="#${id}" ${id === estado.pagina ? 'aria-current="page"' : ""}><span class="nav-symbol" aria-hidden="true">${simbolo}</span>${nome}</a>`,
    )
    .join(
      "",
    )}</nav><div class="sidebar-bottom"><div class="semester-chip"><span class="eyebrow">Período letivo</span><strong>${e(periodo()?.nome ?? "Não cadastrado")}</strong>${badge(abertas() ? "Matrículas abertas" : "Matrículas fechadas", abertas() ? "" : "neutral")}</div><div class="sidebar-footer">CAMPUS · PORTAL ACADÊMICO<br>Laboratório de DIW / 03</div></div></aside>
  <div class="main-area"><header class="topbar"><div class="breadcrumb-text">Portal acadêmico <span>/ &nbsp;${atual[2]}</span></div><div class="account"><div class="avatar" aria-hidden="true">${e(
    usuario.nome
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join(""),
  )}</div><div><div class="account-name">${e(usuario.nome)}</div><div class="account-role">${PAPEIS[usuario.papel]}</div></div><button class="logout" data-action="sair">Sair ↗</button></div></header>
  <main id="conteudo" class="content">${repo.modo === "demo" ? `<div class="demo-strip"><span><strong>Ambiente de demonstração.</strong> Dados fictícios armazenados neste navegador.</span><button class="btn" data-action="restaurar">Restaurar dados</button></div>` : ""}<div class="page-heading"><div><div class="eyebrow">${usuario.papel === "aluno" ? e(curso(usuario.curso_id)) : "Gestão do semestre"}</div><h1>${estado.pagina === "inicio" ? `Olá, ${e(usuario.nome.split(" ")[0])} <span aria-hidden="true">✳</span>` : atual[2]}</h1><p>${estado.pagina === "inicio" ? "Seu semestre, organizado desde o primeiro passo." : descricoes[estado.pagina]}</p></div><div><label class="visually-hidden" for="periodo">Período letivo</label><select id="periodo" class="form-select period-select">${dados.periodos.length ? dados.periodos.map((p) => `<option value="${e(p.id)}" ${p.id === estado.periodoId ? "selected" : ""}>Semestre ${e(p.nome)}</option>`).join("") : '<option value="">Sem períodos</option>'}</select></div></div>${conteudo()}<footer class="footer"><span>Campus · Sistema de Matrículas</span><span>${repo.modo === "demo" ? "Demonstração local" : "Conectado ao Supabase"} &nbsp;·&nbsp; Laboratório 03</span></footer></main></div></div>`;
}

const descricoes = {
  catalogo: "Escolha as disciplinas que farão parte da sua jornada.",
  matriculas: "Acompanhe as inscrições confirmadas e seu histórico.",
  cobrancas: "Acompanhe os eventos enviados para a fila de integração.",
  turmas: "Consulte suas disciplinas e os alunos matriculados.",
  gestao: "Organize os cadastros e o currículo de cada semestre.",
  orientacoes: "Entenda as regras e planeje seu próximo semestre.",
};

function conteudo() {
  return {
    inicio: inicio,
    catalogo,
    matriculas,
    cobrancas,
    turmas,
    gestao,
    orientacoes,
  }[estado.pagina]();
}

function estatisticas(itens) {
  return `<div class="stats">${itens.map(([rotulo, valor, nota]) => `<div class="stat-card"><div class="stat-label">${rotulo}</div><div class="stat-number">${valor}</div><div class="stat-note">${nota}</div></div>`).join("")}</div>`;
}

function inicio() {
  const papel = estado.usuario.papel;
  const ofertas = ofertasPeriodo();
  let html = `<section class="welcome-banner"><div><div class="eyebrow">Semestre ${e(periodo()?.nome ?? "a definir")}</div><h2>${abertas() ? "Um novo semestre. Muitas possibilidades." : "Acompanhe seu semestre por aqui."}</h2><p>${periodo() ? `Matrículas de ${data(periodo().inicio)} até ${data(periodo().fim)}. ` : "A secretaria ainda não cadastrou um período letivo. "}${papel === "aluno" ? "Escolha suas disciplinas e prepare o seu próximo capítulo." : "Consulte as turmas e mantenha as informações acadêmicas em dia."}</p></div><a class="btn" href="#${papel === "aluno" ? "catalogo" : papel === "professor" ? "turmas" : "gestao"}">${papel === "aluno" ? "Explorar disciplinas" : papel === "professor" ? "Ver minhas turmas" : "Gerenciar semestre"} <span aria-hidden="true">↗</span></a></section>`;
  if (papel === "aluno") {
    const m = minhasAtivas();
    html += estatisticas([
      [
        "Primeiras opções",
        `${m.filter((m) => m.tipo === "obrigatoria").length} <small>/ 4</small>`,
        "Disciplinas obrigatórias",
      ],
      [
        "Optativas",
        `${m.filter((m) => m.tipo === "optativa").length} <small>/ 2</small>`,
        "Disciplinas alternativas",
      ],
      [
        "Créditos matriculados",
        m.reduce(
          (s, m) => s + disciplina(porId("ofertas", m.oferta_id)).creditos,
          0,
        ),
        "Neste semestre",
      ],
    ]);
    html += `<section class="surface"><div class="surface-title"><div><h2>Seu plano de estudos</h2><p>As disciplinas confirmadas para este semestre.</p></div><a href="#matriculas">Ver matrículas ↗</a></div>${m.length ? tabelaMatriculas(m, false) : vazio("Seu próximo passo começa aqui", "Você ainda não confirmou suas disciplinas. Explore o currículo e monte seu plano de estudos.", '<a class="btn btn-outline-primary" href="#catalogo">Escolher disciplinas →</a>')}</section>`;
  } else if (papel === "professor") {
    const minhas = ofertas.filter((o) => o.professor_id === estado.usuario.id);
    html += estatisticas([
      ["Minhas turmas", minhas.length, "No semestre selecionado"],
      [
        "Matrículas nas turmas",
        minhas.reduce((s, o) => s + sistema.inscritos(o.id), 0),
        "Inscrições ativas",
      ],
      [
        "Turmas confirmadas",
        minhas.filter((o) => o.status === "ativa").length,
        "Após encerrar as matrículas",
      ],
    ]);
    html += turmas();
  } else {
    html += estatisticas([
      ["Disciplinas ofertadas", ofertas.length, "No currículo do semestre"],
      [
        "Alunos cadastrados",
        dados.perfis.filter((p) => p.papel === "aluno").length,
        "Na universidade",
      ],
      [
        "Matrículas ativas",
        ofertas.reduce((s, o) => s + sistema.inscritos(o.id), 0),
        "No semestre selecionado",
      ],
    ]);
    html += `<section class="surface"><div class="surface-title"><h2>Visão das turmas</h2><a href="#gestao">Gerenciar currículo ↗</a></div>${tabelaOfertas(ofertas)}</section>`;
  }
  return (
    html +
    `<section class="surface"><div class="surface-title"><h2>Um semestre sem dúvidas</h2><a href="#orientacoes">Todas as orientações ↗</a></div>${regrasResumo()}</section>`
  );
}

function regrasResumo() {
  return `<div class="rules-grid"><div><span class="rule-number">01 / SEU PLANO</span><h3>4 primeiras opções + até 2 optativas</h3><p>Confirme quatro disciplinas principais e complemente seu plano com até duas alternativas.</p></div><div><span class="rule-number">02 / SUAS VAGAS</span><h3>Até 60 alunos por turma</h3><p>As vagas são limitadas. Ao alcançar 60 inscrições, a turma deixa de receber novas matrículas.</p></div><div><span class="rule-number">03 / CONFIRMAÇÃO</span><h3>Pelo menos 3 alunos inscritos</h3><p>Ao encerrar o período, turmas com menos de três alunos são canceladas pela secretaria.</p></div></div>`;
}

function vazio(titulo, texto, botao = "") {
  return `<div class="empty-state"><h2>${titulo}</h2><p>${texto}</p>${botao}</div>`;
}
function tabela(cabecalhos, linhas) {
  return `<div class="table-responsive"><table class="table"><thead><tr>${cabecalhos.map((t) => `<th scope="col">${t}</th>`).join("")}</tr></thead><tbody>${linhas.join("")}</tbody></table></div>`;
}

function catalogo() {
  if (!estado.usuario.curso_id)
    return `<div class="notice">Seu curso ainda não foi atribuído. Solicite à secretaria a atualização do seu cadastro para efetuar a matrícula.</div>`;
  return `${!abertas() ? '<div class="notice">O período de matrículas está fechado. Você pode consultar as disciplinas; alterações estão indisponíveis.</div>' : ""}<div class="catalog-layout"><div><div class="catalog-toolbar"><label class="visually-hidden" for="busca">Buscar disciplina, código ou professor</label><input id="busca" type="search" class="form-control search" placeholder="Buscar disciplina ou professor…" value="${e(estado.busca)}" autocomplete="off"></div><div id="catalogo-grid" class="catalog-grid">${cartoesDisciplinas()}</div></div><aside id="plano" class="plan-card" aria-label="Resumo do plano de estudos">${plano()}</aside></div>`;
}

function cartoesDisciplinas() {
  const termo = estado.busca.toLocaleLowerCase("pt-BR");
  const ofertas = ofertasPeriodo().filter(
    (o) =>
      o.curso_id === estado.usuario.curso_id &&
      `${disciplina(o).nome} ${disciplina(o).codigo} ${porId("perfis", o.professor_id)?.nome ?? ""}`
        .toLocaleLowerCase("pt-BR")
        .includes(termo),
  );
  return ofertas.length
    ? ofertas
        .map((o) => {
          const d = disciplina(o),
            n = sistema.inscritos(o.id),
            selecionada = estado.escolhas[o.id] || "";
          const jaInscrito = minhasAtivas().some((m) => m.oferta_id === o.id);
          const bloqueada =
            !abertas() || o.status === "cancelada" || (n >= 60 && !jaInscrito);
          return `<article class="discipline-card"><div class="discipline-top"><span class="discipline-code">${e(d.codigo)}</span>${badge(o.status === "cancelada" ? "Cancelada" : n >= 60 ? "Turma lotada" : `${60 - n} vagas`, o.status === "cancelada" ? "danger" : n >= 60 ? "warn" : "")}</div><h2>${e(d.nome)}</h2><p>${e(d.descricao)}</p><div class="discipline-meta"><span>${e(porId("perfis", o.professor_id)?.nome ?? "Professor a definir")}</span><span>${e(o.horario)}</span><span>${d.creditos} créditos <span class="mx-1">·</span> ${n}/60 alunos</span></div><div class="progress" role="progressbar" aria-label="Ocupação de ${e(d.nome)}" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="60"><div class="progress-bar" style="width:${Math.min((n / 60) * 100, 100)}%"></div></div><label class="visually-hidden" for="escolha-${e(o.id)}">Opção para ${e(d.nome)}</label><select id="escolha-${e(o.id)}" class="form-select escolha" data-id="${e(o.id)}" ${bloqueada ? "disabled" : ""}><option value="">Selecionar disciplina</option><option value="obrigatoria" ${selecionada === "obrigatoria" ? "selected" : ""}>1ª opção · obrigatória</option><option value="optativa" ${selecionada === "optativa" ? "selected" : ""}>Alternativa · optativa</option></select></article>`;
        })
        .join("")
    : '<div class="surface">Nenhuma disciplina encontrada para este curso e período.</div>';
}

function plano() {
  const valores = Object.values(estado.escolhas),
    ob = valores.filter((v) => v === "obrigatoria").length,
    op = valores.filter((v) => v === "optativa").length;
  const creditos = Object.keys(estado.escolhas).reduce(
    (s, id) => s + (disciplina(porId("ofertas", id))?.creditos ?? 0),
    0,
  );
  return `<div class="eyebrow mb-2">Planeje o próximo passo</div><h2>Meu plano de estudos</h2>${[
    ["Primeiras opções", ob, 4],
    ["Optativas", op, 2],
  ]
    .map(
      ([titulo, n, max]) =>
        `<div class="plan-count"><span>${titulo}</span><strong>${n} / ${max}</strong></div><div class="plan-dots" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<span class="${i < n ? "filled" : ""}"></span>`).join("")}</div>`,
    )
    .join(
      "",
    )}<div class="plan-credit"><span>Créditos selecionados</span><strong>${creditos}</strong></div><button class="btn btn-primary w-100" data-action="confirmar" ${ob !== 4 || op > 2 || !abertas() ? "disabled" : ""}>Confirmar matrículas →</button><p class="plan-note">A seleção só reserva uma vaga depois da confirmação. As optativas também contam como inscrições e créditos.</p><a href="#matriculas" class="small">Consultar matrículas confirmadas</a>`;
}

function tabelaMatriculas(itens, permitirCancelar = true) {
  return tabela(
    ["Disciplina", "Opção", "Situação", ...(permitirCancelar ? ["Ações"] : [])],
    itens.map((m) => {
      const o = porId("ofertas", m.oferta_id),
        d = disciplina(o);
      return `<tr><td><strong>${e(d.nome)}</strong><div class="sub">${e(d.codigo)} · ${d.creditos} créditos · ${e(o.horario)}</div></td><td>${TIPOS[m.tipo]}</td><td>${badge(m.status === "cancelada" ? "Cancelada" : o.status === "ativa" ? "Turma ativa" : "Inscrição confirmada", m.status === "cancelada" ? "danger" : "")}</td>${permitirCancelar ? `<td>${m.status === "matriculada" ? `<button class="btn btn-outline-danger" data-action="cancelar" data-id="${e(m.id)}" ${!abertas() ? "disabled" : ""}>Cancelar</button>` : "—"}</td>` : ""}</tr>`;
    }),
  );
}

function matriculas() {
  const itens = minhasMatriculas();
  return `${!abertas() ? '<div class="notice">O período está fechado para novas inscrições e cancelamentos.</div>' : '<div class="notice">Você pode cancelar uma disciplina durante o período de matrículas. Para refazer o plano, selecione quatro primeiras opções e confirme novamente.</div>'}<section class="surface"><div class="surface-title"><h2>Minhas inscrições · ${e(periodo()?.nome ?? "")}</h2><a href="#catalogo">Editar plano ↗</a></div>${itens.length ? tabelaMatriculas(itens) : vazio("Nenhuma matrícula neste semestre", "Escolha as disciplinas disponíveis para começar seu plano.", '<a href="#catalogo" class="btn btn-primary">Explorar disciplinas</a>')}</section>`;
}

function cobrancas() {
  const itens = dados.notificacoes_cobranca
    .filter(
      (n) =>
        n.periodo_id === estado.periodoId &&
        (estado.usuario.papel === "secretaria" ||
          n.aluno_id === estado.usuario.id),
    )
    .sort((a, b) => new Date(b.criada_em) - new Date(a.criada_em));
  const eventos = {
    matricula_confirmada: "Plano confirmado",
    matricula_cancelada: "Matrícula cancelada",
    turma_cancelada: "Turma cancelada",
  };
  return `<div class="notice">A confirmação ou alteração de uma matrícula gera uma notificação na fila de cobranças. O protótipo registra os eventos; a entrega a um sistema financeiro externo depende da integração descrita na documentação.</div><section class="surface"><div class="surface-title"><h2>Notificações de cobrança</h2>${badge(`${itens.length} eventos`, "neutral")}</div>${
    itens.length
      ? tabela(
          [
            "Data",
            ...(estado.usuario.papel === "secretaria" ? ["Aluno"] : []),
            "Evento",
            "Créditos do plano",
            "Entrega",
          ],
          itens.map(
            (n) =>
              `<tr><td>${data(n.criada_em)}</td>${estado.usuario.papel === "secretaria" ? `<td>${e(porId("perfis", n.aluno_id)?.nome ?? "Aluno")}</td>` : ""}<td>${eventos[n.evento] ?? e(n.evento)}</td><td>${n.dados.creditos}</td><td>${badge(n.status === "entregue" ? "Entregue" : "Pendente de integração", n.status === "entregue" ? "" : "warn")}</td></tr>`,
          ),
        )
      : vazio(
          "Nenhum evento de cobrança",
          "As notificações aparecerão aqui após a confirmação de uma matrícula.",
        )
  }</section>`;
}

function tabelaOfertas(ofertas) {
  return ofertas.length
    ? tabela(
        ["Disciplina", "Professor", "Inscritos", "Situação"],
        ofertas.map(
          (o) =>
            `<tr><td><strong>${e(disciplina(o).nome)}</strong><div class="sub">${e(o.horario)}</div></td><td>${e(porId("perfis", o.professor_id)?.nome ?? "A definir")}</td><td>${sistema.inscritos(o.id)} / 60</td><td>${badge(o.status === "ativa" ? "Ativa" : o.status === "cancelada" ? "Cancelada" : "Aguardando encerramento", o.status === "cancelada" ? "danger" : o.status === "prevista" ? "neutral" : "")}</td></tr>`,
        ),
      )
    : vazio(
        "Nenhuma turma neste período",
        "Cadastre disciplinas no currículo para iniciar as matrículas.",
      );
}

function turmas() {
  const ofertas = ofertasPeriodo().filter(
    (o) => o.professor_id === estado.usuario.id,
  );
  return ofertas.length
    ? ofertas
        .map((o) => {
          const alunos = dados.matriculas.filter(
            (m) => m.oferta_id === o.id && m.status === "matriculada",
          );
          return `<section class="surface"><div class="surface-title"><div><h2>${e(disciplina(o).nome)}</h2><p>${e(o.horario)} · ${disciplina(o).creditos} créditos</p></div>${badge(`${alunos.length} alunos`)}</div>${o.status === "cancelada" ? '<div class="notice">Turma cancelada por não atingir o mínimo de três alunos.</div>' : ""}${
            alunos.length
              ? tabela(
                  ["Aluno", "Registro", "E-mail", "Opção"],
                  alunos.map((m) => {
                    const p = porId("perfis", m.aluno_id);
                    return `<tr><td><strong>${e(p?.nome)}</strong></td><td>${e(p?.registro || "—")}</td><td>${e(p?.email)}</td><td>${TIPOS[m.tipo]}</td></tr>`;
                  }),
                )
              : '<p class="text-secondary small mb-0">Ainda não há alunos matriculados nesta turma.</p>'
          }</section>`;
        })
        .join("")
    : `<section class="surface">${vazio("Nenhuma turma atribuída", "Suas turmas aparecerão aqui quando a secretaria publicar o currículo do semestre.")}</section>`;
}

const abas = {
  cursos: "Cursos",
  disciplinas: "Disciplinas",
  perfis: "Pessoas",
  periodos: "Períodos",
  ofertas: "Currículo",
};
function gestao() {
  const t = estado.aba;
  const itens = t === "ofertas" ? ofertasPeriodo() : dados[t];
  const colunas = {
    cursos: ["Curso", "Créditos", "Ações"],
    disciplinas: ["Disciplina", "Curso", "Créditos", "Ações"],
    perfis: ["Nome", "Perfil", "Curso / registro", "Ações"],
    periodos: ["Período", "Início / fim", "Situação", "Ações"],
    ofertas: ["Disciplina / professor", "Inscritos", "Situação", "Ações"],
  };
  const editar = (item) =>
    `<button class="btn btn-outline-primary" data-action="editar" data-id="${e(item.id)}">Editar</button> ${t !== "perfis" ? `<button class="btn btn-outline-danger" data-action="excluir" data-id="${e(item.id)}">Excluir</button>` : ""}`;
  return `<nav class="d-flex management-tabs" aria-label="Cadastros">${Object.entries(
    abas,
  )
    .map(
      ([id, nome]) =>
        `<button class="btn btn-${id === t ? "primary" : "outline-primary"}" data-action="aba" data-id="${id}" aria-pressed="${id === t}">${nome}</button>`,
    )
    .join(
      "",
    )}</nav>${t === "perfis" ? '<div class="notice">No Supabase, alunos criam sua conta na tela de acesso. Professores e secretaria são criados em Authentication → Users; o perfil de acesso é atribuído no SQL Editor, conforme o README. Aqui você mantém nome, registro e curso.</div>' : ""}${t === "ofertas" ? '<div class="notice">Cada oferta vincula uma disciplina, um professor e um período letivo. A situação da turma será definida ao encerrar as matrículas. Ofertas com histórico de matrículas são preservadas.</div>' : ""}<section class="surface"><div class="surface-title"><div><h2>${abas[t]}${t === "ofertas" ? ` · ${e(periodo()?.nome ?? "")}` : ""}</h2><p>${itens.length} registro(s)</p></div>${t !== "perfis" ? `<button class="btn btn-primary" data-action="novo">+ ${t === "cursos" ? "Novo curso" : t === "disciplinas" ? "Nova disciplina" : t === "periodos" ? "Novo período" : "Nova oferta"}</button>` : ""}</div>${
    itens.length
      ? tabela(
          colunas[t],
          itens.map((item) => {
            let celulas;
            if (t === "cursos") celulas = [e(item.nome), item.creditos];
            if (t === "disciplinas")
              celulas = [
                `<strong>${e(item.nome)}</strong><div class="sub">${e(item.codigo)}</div>`,
                e(curso(item.curso_id)),
                item.creditos,
              ];
            if (t === "perfis")
              celulas = [
                `<strong>${e(item.nome)}</strong><div class="sub">${e(item.email)}</div>`,
                badge(PAPEIS[item.papel], "neutral"),
                `${item.curso_id ? e(curso(item.curso_id)) : "—"}<div class="sub">${e(item.registro || "Sem registro")}</div>`,
              ];
            if (t === "periodos")
              celulas = [
                e(item.nome),
                `${data(item.inicio)}<div class="sub">até ${data(item.fim)}</div>`,
                badge(
                  item.status === "encerrado"
                    ? "Encerrado"
                    : item.estaAberto()
                      ? "Aberto"
                      : "Fora do prazo",
                  item.estaAberto() ? "" : "neutral",
                ),
              ];
            if (t === "ofertas")
              celulas = [
                `<strong>${e(disciplina(item).nome)}</strong><div class="sub">${e(porId("perfis", item.professor_id)?.nome)}</div>`,
                `${sistema.inscritos(item.id)} / 60`,
                badge(
                  item.status,
                  item.status === "cancelada" ? "danger" : "neutral",
                ),
              ];
            return `<tr>${celulas.map((c) => `<td>${c}</td>`).join("")}<td><div class="d-flex gap-1 flex-wrap">${editar(item)}${t === "periodos" && item.status !== "encerrado" ? `<button class="btn btn-outline-primary" data-action="encerrar" data-id="${e(item.id)}" ${new Date() <= new Date(item.fim) ? 'disabled title="Aguarde a data final de matrículas"' : ""}>Encerrar</button>` : ""}</div></td></tr>`;
          }),
        )
      : vazio(
          "Nenhum registro cadastrado",
          "Use o botão acima para adicionar o primeiro registro.",
        )
  }</section>`;
}

function orientacoes() {
  return `<section class="surface"><div class="surface-title"><h2>Regras de matrícula</h2></div>${regrasResumo()}</section><section class="surface"><div class="surface-title"><h2>O que acontece em cada etapa?</h2></div><ol class="small text-secondary" style="line-height:2"><li>A secretaria cadastra cursos, disciplinas e períodos e gera o currículo semestral, atribuindo um professor a cada oferta.</li><li>Dentro do prazo, o aluno escolhe exatamente quatro primeiras opções e até duas optativas do seu curso e confirma o plano.</li><li>As opções são inscrições efetivas: reservam vagas e entram na contagem de créditos. Não há promoção automática de optativas.</li><li>O aluno pode cancelar inscrições dentro do período. Um cancelamento pode deixar o plano com menos de quatro primeiras opções.</li><li>Ao confirmar ou alterar a matrícula, o sistema registra um evento na fila de cobranças com os créditos atuais.</li><li>Depois da data final, a secretaria encerra o período. Turmas com três ou mais alunos ficam ativas; as demais são canceladas e geram ajustes na fila de cobranças.</li><li>O professor consulta somente os alunos das turmas que lhe foram atribuídas.</li></ol></section><div class="notice">Este protótipo não define valores financeiros, pré-requisitos nem conflitos de horário, pois essas regras não foram especificadas no enunciado. A integração de entrega das notificações financeiras está documentada em <code>docs/supabase/README.md</code>.</div>`;
}

const opcoes = (tabela, campo = "nome", filtro = () => true) =>
  dados[tabela].filter(filtro).map((r) => [r.id, r[campo]]);
function campos(tabela, item = {}) {
  const todos = {
    cursos: [
      ["nome", "Nome do curso", "text"],
      ["creditos", "Total de créditos", "number"],
    ],
    disciplinas: [
      ["codigo", "Código", "text"],
      ["nome", "Nome da disciplina", "text"],
      ["curso_id", "Curso", opcoes("cursos")],
      ["creditos", "Créditos", "number"],
      ["descricao", "Descrição", "textarea"],
    ],
    perfis: [
      ["nome", "Nome completo", "text"],
      ["registro", "Registro acadêmico / funcional", "text", false],
      ...(item.papel === "aluno"
        ? [["curso_id", "Curso", opcoes("cursos"), false]]
        : []),
    ],
    periodos: [
      ["nome", "Identificação (ex.: 2027.1)", "text"],
      ["inicio", "Início das matrículas", "datetime-local"],
      ["fim", "Fim das matrículas", "datetime-local"],
    ],
    ofertas: [
      ["curso_id", "Curso", opcoes("cursos")],
      [
        "disciplina_id",
        "Disciplina",
        opcoes("disciplinas").filter(
          ([id]) =>
            !item.curso_id ||
            porId("disciplinas", id).curso_id === item.curso_id,
        ),
      ],
      [
        "professor_id",
        "Professor responsável",
        opcoes("perfis", "nome", (p) => p.papel === "professor"),
      ],
      [
        "periodo_id",
        "Período letivo",
        opcoes("periodos", "nome", (p) => p.status !== "encerrado"),
      ],
      ["horario", "Horário (ex.: Segunda · 19h às 20h40)", "text"],
    ],
  };
  return todos[tabela];
}

function abrirEditor(id) {
  const t = estado.aba,
    item = id
      ? porId(t, id)
      : { periodo_id: estado.periodoId, curso_id: dados.cursos[0]?.id ?? "" };
  if (
    t === "ofertas" &&
    id &&
    dados.matriculas.some((m) => m.oferta_id === id)
  ) {
    avisar(
      "Uma oferta com histórico de matrículas não pode ser alterada.",
      true,
    );
    return;
  }
  if (t === "periodos" && item.status === "encerrado") {
    avisar("Um período encerrado não pode ser alterado.", true);
    return;
  }
  document.querySelector("#editor-titulo").textContent =
    `${id ? "Editar" : "Adicionar"} · ${abas[t]}`;
  document.querySelector("#editor-corpo").innerHTML =
    `<form id="registro-form" data-tabela="${t}" data-id="${e(id || "")}"><div class="modal-body">${campos(
      t,
      item,
    )
      .map(([nome, titulo, tipo, obrigatorio = true]) => {
        let valor = item[nome] ?? "";
        if (tipo === "datetime-local" && valor) {
          const dt = new Date(valor);
          valor = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
        }
        const attrs = `id="campo-${nome}" name="${nome}" ${obrigatorio ? "required" : ""}`;
        return `<div class="mb-3"><label class="form-label" for="campo-${nome}">${titulo}</label>${Array.isArray(tipo) ? `<select ${attrs} class="form-select"><option value="">Selecione…</option>${tipo.map(([id, rotulo]) => `<option value="${e(id)}" ${id === valor ? "selected" : ""}>${e(rotulo)}</option>`).join("")}</select>` : tipo === "textarea" ? `<textarea ${attrs} class="form-control" rows="3" maxlength="1000">${e(valor)}</textarea>` : `<input ${attrs} class="form-control" type="${tipo}" value="${e(valor)}" ${tipo === "number" ? 'min="1" max="1000" step="1"' : tipo === "text" ? 'maxlength="200"' : ""}>`}</div>`;
      })
      .join(
        "",
      )}</div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Voltar</button><button type="submit" class="btn btn-primary">Salvar registro</button></div></form>`;
  bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

function confirmarDialogo(titulo, texto, acao, perigo = false) {
  document.querySelector("#editor-titulo").textContent = titulo;
  document.querySelector("#editor-corpo").innerHTML =
    `<div class="modal-body">${e(texto)}</div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Voltar</button><button class="btn btn-${perigo ? "danger" : "primary"}" id="confirmar-acao">Confirmar</button></div>`;
  document.querySelector("#confirmar-acao").onclick = () =>
    executar(async () => {
      await acao();
      bootstrap.Modal.getInstance(modalEl).hide();
    });
  bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

document.addEventListener("submit", (event) => {
  if (
    !["login-form", "registro-form", "cadastro-form"].includes(event.target.id)
  )
    return;
  event.preventDefault();
  const form = event.target;
  const camposForm = Object.fromEntries(new FormData(form));
  executar(async () => {
    const botao = form.querySelector("[type=submit]");
    botao.disabled = true;
    try {
      if (form.id === "login-form") {
        const usuario = await repo.entrar(camposForm.email, camposForm.senha);
        if (!usuario)
          throw new Error(
            "Seu perfil não foi encontrado. Solicite à secretaria a verificação do cadastro.",
          );
        estado.usuario = new Usuario(usuario);
        estado.pagina = "inicio";
        estado.periodoId = null;
        estado.busca = "";
        await atualizar();
        location.hash = "inicio";
        mensagem.innerHTML = "";
      } else if (form.id === "cadastro-form") {
        const resultado = await repo.cadastrar(
          camposForm.nome.trim(),
          camposForm.email.trim(),
          camposForm.senha,
        );
        bootstrap.Modal.getInstance(modalEl).hide();
        avisar(
          resultado.session
            ? "Conta criada. Entre no portal; a secretaria deverá atribuir seu curso."
            : "Solicitação de cadastro recebida. Verifique seu e-mail para confirmar a conta e depois entre no portal.",
        );
      } else {
        const t = form.dataset.tabela;
        const anterior = form.dataset.id ? porId(t, form.dataset.id) : null;
        Object.keys(camposForm).forEach((k) => {
          if (typeof camposForm[k] === "string")
            camposForm[k] = camposForm[k].trim();
        });
        if ("creditos" in camposForm)
          camposForm.creditos = Number(camposForm.creditos);
        if (t === "periodos") {
          camposForm.inicio = new Date(camposForm.inicio).toISOString();
          camposForm.fim = new Date(camposForm.fim).toISOString();
          if (new Date(camposForm.inicio) >= new Date(camposForm.fim))
            throw new Error("O fim deve ser posterior ao início.");
          camposForm.status = anterior?.status ?? "aberto";
        }
        if (t === "perfis") camposForm.curso_id = camposForm.curso_id || null;
        if (t === "ofertas") camposForm.status = anterior?.status ?? "prevista";
        await repo.salvar(t, {
          ...anterior,
          ...camposForm,
          ...(form.dataset.id ? { id: form.dataset.id } : {}),
        });
        bootstrap.Modal.getInstance(modalEl).hide();
        await atualizar();
        avisar("Registro salvo com sucesso.");
      }
    } finally {
      botao.disabled = false;
    }
  });
});

document.addEventListener("click", (event) => {
  const alvo = event.target.closest("[data-action]");
  if (!alvo) return;
  const { action, id } = alvo.dataset;
  if (action === "fechar-mensagem") {
    mensagem.innerHTML = "";
    return;
  }
  if (action === "conta-demo") {
    document.querySelector("#email").value = `${id}@demo.local`;
    document.querySelector("#senha").value = "demo123";
    document.querySelector("#login-form button").focus();
    return;
  }
  if (action === "aba") {
    estado.aba = id;
    renderizar();
    return;
  }
  if (action === "novo" || action === "editar") {
    abrirEditor(id);
    return;
  }
  if (action === "cadastro") {
    document.querySelector("#editor-titulo").textContent =
      "Criar conta de aluno";
    document.querySelector("#editor-corpo").innerHTML =
      '<form id="cadastro-form"><div class="modal-body"><p class="small text-secondary">Após o cadastro, a secretaria deverá atribuir seu curso.</p><label class="form-label" for="novo-nome">Nome completo</label><input class="form-control mb-3" id="novo-nome" name="nome" required maxlength="200" autocomplete="name"><label class="form-label" for="novo-email">E-mail</label><input class="form-control mb-3" id="novo-email" name="email" type="email" required maxlength="254" autocomplete="email"><label class="form-label" for="nova-senha">Senha (mínimo de 8 caracteres)</label><input class="form-control" id="nova-senha" name="senha" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></div><div class="modal-footer"><button class="btn btn-primary" type="submit">Criar conta</button></div></form>';
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
    return;
  }
  if (action === "sair")
    executar(async () => {
      await repo.sair();
      estado.usuario = null;
      estado.escolhas = {};
      login();
      location.hash = "";
      mensagem.innerHTML = "";
    });
  if (action === "confirmar")
    executar(async () => {
      await sistema.confirmar(estado.periodoId, estado.escolhas);
      estado.pagina = "matriculas";
      await atualizar();
      location.hash = "matriculas";
      avisar(
        "Matrículas confirmadas. O evento foi registrado na fila de cobranças.",
      );
    });
  if (action === "cancelar")
    confirmarDialogo(
      "Cancelar matrícula?",
      "A vaga será liberada e um ajuste será registrado na fila de cobranças.",
      async () => {
        await sistema.cancelar(id);
        await atualizar();
        avisar("Matrícula cancelada.");
      },
      true,
    );
  if (action === "excluir")
    confirmarDialogo(
      "Excluir registro?",
      "O registro será excluído se não possuir vínculos com outros cadastros.",
      async () => {
        await repo.excluir(estado.aba, id);
        await atualizar();
        avisar("Registro excluído.");
      },
      true,
    );
  if (action === "encerrar")
    confirmarDialogo(
      "Encerrar período?",
      "Essa ação é definitiva. Turmas com menos de três alunos serão canceladas; as demais ficarão ativas.",
      async () => {
        await sistema.encerrar(id);
        await atualizar();
        avisar("Período encerrado e situação das turmas atualizada.");
      },
      true,
    );
  if (action === "restaurar")
    confirmarDialogo(
      "Restaurar demonstração?",
      "As alterações dos dados fictícios neste navegador serão apagadas e você sairá do portal.",
      async () => {
        await repo.restaurarDemo();
        estado.usuario = null;
        estado.periodoId = null;
        estado.escolhas = {};
        login();
        location.hash = "";
        avisar("Demonstração restaurada.");
      },
      true,
    );
});

document.addEventListener("change", (event) => {
  if (event.target.id === "periodo")
    executar(async () => {
      estado.periodoId = event.target.value;
      estado.busca = "";
      await atualizar();
    });
  if (event.target.matches(".escolha")) {
    const { id } = event.target.dataset,
      valor = event.target.value;
    const quantidade = Object.entries(estado.escolhas).filter(
      ([chave, tipo]) => chave !== id && tipo === valor,
    ).length;
    if (valor && quantidade >= (valor === "obrigatoria" ? 4 : 2)) {
      event.target.value = estado.escolhas[id] ?? "";
      avisar(
        `Limite de ${valor === "obrigatoria" ? "4 primeiras opções" : "2 optativas"} atingido.`,
        true,
      );
      return;
    }
    if (valor) estado.escolhas[id] = valor;
    else delete estado.escolhas[id];
    document.querySelector("#plano").innerHTML = plano();
  }
  if (
    event.target.id === "campo-curso_id" &&
    document.querySelector("#registro-form")?.dataset.tabela === "ofertas"
  ) {
    const select = document.querySelector("#campo-disciplina_id");
    select.innerHTML =
      '<option value="">Selecione…</option>' +
      dados.disciplinas
        .filter((d) => d.curso_id === event.target.value)
        .map((d) => `<option value="${e(d.id)}">${e(d.nome)}</option>`)
        .join("");
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id !== "busca") return;
  estado.busca = event.target.value;
  document.querySelector("#catalogo-grid").innerHTML = cartoesDisciplinas();
});
window.addEventListener("hashchange", () => {
  if (!estado.usuario) return;
  const pagina = location.hash.slice(1);
  if (navegacao().some(([id]) => id === pagina)) {
    estado.pagina = pagina;
    renderizar();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
});

try {
  repo = criarRepositorio();
  sistema = new SistemaMatriculas(repo);
  estado.usuario = await repo.usuarioAtual();
  if (estado.usuario) {
    estado.pagina = location.hash.slice(1) || "inicio";
    await atualizar();
  } else login();
} catch (erro) {
  console.error(erro);
  app.innerHTML = `<main id="conteudo" class="container py-5"><h1 class="h3">Não foi possível iniciar o portal</h1><p>${e(erro.message)}</p><p>Verifique a configuração e recarregue a página.</p><button class="btn btn-primary" id="recarregar">Tentar novamente</button></main>`;
  document.querySelector("#recarregar").onclick = () => location.reload();
}
