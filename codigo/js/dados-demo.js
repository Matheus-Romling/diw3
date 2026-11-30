export function criarDadosDemo() {
  const agora = new Date();
  const inicio = new Date(agora);
  inicio.setDate(inicio.getDate() - 7);
  const fim = new Date(agora);
  fim.setDate(fim.getDate() + 14);
  const perfis = [
    {
      id: "aluno-1",
      nome: "Marina Oliveira",
      email: "aluno@demo.local",
      papel: "aluno",
      curso_id: "curso-1",
      registro: "20260001",
    },
    {
      id: "professor-1",
      nome: "João Almeida",
      email: "professor@demo.local",
      papel: "professor",
      curso_id: null,
      registro: "PROF001",
    },
    {
      id: "secretaria-1",
      nome: "Ana Costa",
      email: "secretaria@demo.local",
      papel: "secretaria",
      curso_id: null,
      registro: "SEC001",
    },
    {
      id: "professor-2",
      nome: "Camila Santos",
      email: "camila@demo.local",
      papel: "professor",
      curso_id: null,
      registro: "PROF002",
    },
    ...["Lucas Ferreira", "Beatriz Lima", "Pedro Souza"].map((nome, i) => ({
      id: `aluno-${i + 2}`,
      nome,
      email: `aluno${i + 2}@demo.local`,
      papel: "aluno",
      curso_id: "curso-1",
      registro: `2026000${i + 2}`,
    })),
  ];
  const disciplinas = [
    [
      "DIW",
      "Desenvolvimento de Interfaces Web",
      4,
      "Interfaces, acessibilidade e aplicações para a web.",
    ],
    [
      "AED",
      "Algoritmos e Estruturas de Dados",
      4,
      "Resolução de problemas e organização de dados.",
    ],
    ["BD", "Banco de Dados", 4, "Modelagem relacional e consultas com SQL."],
    [
      "ES",
      "Engenharia de Software",
      4,
      "Processos, requisitos e qualidade de software.",
    ],
    [
      "IHC",
      "Interação Humano-Computador",
      2,
      "Design centrado nas pessoas e usabilidade.",
    ],
    [
      "RC",
      "Redes de Computadores",
      4,
      "Arquitetura de redes e protocolos de comunicação.",
    ],
    [
      "SI",
      "Segurança da Informação",
      2,
      "Fundamentos de proteção de dados e sistemas.",
    ],
    [
      "MAT",
      "Matemática Discreta",
      4,
      "Lógica, conjuntos e fundamentos matemáticos.",
    ],
  ].map(([codigo, nome, creditos, descricao], i) => ({
    id: `disciplina-${i + 1}`,
    curso_id: "curso-1",
    codigo,
    nome,
    creditos,
    descricao,
  }));
  const ofertas = disciplinas.map((d, i) => ({
    id: `oferta-${i + 1}`,
    disciplina_id: d.id,
    curso_id: d.curso_id,
    professor_id: i % 2 ? "professor-2" : "professor-1",
    periodo_id: "periodo-1",
    status: "prevista",
    horario: [
      "Segunda · 19h às 20h40",
      "Terça · 19h às 20h40",
      "Quarta · 19h às 20h40",
      "Quinta · 19h às 20h40",
      "Sexta · 19h às 20h40",
      "Sábado · 8h às 9h40",
      "Sexta · 20h50 às 22h30",
      "Segunda · 20h50 às 22h30",
    ][i],
  }));
  const matriculas = ofertas
    .slice(0, 4)
    .flatMap((o) =>
      perfis
        .filter((p) => ["aluno-2", "aluno-3", "aluno-4"].includes(p.id))
        .map((p) => ({
          id: `${p.id}-${o.id}`,
          aluno_id: p.id,
          oferta_id: o.id,
          tipo: "obrigatoria",
          status: "matriculada",
          criada_em: agora.toISOString(),
        })),
    );
  return {
    cursos: [
      { id: "curso-1", nome: "Engenharia de Software", creditos: 240 },
      { id: "curso-2", nome: "Ciência da Computação", creditos: 240 },
    ],
    perfis,
    disciplinas,
    ofertas,
    matriculas,
    periodos: [
      {
        id: "periodo-1",
        nome: `${agora.getFullYear()}.2`,
        inicio: inicio.toISOString(),
        fim: fim.toISOString(),
        status: "aberto",
      },
    ],
    notificacoes_cobranca: [],
  };
}
