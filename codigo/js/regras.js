import { PeriodoLetivo } from "./modelos.js";

export function exigir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem);
}

export function validarPlano({
  usuario,
  periodo,
  ofertas,
  matriculas,
  obrigatorias,
  optativas,
}) {
  exigir(
    usuario?.papel === "aluno",
    "Somente alunos podem efetuar matrículas.",
  );
  exigir(
    periodo && new PeriodoLetivo(periodo).estaAberto(),
    "O período de matrículas está fechado.",
  );
  exigir(
    obrigatorias.length === 4,
    "Selecione exatamente 4 disciplinas como 1ª opção.",
  );
  exigir(optativas.length <= 2, "Selecione no máximo 2 disciplinas optativas.");
  const ids = [...obrigatorias, ...optativas];
  exigir(
    new Set(ids).size === ids.length,
    "Uma disciplina não pode aparecer nas duas opções.",
  );
  for (const id of ids) {
    const oferta = ofertas.find((item) => item.id === id);
    exigir(
      oferta &&
        oferta.periodo_id === periodo.id &&
        oferta.curso_id === usuario.curso_id &&
        oferta.status !== "cancelada",
      "Selecione disciplinas disponíveis para seu curso e período.",
    );
    const inscritos =
      oferta.inscritos ??
      matriculas.filter((m) => m.oferta_id === id && m.status === "matriculada")
        .length;
    const jaInscrito = matriculas.some(
      (m) =>
        m.oferta_id === id &&
        m.aluno_id === usuario.id &&
        m.status === "matriculada",
    );
    exigir(
      inscritos < 60 || jaInscrito,
      "Uma das disciplinas selecionadas atingiu o limite de 60 alunos.",
    );
  }
}
