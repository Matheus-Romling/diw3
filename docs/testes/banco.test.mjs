import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("PostgreSQL: permissões, confirmação, capacidade, cancelamento, encerramento e outbox", async () => {
  const db = new PGlite();
  try {
    // Simula apenas o contrato de auth.users/auth.uid(). O Auth hospedado não é simulado.
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
    await db.exec(
      await readFile(
        new URL("../supabase/01_schema.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL("../supabase/02_dados_iniciais.sql", import.meta.url),
        "utf8",
      ),
    );
    const uid = (i) => `30000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    const periodoId = "40000000-0000-4000-8000-000000000001";
    const cursoId = "10000000-0000-4000-8000-000000000001";
    const alunos = Array.from({ length: 61 }, (_, i) => uid(i + 3));
    await db.query(
      "insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3),($4,$5,$6)",
      [
        uid(1),
        "secretaria@teste.local",
        { nome: "Secretaria" },
        uid(2),
        "professor@teste.local",
        { nome: "Professor", papel: "secretaria" },
      ],
    );
    assert.equal(
      (await db.query("select papel from public.perfis where id=$1", [uid(2)]))
        .rows[0].papel,
      "aluno",
      "metadados não podem elevar privilégio",
    );
    await db.query("update public.perfis set papel='secretaria' where id=$1", [
      uid(1),
    ]);
    await db.query("update public.perfis set papel='professor' where id=$1", [
      uid(2),
    ]);
    await db.query("insert into auth.users(id,email) values ($1,$2)", [
      uid(100),
      "professor-sem-turma@teste.local",
    ]);
    await db.query("update public.perfis set papel='professor' where id=$1", [
      uid(100),
    ]);
    for (const id of alunos)
      await db.query("insert into auth.users(id,email) values ($1,$2)", [
        id,
        `${id}@teste.local`,
      ]);
    await db.query("update public.perfis set curso_id=$1 where papel='aluno'", [
      cursoId,
    ]);
    await db.query(
      "insert into public.periodos(id,nome,inicio,fim) values ($1,'Teste',now()-interval '1 day',now()+interval '1 day')",
      [periodoId],
    );
    const ds = (
      await db.query("select * from public.disciplinas order by codigo")
    ).rows;
    for (const d of ds)
      await db.query(
        "insert into public.ofertas(disciplina_id,curso_id,professor_id,periodo_id,horario) values ($1,$2,$3,$4,'Segunda 19h')",
        [d.id, cursoId, uid(2), periodoId],
      );
    const ofertas = (
      await db.query("select id from public.ofertas order by id")
    ).rows.map((r) => r.id);
    async function como(id, acao) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id,
      ]);
      await db.exec("set role authenticated");
      try {
        return await acao();
      } finally {
        await db.exec("reset role");
        await db.query("select set_config('request.jwt.claim.sub','',false)");
      }
    }
    const confirmar = (id, ob = ofertas.slice(0, 4), op = []) =>
      como(id, () =>
        db.query(
          "select public.confirmar_matriculas($1,$2::uuid[],$3::uuid[])",
          [periodoId, ob, op],
        ),
      );
    await assert.rejects(() => confirmar(uid(2)), /Somente alunos/);
    await assert.rejects(
      () => confirmar(alunos[0], ofertas.slice(0, 3)),
      /exatamente 4/,
    );
    await assert.rejects(
      () => confirmar(alunos[0], ofertas.slice(0, 4), ofertas.slice(4, 7)),
      /máximo 2/,
    );
    await assert.rejects(
      () => confirmar(alunos[0], ofertas.slice(0, 4), [ofertas[0]]),
      /duplicadas/,
    );
    await confirmar(alunos[0], ofertas.slice(0, 4), ofertas.slice(4, 6));
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.notificacoes_cobranca",
        )
      ).rows[0].n,
      1,
    );
    await confirmar(alunos[0], ofertas.slice(0, 4), ofertas.slice(4, 6));
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.notificacoes_cobranca",
        )
      ).rows[0].n,
      1,
      "repetição idêntica não duplica evento",
    );
    // Plano substituído atomicamente; optativas anteriores liberadas.
    await confirmar(alunos[0]);
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.matriculas where aluno_id=$1 and status='matriculada'",
          [alunos[0]],
        )
      ).rows[0].n,
      4,
    );
    // Capacidade: 60 planos válidos, nenhum registro parcial ao tentar o 61º.
    for (const id of alunos.slice(1, 60)) await confirmar(id);
    await assert.rejects(() => confirmar(alunos[60]), /60 alunos/);
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.matriculas where aluno_id=$1",
          [alunos[60]],
        )
      ).rows[0].n,
      0,
    );
    // Cada aluno enxerga só seu histórico; secretaria vê todos; professor vê suas turmas.
    assert.equal(
      (
        await como(alunos[1], () =>
          db.query("select count(*)::int n from public.matriculas"),
        )
      ).rows[0].n,
      4,
    );
    assert.equal(
      (
        await como(uid(2), () =>
          db.query("select count(*)::int n from public.matriculas"),
        )
      ).rows[0].n,
      242,
    );
    assert.equal(
      (
        await como(uid(100), () =>
          db.query("select count(*)::int n from public.matriculas"),
        )
      ).rows[0].n,
      0,
      "professor sem turma não lê matrículas de outros professores",
    );
    assert.equal(
      (
        await como(alunos[1], () =>
          db.query("select * from public.perfis where id=$1", [alunos[2]]),
        )
      ).rows.length,
      0,
      "aluno não lê o cadastro de outro aluno",
    );
    assert.equal(
      (
        await como(uid(100), () =>
          db.query("select * from public.perfis where papel='aluno'"),
        )
      ).rows.length,
      0,
      "professor sem turma não lê cadastros de alunos",
    );
    const alteracao = await como(alunos[1], () =>
      db.query(
        "update public.perfis set papel='secretaria' where id=$1 returning *",
        [alunos[1]],
      ),
    );
    assert.equal(
      alteracao.rows.length,
      0,
      "RLS oculta a linha do aluno para atualização",
    );
    assert.equal(
      (
        await db.query("select papel from public.perfis where id=$1", [
          alunos[1],
        ])
      ).rows[0].papel,
      "aluno",
    );
    await assert.rejects(
      () =>
        como(uid(1), () =>
          db.query("update public.perfis set papel='secretaria' where id=$1", [
            alunos[1],
          ]),
        ),
      /administrados/,
    );
    await assert.rejects(
      () =>
        como(alunos[1], () =>
          db.query(
            "insert into public.matriculas(aluno_id,oferta_id,tipo) values ($1,$2,'optativa')",
            [alunos[1], ofertas[7]],
          ),
        ),
      /permission denied/,
    );
    await assert.rejects(
      () =>
        como(alunos[1], () =>
          db.query(
            "insert into public.cursos(nome,creditos) values ('Intrusão',1)",
          ),
        ),
      /row-level security/,
    );
    await assert.rejects(
      () =>
        como(uid(1), () =>
          db.query("update public.perfis set curso_id=$1 where id=$2", [
            "10000000-0000-4000-8000-000000000002",
            alunos[0],
          ]),
        ),
      /Cancele/,
    );
    const matricula = (
      await db.query(
        "select id from public.matriculas where aluno_id=$1 and oferta_id=$2",
        [alunos[0], ofertas[0]],
      )
    ).rows[0];
    await assert.rejects(
      () =>
        como(alunos[1], () =>
          db.query("select public.cancelar_matricula($1)", [matricula.id]),
        ),
      /não encontrada/,
    );
    await como(alunos[0], () =>
      db.query("select public.cancelar_matricula($1)", [matricula.id]),
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.matriculas where oferta_id=$1 and status='matriculada'",
          [ofertas[0]],
        )
      ).rows[0].n,
      59,
    );
    await assert.rejects(
      () => confirmar(alunos[60]),
      /60 alunos/,
      "as outras três turmas ainda estão lotadas",
    );
    const restantes = (
      await db.query(
        "select id from public.matriculas where aluno_id=$1 and status='matriculada'",
        [alunos[0]],
      )
    ).rows;
    for (const m of restantes)
      await como(alunos[0], () =>
        db.query("select public.cancelar_matricula($1)", [m.id]),
      );
    await confirmar(alunos[60]);
    // Uma turma com dois alunos deve cair; com três alunos deve ser mantida.
    for (const id of alunos.slice(1, 4))
      await confirmar(id, ofertas.slice(0, 4), [
        ofertas[6],
        ...(id === alunos[3] ? [] : [ofertas[7]]),
      ]);
    await assert.rejects(
      () =>
        como(alunos[0], () =>
          db.query("select public.encerrar_periodo($1)", [periodoId]),
        ),
      /exclusivo/,
    );
    await assert.rejects(
      () =>
        como(uid(1), () =>
          db.query("select public.encerrar_periodo($1)", [periodoId]),
        ),
      /data final/,
    );
    await como(uid(1), () =>
      db.query(
        "update public.periodos set inicio=now()-interval '3 days', fim=now()-interval '1 day' where id=$1",
        [periodoId],
      ),
    );
    await assert.rejects(() => confirmar(alunos[0]), /fechado/);
    await assert.rejects(
      () =>
        como(alunos[1], () =>
          db.query("select public.cancelar_matricula($1)", [matricula.id]),
        ),
      /não encontrada/,
    );
    await como(uid(1), () =>
      db.query("select public.encerrar_periodo($1)", [periodoId]),
    );
    assert.equal(
      (
        await db.query("select status from public.ofertas where id=$1", [
          ofertas[6],
        ])
      ).rows[0].status,
      "ativa",
    );
    assert.equal(
      (
        await db.query("select status from public.ofertas where id=$1", [
          ofertas[7],
        ])
      ).rows[0].status,
      "cancelada",
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.notificacoes_cobranca where evento='turma_cancelada'",
        )
      ).rows[0].n,
      2,
    );
    const snapshot = (
      await db.query(
        "select dados from public.notificacoes_cobranca where evento='turma_cancelada' limit 1",
      )
    ).rows[0].dados;
    assert.equal(
      snapshot.matriculas.length,
      5,
      "cobrança contém somente matrículas restantes",
    );
    await assert.rejects(
      () =>
        como(uid(1), () =>
          db.query("update public.periodos set status='aberto' where id=$1", [
            periodoId,
          ]),
        ),
      /encerrado/,
    );
    await db.exec("set role anon");
    await assert.rejects(
      () => db.query("select * from public.perfis"),
      /permission denied/,
    );
    await assert.rejects(
      () => db.query("select public.contagens_ofertas()"),
      /permission denied/,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});
