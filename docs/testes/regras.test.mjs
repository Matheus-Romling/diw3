import { test } from "node:test";
import assert from "node:assert/strict";
import { criarDadosDemo } from "../../codigo/js/dados-demo.js";
import { validarPlano } from "../../codigo/js/regras.js";
import { PeriodoLetivo } from "../../codigo/js/modelos.js";

function plano() {
  const d = criarDadosDemo();
  return {
    usuario: d.perfis[0],
    periodo: d.periodos[0],
    ofertas: d.ofertas,
    matriculas: d.matriculas,
    obrigatorias: d.ofertas.slice(0, 4).map((o) => o.id),
    optativas: [],
  };
}

test("aceita quatro primeiras opções e até duas optativas", () => {
  const p = plano();
  p.optativas = ["oferta-5", "oferta-6"];
  assert.doesNotThrow(() => validarPlano(p));
});
test("rejeita menos de quatro primeiras opções, três optativas e duplicidade", () => {
  const p = plano();
  assert.throws(
    () => validarPlano({ ...p, obrigatorias: ["oferta-1"] }),
    /exatamente 4/,
  );
  assert.throws(
    () =>
      validarPlano({ ...p, optativas: ["oferta-5", "oferta-6", "oferta-7"] }),
    /máximo 2/,
  );
  assert.throws(
    () => validarPlano({ ...p, optativas: ["oferta-1"] }),
    /duas opções/,
  );
});
test("bloqueia disciplina de outro curso, período fechado e usuário sem permissão", () => {
  const p = plano();
  assert.throws(
    () => validarPlano({ ...p, usuario: { ...p.usuario, curso_id: "outro" } }),
    /seu curso/,
  );
  assert.throws(
    () =>
      validarPlano({ ...p, periodo: { ...p.periodo, status: "encerrado" } }),
    /fechado/,
  );
  assert.throws(
    () => validarPlano({ ...p, usuario: { ...p.usuario, papel: "professor" } }),
    /Somente alunos/,
  );
});
test("bloqueia a 61ª inscrição, mas permite manter a própria vaga", () => {
  const p = plano();
  p.ofertas[0].inscritos = 60;
  assert.throws(() => validarPlano(p), /60 alunos/);
  p.matriculas.push({
    aluno_id: p.usuario.id,
    oferta_id: p.ofertas[0].id,
    status: "matriculada",
  });
  assert.doesNotThrow(() => validarPlano(p));
});
test("respeita datas e estado do período", () => {
  const p = new PeriodoLetivo({
    inicio: "2026-01-01T12:00:00Z",
    fim: "2026-01-02T12:00:00Z",
    status: "aberto",
  });
  assert.equal(p.estaAberto(new Date("2026-01-01T11:59:59Z")), false);
  assert.equal(p.estaAberto(new Date(p.inicio)), true);
  assert.equal(p.estaAberto(new Date(p.fim)), true);
  assert.equal(p.estaAberto(new Date("2026-01-02T12:00:01Z")), false);
});
