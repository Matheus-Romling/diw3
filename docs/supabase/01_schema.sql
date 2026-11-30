-- Laboratório 03. Execute uma vez em um projeto Supabase novo, no SQL Editor.
begin;

create table public.cursos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) between 1 and 200),
  creditos integer not null check (creditos between 1 and 1000)
);

create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 200),
  email text not null,
  papel text not null default 'aluno' check (papel in ('aluno', 'professor', 'secretaria')),
  curso_id uuid references public.cursos(id),
  registro text check (length(registro) <= 200)
);

create table public.disciplinas (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.cursos(id),
  codigo text not null unique check (length(trim(codigo)) between 1 and 200),
  nome text not null check (length(trim(nome)) between 1 and 200),
  creditos integer not null check (creditos between 1 and 1000),
  descricao text not null default '' check (length(descricao) <= 1000),
  unique (id, curso_id)
);

create table public.periodos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) between 1 and 200),
  inicio timestamptz not null,
  fim timestamptz not null,
  status text not null default 'aberto' check (status in ('aberto', 'encerrado')),
  check (fim > inicio)
);

create table public.ofertas (
  id uuid primary key default gen_random_uuid(),
  disciplina_id uuid not null,
  curso_id uuid not null,
  professor_id uuid not null references public.perfis(id),
  periodo_id uuid not null references public.periodos(id),
  horario text not null check (length(trim(horario)) between 1 and 200),
  status text not null default 'prevista' check (status in ('prevista', 'ativa', 'cancelada')),
  foreign key (disciplina_id, curso_id) references public.disciplinas(id, curso_id),
  unique (periodo_id, disciplina_id)
);

create table public.matriculas (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.perfis(id),
  oferta_id uuid not null references public.ofertas(id),
  tipo text not null check (tipo in ('obrigatoria', 'optativa')),
  status text not null default 'matriculada' check (status in ('matriculada', 'cancelada')),
  criada_em timestamptz not null default now(),
  unique (aluno_id, oferta_id)
);

-- Outbox transacional: o evento só existe se a matrícula também for persistida.
create table public.notificacoes_cobranca (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.perfis(id),
  periodo_id uuid not null references public.periodos(id),
  evento text not null check (evento in ('matricula_confirmada', 'matricula_cancelada', 'turma_cancelada')),
  dados jsonb not null,
  status text not null default 'pendente' check (status in ('pendente', 'entregue')),
  criada_em timestamptz not null default now(),
  entregue_em timestamptz
);

create index ofertas_periodo_idx on public.ofertas(periodo_id);
create index ofertas_professor_idx on public.ofertas(professor_id);
create index matriculas_oferta_idx on public.matriculas(oferta_id, status);
create index matriculas_aluno_idx on public.matriculas(aluno_id, status);
create index cobrancas_pendentes_idx on public.notificacoes_cobranca(status, criada_em);
create index perfis_curso_idx on public.perfis(curso_id);
create index disciplinas_curso_idx on public.disciplinas(curso_id);

create function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis(id, nome, email)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data->>'nome'), 200), ''), split_part(new.email, '@', 1)), new.email);
  -- Papel e curso nunca vêm de metadados controlados pelo usuário.
  return new;
end;
$$;
create trigger ao_criar_usuario after insert on auth.users
for each row execute function public.criar_perfil();

create function public.papel_atual()
returns text language sql stable security definer set search_path = '' as $$
  select papel from public.perfis where id = auth.uid();
$$;

create function public.validar_perfil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and (new.papel <> old.papel or new.id <> old.id or new.email <> old.email) then
    raise exception 'Perfil de acesso e e-mail são administrados no Supabase, não no navegador.';
  end if;
  if new.curso_id is distinct from old.curso_id and exists (
    select 1 from public.matriculas where aluno_id = old.id and status = 'matriculada'
  ) then raise exception 'Cancele as matrículas antes de alterar o curso do aluno.'; end if;
  if new.papel <> old.papel and (
    exists (select 1 from public.matriculas where aluno_id = old.id) or
    exists (select 1 from public.ofertas where professor_id = old.id)
  ) then raise exception 'Um perfil com histórico acadêmico não pode mudar de papel.'; end if;
  return new;
end;
$$;
create trigger validar_perfil before update on public.perfis
for each row execute function public.validar_perfil();

create function public.validar_periodo()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'aberto' then raise exception 'Um novo período deve começar aberto.'; end if;
  elsif current_setting('campus.encerrando', true) is distinct from 'sim' then
    if old.status = 'encerrado' then raise exception 'Um período encerrado não pode ser alterado.'; end if;
    if new.status <> old.status then raise exception 'Use a operação de encerramento do período.'; end if;
  end if;
  return new;
end;
$$;
create trigger validar_periodo before insert or update on public.periodos
for each row execute function public.validar_periodo();

create function public.validar_oferta()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('campus.encerrando', true) = 'sim' then return new; end if;
  if not exists (select 1 from public.perfis where id = new.professor_id and papel = 'professor') then
    raise exception 'Selecione um professor válido.';
  end if;
  if exists (select 1 from public.periodos where id = new.periodo_id and status = 'encerrado') then
    raise exception 'Não é possível alterar o currículo de um período encerrado.';
  end if;
  if new.status <> 'prevista' then raise exception 'A situação da turma é definida no encerramento.'; end if;
  if tg_op = 'UPDATE' and exists (select 1 from public.matriculas where oferta_id = old.id) then
    raise exception 'Uma oferta com histórico de matrículas não pode ser alterada.';
  end if;
  return new;
end;
$$;
create trigger validar_oferta before insert or update on public.ofertas
for each row execute function public.validar_oferta();

create function public.pode_ver_aluno(p_aluno_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.matriculas m join public.ofertas o on o.id = m.oferta_id
    where m.aluno_id = p_aluno_id and m.status = 'matriculada' and o.professor_id = auth.uid()
  );
$$;

create function public.contagens_ofertas()
returns table(oferta_id uuid, inscritos bigint)
language sql stable security definer set search_path = '' as $$
  select o.id, count(m.id) from public.ofertas o
  left join public.matriculas m on m.oferta_id = o.id and m.status = 'matriculada'
  where public.papel_atual() is not null group by o.id;
$$;

alter table public.cursos enable row level security;
alter table public.perfis enable row level security;
alter table public.disciplinas enable row level security;
alter table public.periodos enable row level security;
alter table public.ofertas enable row level security;
alter table public.matriculas enable row level security;
alter table public.notificacoes_cobranca enable row level security;

create policy ler_cursos on public.cursos for select to authenticated using (true);
create policy gerir_cursos on public.cursos for all to authenticated using (public.papel_atual() = 'secretaria') with check (public.papel_atual() = 'secretaria');
create policy ler_disciplinas on public.disciplinas for select to authenticated using (true);
create policy gerir_disciplinas on public.disciplinas for all to authenticated using (public.papel_atual() = 'secretaria') with check (public.papel_atual() = 'secretaria');
create policy ler_periodos on public.periodos for select to authenticated using (true);
create policy gerir_periodos on public.periodos for all to authenticated using (public.papel_atual() = 'secretaria') with check (public.papel_atual() = 'secretaria');
create policy ler_ofertas on public.ofertas for select to authenticated using (true);
create policy gerir_ofertas on public.ofertas for all to authenticated using (public.papel_atual() = 'secretaria') with check (public.papel_atual() = 'secretaria');

create policy ler_perfis on public.perfis for select to authenticated using (
  id = auth.uid() or papel = 'professor' or public.papel_atual() = 'secretaria' or
  (public.papel_atual() = 'professor' and public.pode_ver_aluno(id))
);
create policy editar_perfis on public.perfis for update to authenticated using (public.papel_atual() = 'secretaria') with check (public.papel_atual() = 'secretaria');
create policy ler_matriculas on public.matriculas for select to authenticated using (
  aluno_id = auth.uid() or public.papel_atual() = 'secretaria' or
  exists (select 1 from public.ofertas where id = oferta_id and professor_id = auth.uid())
);
create policy ler_cobrancas on public.notificacoes_cobranca for select to authenticated using (
  aluno_id = auth.uid() or public.papel_atual() = 'secretaria'
);

-- Nenhum cliente pode escrever diretamente nas matrículas ou nos eventos.
revoke all on public.cursos, public.perfis, public.disciplinas, public.periodos, public.ofertas, public.matriculas, public.notificacoes_cobranca from anon, authenticated;
grant select on public.cursos, public.perfis, public.disciplinas, public.periodos, public.ofertas, public.matriculas, public.notificacoes_cobranca to authenticated;
grant insert, update, delete on public.cursos, public.disciplinas, public.periodos, public.ofertas to authenticated;
grant update on public.perfis to authenticated;

create function public.notificar_cobranca(p_aluno_id uuid, p_periodo_id uuid, p_evento text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notificacoes_cobranca(aluno_id, periodo_id, evento, dados)
  select p_aluno_id, p_periodo_id, p_evento, jsonb_build_object(
    'creditos', coalesce(sum(d.creditos), 0),
    'matriculas', coalesce(jsonb_agg(jsonb_build_object('oferta_id', o.id, 'disciplina', d.nome, 'creditos', d.creditos, 'tipo', m.tipo)), '[]'::jsonb)
  )
  from public.matriculas m join public.ofertas o on o.id = m.oferta_id
  join public.disciplinas d on d.id = o.disciplina_id
  where m.aluno_id = p_aluno_id and o.periodo_id = p_periodo_id and m.status = 'matriculada';
end;
$$;

create function public.confirmar_matriculas(p_periodo_id uuid, p_obrigatorias uuid[], p_optativas uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_aluno public.perfis;
  v_periodo public.periodos;
  v_ids uuid[];
  v_oferta public.ofertas;
  v_atuais jsonb;
  v_novas jsonb;
begin
  if public.papel_atual() is distinct from 'aluno' then raise exception 'Somente alunos podem efetuar matrículas.'; end if;
  -- Mesmo bloqueio em confirmação, cancelamento e encerramento; serializa o período.
  -- O limite de 60 também é respeitado quando há acessos simultâneos.
  select * into v_periodo from public.periodos where id = p_periodo_id for update;
  if not found or v_periodo.status <> 'aberto' or now() < v_periodo.inicio or now() > v_periodo.fim then
    raise exception 'O período de matrículas está fechado.';
  end if;
  select * into v_aluno from public.perfis where id = auth.uid() for update;
  if p_obrigatorias is null or cardinality(p_obrigatorias) <> 4 then raise exception 'Selecione exatamente 4 disciplinas como 1ª opção.'; end if;
  if p_optativas is null or cardinality(p_optativas) > 2 then raise exception 'Selecione no máximo 2 disciplinas optativas.'; end if;
  v_ids := p_obrigatorias || p_optativas;
  if (select count(distinct id) from unnest(v_ids) as x(id)) <> cardinality(v_ids) then raise exception 'Disciplinas duplicadas ou inválidas.'; end if;
  if (select count(*) from public.ofertas where id = any(v_ids) and periodo_id = p_periodo_id and curso_id = v_aluno.curso_id and status = 'prevista') <> cardinality(v_ids) then
    raise exception 'Selecione disciplinas disponíveis para seu curso e período.';
  end if;
  perform 1 from public.ofertas where periodo_id = p_periodo_id order by id for update;
  for v_oferta in select * from public.ofertas where id = any(v_ids) loop
    if (select count(*) from public.matriculas where oferta_id = v_oferta.id and status = 'matriculada') >= 60
    and not exists (select 1 from public.matriculas where oferta_id = v_oferta.id and aluno_id = v_aluno.id and status = 'matriculada') then
      raise exception 'Uma das disciplinas atingiu o limite de 60 alunos.';
    end if;
  end loop;
  select coalesce(jsonb_object_agg(m.oferta_id::text, m.tipo), '{}'::jsonb) into v_atuais
  from public.matriculas m join public.ofertas o on o.id = m.oferta_id
  where m.aluno_id = v_aluno.id and o.periodo_id = p_periodo_id and m.status = 'matriculada';
  select jsonb_object_agg(id::text, tipo) into v_novas from (
    select unnest(p_obrigatorias) id, 'obrigatoria' tipo
    union all select unnest(p_optativas), 'optativa'
  ) x;
  if v_atuais = v_novas then return; end if;
  update public.matriculas set status = 'cancelada'
  where aluno_id = v_aluno.id and oferta_id in (select id from public.ofertas where periodo_id = p_periodo_id) and status = 'matriculada';
  insert into public.matriculas(aluno_id, oferta_id, tipo, status)
  select v_aluno.id, x.id, x.tipo, 'matriculada' from (
    select unnest(p_obrigatorias) id, 'obrigatoria' tipo
    union all select unnest(p_optativas), 'optativa'
  ) x
  on conflict (aluno_id, oferta_id) do update set tipo = excluded.tipo, status = 'matriculada';
  perform public.notificar_cobranca(v_aluno.id, p_periodo_id, 'matricula_confirmada');
end;
$$;

create function public.cancelar_matricula(p_matricula_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_matricula public.matriculas;
  v_periodo public.periodos;
  v_periodo_id uuid;
begin
  if public.papel_atual() is distinct from 'aluno' then raise exception 'Somente alunos podem cancelar suas matrículas.'; end if;
  select o.periodo_id into v_periodo_id from public.matriculas m join public.ofertas o on o.id = m.oferta_id
  where m.id = p_matricula_id and m.aluno_id = auth.uid();
  if not found then raise exception 'Matrícula não encontrada.'; end if;
  select * into v_periodo from public.periodos where id = v_periodo_id for update;
  if v_periodo.status <> 'aberto' or now() < v_periodo.inicio or now() > v_periodo.fim then raise exception 'O período de matrículas está fechado.'; end if;
  perform 1 from public.perfis where id = auth.uid() for update;
  select * into v_matricula from public.matriculas where id = p_matricula_id for update;
  if v_matricula.status <> 'matriculada' then raise exception 'Essa matrícula já foi cancelada.'; end if;
  update public.matriculas set status = 'cancelada' where id = p_matricula_id;
  perform public.notificar_cobranca(auth.uid(), v_periodo_id, 'matricula_cancelada');
end;
$$;

create function public.encerrar_periodo(p_periodo_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_periodo public.periodos;
  v_aluno_id uuid;
  v_afetados uuid[];
begin
  if public.papel_atual() is distinct from 'secretaria' then raise exception 'Acesso exclusivo da secretaria.'; end if;
  select * into v_periodo from public.periodos where id = p_periodo_id for update;
  if not found or v_periodo.status = 'encerrado' then raise exception 'Período já encerrado ou não encontrado.'; end if;
  if now() <= v_periodo.fim then raise exception 'Aguarde a data final de matrículas.'; end if;
  perform 1 from public.ofertas where periodo_id = p_periodo_id order by id for update;
  perform set_config('campus.encerrando', 'sim', true);
  update public.ofertas o set status = case
    when (select count(*) from public.matriculas m where m.oferta_id = o.id and m.status = 'matriculada') >= 3 then 'ativa'
    else 'cancelada' end where o.periodo_id = p_periodo_id;
  select array_agg(distinct m.aluno_id) into v_afetados from public.matriculas m join public.ofertas o on o.id = m.oferta_id
  where o.periodo_id = p_periodo_id and o.status = 'cancelada' and m.status = 'matriculada';
  update public.matriculas m set status = 'cancelada' from public.ofertas o
  where m.oferta_id = o.id and o.periodo_id = p_periodo_id and o.status = 'cancelada' and m.status = 'matriculada';
  update public.periodos set status = 'encerrado' where id = p_periodo_id;
  foreach v_aluno_id in array coalesce(v_afetados, '{}'::uuid[]) loop
    perform public.notificar_cobranca(v_aluno_id, p_periodo_id, 'turma_cancelada');
  end loop;
  perform set_config('campus.encerrando', 'nao', true);
end;
$$;

-- Funções definer não ficam executáveis anonimamente nem expõem os auxiliares.
revoke execute on function public.criar_perfil(), public.validar_perfil(), public.validar_periodo(), public.validar_oferta(), public.notificar_cobranca(uuid, uuid, text), public.papel_atual(), public.pode_ver_aluno(uuid), public.contagens_ofertas(), public.confirmar_matriculas(uuid, uuid[], uuid[]), public.cancelar_matricula(uuid), public.encerrar_periodo(uuid) from public, anon, authenticated;
grant execute on function public.papel_atual(), public.pode_ver_aluno(uuid), public.contagens_ofertas(), public.confirmar_matriculas(uuid, uuid[], uuid[]), public.cancelar_matricula(uuid), public.encerrar_periodo(uuid) to authenticated;
grant usage on schema public to authenticated;

commit;
