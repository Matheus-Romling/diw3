import { CONFIG } from "./config.js";
import { criarDadosDemo } from "./dados-demo.js";
import { exigir, validarPlano } from "./regras.js";
import { PeriodoLetivo } from "./modelos.js";

const CHAVE = "diw3-matriculas-demo-v1";
const SESSAO = "diw3-matriculas-demo-usuario";
const TABELAS = [
  "cursos",
  "perfis",
  "disciplinas",
  "periodos",
  "ofertas",
  "matriculas",
  "notificacoes_cobranca",
];

export class RepositorioDemo {
  modo = "demo";
  constructor() {
    try {
      this.dados = JSON.parse(localStorage.getItem(CHAVE));
    } catch {
      /* Restaura dados inválidos. */
    }
    if (!this.dados?.periodos || !this.dados?.perfis) {
      this.dados = criarDadosDemo();
      this.persistir();
    }
  }
  persistir() {
    localStorage.setItem(CHAVE, JSON.stringify(this.dados));
  }
  async usuarioAtual() {
    return (
      this.dados.perfis.find((p) => p.id === sessionStorage.getItem(SESSAO)) ??
      null
    );
  }
  async entrar(email, senha) {
    exigir(senha === "demo123", "Use a senha de demonstração: demo123.");
    const usuario = this.dados.perfis.find(
      (p) => p.email.toLowerCase() === email.trim().toLowerCase(),
    );
    exigir(usuario, "Conta de demonstração não encontrada.");
    sessionStorage.setItem(SESSAO, usuario.id);
    return usuario;
  }
  async sair() {
    sessionStorage.removeItem(SESSAO);
  }
  async cadastrar() {
    throw new Error(
      "O cadastro real de contas estará disponível após configurar o Supabase. Use uma das contas de demonstração.",
    );
  }
  async carregar() {
    // Releitura evita sobrescrever alterações feitas em outra aba.
    const atual = localStorage.getItem(CHAVE);
    if (atual) this.dados = JSON.parse(atual);
    return structuredClone(this.dados);
  }
  async salvar(tabela, dados) {
    const usuario = await this.usuarioAtual();
    exigir(usuario?.papel === "secretaria", "Acesso exclusivo da secretaria.");
    exigir(
      ["cursos", "disciplinas", "periodos", "ofertas", "perfis"].includes(
        tabela,
      ),
      "Operação não permitida.",
    );
    const registro = { ...dados, id: dados.id || crypto.randomUUID() };
    const anterior = this.dados[tabela].find((item) => item.id === registro.id);
    const unico =
      tabela === "disciplinas"
        ? "codigo"
        : ["cursos", "periodos"].includes(tabela)
          ? "nome"
          : null;
    if (unico)
      exigir(
        !this.dados[tabela].some(
          (item) => item.id !== registro.id && item[unico] === registro[unico],
        ),
        "Já existe um registro com esse nome ou código.",
      );
    if (tabela === "perfis" && anterior) {
      exigir(
        anterior.papel === registro.papel,
        "O perfil de acesso é definido na criação da conta.",
      );
      exigir(
        !this.dados.matriculas.some(
          (m) => m.aluno_id === registro.id && m.status === "matriculada",
        ) || anterior.curso_id === registro.curso_id,
        "Cancele as matrículas antes de alterar o curso do aluno.",
      );
    }
    if (tabela === "periodos") {
      exigir(
        new Date(registro.inicio) < new Date(registro.fim),
        "O fim do período deve ser posterior ao início.",
      );
      exigir(
        anterior?.status !== "encerrado",
        "Um período encerrado não pode ser reaberto.",
      );
    }
    if (tabela === "ofertas") {
      const d = this.dados.disciplinas.find(
        (d) => d.id === registro.disciplina_id,
      );
      exigir(
        d && d.curso_id === registro.curso_id,
        "A disciplina deve pertencer ao curso da oferta.",
      );
      exigir(
        this.dados.perfis.some(
          (p) => p.id === registro.professor_id && p.papel === "professor",
        ),
        "Selecione um professor.",
      );
      exigir(
        !this.dados.ofertas.some(
          (o) =>
            o.id !== registro.id &&
            o.periodo_id === registro.periodo_id &&
            o.disciplina_id === registro.disciplina_id,
        ),
        "Essa disciplina já está no currículo do período.",
      );
      exigir(
        !anterior ||
          !this.dados.matriculas.some((m) => m.oferta_id === anterior.id),
        "Uma oferta com histórico de matrículas não pode ser alterada.",
      );
      exigir(
        this.dados.periodos.find((p) => p.id === registro.periodo_id)
          ?.status !== "encerrado",
        "O período está encerrado.",
      );
    }
    if (
      tabela === "disciplinas" &&
      anterior &&
      registro.curso_id !== anterior.curso_id
    )
      exigir(
        !this.dados.ofertas.some((o) => o.disciplina_id === anterior.id),
        "Uma disciplina ofertada não pode mudar de curso.",
      );
    if (anterior) Object.assign(anterior, registro);
    else this.dados[tabela].push(registro);
    this.persistir();
  }
  async excluir(tabela, id) {
    exigir(
      (await this.usuarioAtual())?.papel === "secretaria",
      "Acesso exclusivo da secretaria.",
    );
    const dependencias = {
      cursos: [
        ["disciplinas", "curso_id"],
        ["perfis", "curso_id"],
      ],
      disciplinas: [["ofertas", "disciplina_id"]],
      ofertas: [["matriculas", "oferta_id"]],
      periodos: [
        ["ofertas", "periodo_id"],
        ["notificacoes_cobranca", "periodo_id"],
      ],
    };
    exigir(dependencias[tabela], "Este registro não pode ser excluído.");
    for (const [origem, campo] of dependencias[tabela])
      exigir(
        !this.dados[origem].some((r) => r[campo] === id),
        "Este registro possui vínculos e não pode ser excluído.",
      );
    this.dados[tabela] = this.dados[tabela].filter((r) => r.id !== id);
    this.persistir();
  }
  notificar(alunoId, periodoId, evento) {
    const itens = this.dados.matriculas.filter(
      (m) =>
        m.aluno_id === alunoId &&
        m.status === "matriculada" &&
        this.dados.ofertas.some(
          (o) => o.id === m.oferta_id && o.periodo_id === periodoId,
        ),
    );
    const matriculas = itens.map((m) => {
      const disciplina = this.dados.disciplinas.find(
        (d) =>
          d.id ===
          this.dados.ofertas.find((o) => o.id === m.oferta_id).disciplina_id,
      );
      return {
        oferta_id: m.oferta_id,
        disciplina: disciplina.nome,
        creditos: disciplina.creditos,
        tipo: m.tipo,
      };
    });
    this.dados.notificacoes_cobranca.push({
      id: crypto.randomUUID(),
      aluno_id: alunoId,
      periodo_id: periodoId,
      evento,
      status: "pendente",
      criada_em: new Date().toISOString(),
      dados: {
        matriculas,
        creditos: matriculas.reduce((s, m) => s + m.creditos, 0),
      },
    });
  }
  async confirmar(periodoId, obrigatorias, optativas) {
    await this.carregar();
    const usuario = await this.usuarioAtual();
    validarPlano({
      usuario,
      periodo: this.dados.periodos.find((p) => p.id === periodoId),
      ofertas: this.dados.ofertas,
      matriculas: this.dados.matriculas,
      obrigatorias,
      optativas,
    });
    const atuais = this.dados.matriculas.filter(
      (m) =>
        m.aluno_id === usuario.id &&
        m.status === "matriculada" &&
        this.dados.ofertas.some(
          (o) => o.id === m.oferta_id && o.periodo_id === periodoId,
        ),
    );
    const escolhas = [
      ...obrigatorias.map((id) => [id, "obrigatoria"]),
      ...optativas.map((id) => [id, "optativa"]),
    ];
    if (
      atuais.length === escolhas.length &&
      escolhas.every(([id, tipo]) =>
        atuais.some((m) => m.oferta_id === id && m.tipo === tipo),
      )
    )
      return;
    atuais.forEach((m) => {
      m.status = "cancelada";
    });
    escolhas.forEach(([id, tipo]) => {
      let m = this.dados.matriculas.find(
        (m) => m.aluno_id === usuario.id && m.oferta_id === id,
      );
      if (!m) {
        m = {
          id: crypto.randomUUID(),
          aluno_id: usuario.id,
          oferta_id: id,
          criada_em: new Date().toISOString(),
        };
        this.dados.matriculas.push(m);
      }
      Object.assign(m, { tipo, status: "matriculada" });
    });
    this.notificar(usuario.id, periodoId, "matricula_confirmada");
    this.persistir();
  }
  async cancelar(id) {
    await this.carregar();
    const usuario = await this.usuarioAtual();
    const m = this.dados.matriculas.find(
      (m) =>
        m.id === id && m.aluno_id === usuario?.id && m.status === "matriculada",
    );
    exigir(usuario?.papel === "aluno" && m, "Matrícula não encontrada.");
    const oferta = this.dados.ofertas.find((o) => o.id === m.oferta_id);
    exigir(
      new PeriodoLetivo(
        this.dados.periodos.find((p) => p.id === oferta.periodo_id),
      ).estaAberto(),
      "O período de matrículas está fechado.",
    );
    m.status = "cancelada";
    this.notificar(usuario.id, oferta.periodo_id, "matricula_cancelada");
    this.persistir();
  }
  async encerrar(id) {
    await this.carregar();
    exigir(
      (await this.usuarioAtual())?.papel === "secretaria",
      "Acesso exclusivo da secretaria.",
    );
    const periodo = this.dados.periodos.find((p) => p.id === id);
    exigir(
      periodo && periodo.status !== "encerrado",
      "Período já encerrado ou não encontrado.",
    );
    exigir(
      new Date() > new Date(periodo.fim),
      "Aguarde a data final de matrículas ou ajuste o período.",
    );
    const afetados = new Set();
    this.dados.ofertas
      .filter((o) => o.periodo_id === id)
      .forEach((o) => {
        const matriculas = this.dados.matriculas.filter(
          (m) => m.oferta_id === o.id && m.status === "matriculada",
        );
        o.status = matriculas.length >= 3 ? "ativa" : "cancelada";
        if (o.status === "cancelada")
          matriculas.forEach((m) => {
            m.status = "cancelada";
            afetados.add(m.aluno_id);
          });
      });
    periodo.status = "encerrado";
    afetados.forEach((aluno) => this.notificar(aluno, id, "turma_cancelada"));
    this.persistir();
  }
  async restaurarDemo() {
    this.dados = criarDadosDemo();
    this.persistir();
    await this.sair();
  }
}

export class RepositorioSupabase {
  modo = "supabase";
  constructor() {
    exigir(
      globalThis.supabase,
      "Não foi possível carregar a biblioteca do Supabase.",
    );
    this.client = globalThis.supabase.createClient(
      CONFIG.supabaseUrl,
      CONFIG.supabasePublicKey,
    );
  }
  async resultado(consulta) {
    const { data, error } = await consulta;
    if (error) throw new Error(error.message);
    return data;
  }
  async usuarioAtual() {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session) return null;
    return this.resultado(
      this.client
        .from("perfis")
        .select("*")
        .eq("id", data.session.user.id)
        .single(),
    );
  }
  async entrar(email, senha) {
    await this.resultado(
      this.client.auth.signInWithPassword({
        email: email.trim(),
        password: senha,
      }),
    );
    return this.usuarioAtual();
  }
  async sair() {
    await this.resultado(this.client.auth.signOut());
  }
  async cadastrar(nome, email, senha) {
    return this.resultado(
      this.client.auth.signUp({
        email,
        password: senha,
        options: { data: { nome } },
      }),
    );
  }
  async carregar() {
    const resultados = await Promise.all(
      TABELAS.map((t) => this.resultado(this.client.from(t).select("*"))),
    );
    const dados = Object.fromEntries(TABELAS.map((t, i) => [t, resultados[i]]));
    const contagens = await this.resultado(
      this.client.rpc("contagens_ofertas"),
    );
    dados.ofertas.forEach((o) => {
      o.inscritos = Number(
        contagens.find((c) => c.oferta_id === o.id)?.inscritos ?? 0,
      );
    });
    return dados;
  }
  async salvar(tabela, dados) {
    const { id, inscritos, ...campos } = dados;
    await this.resultado(
      id
        ? this.client.from(tabela).update(campos).eq("id", id)
        : this.client.from(tabela).insert(campos),
    );
  }
  async excluir(tabela, id) {
    await this.resultado(this.client.from(tabela).delete().eq("id", id));
  }
  async confirmar(periodoId, obrigatorias, optativas) {
    await this.resultado(
      this.client.rpc("confirmar_matriculas", {
        p_periodo_id: periodoId,
        p_obrigatorias: obrigatorias,
        p_optativas: optativas,
      }),
    );
  }
  async cancelar(id) {
    await this.resultado(
      this.client.rpc("cancelar_matricula", { p_matricula_id: id }),
    );
  }
  async encerrar(id) {
    await this.resultado(
      this.client.rpc("encerrar_periodo", { p_periodo_id: id }),
    );
  }
}

export function criarRepositorio() {
  exigir(
    Boolean(CONFIG.supabaseUrl) === Boolean(CONFIG.supabasePublicKey),
    "Preencha a URL e a chave pública do Supabase em js/config.js.",
  );
  return CONFIG.supabaseUrl ? new RepositorioSupabase() : new RepositorioDemo();
}
