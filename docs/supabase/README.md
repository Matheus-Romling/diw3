# Configuração do Supabase

Este guia completa o modo remoto do protótipo. Nenhum projeto remoto foi criado automaticamente.

## 1. Criar as tabelas e regras

Em um projeto Supabase novo, abra **SQL Editor** e execute nesta ordem:

1. [01_schema.sql](01_schema.sql): tabelas, gatilho de perfil, índices, permissões, RLS e RPCs.
2. [02_dados_iniciais.sql](02_dados_iniciais.sql): catálogo de cursos e disciplinas.

O primeiro script é uma instalação inicial, executada em uma transação, e não uma migração idempotente. Não o execute sobre um banco que já possua essas tabelas. O segundo pode ser repetido sem duplicar as linhas de exemplo.

## 2. Configurar o cliente

Copie a URL do projeto e a chave **publishable** ou **anon** nas configurações de API do projeto. Edite `codigo/js/config.js`:

```javascript
export const CONFIG = Object.freeze({
  supabaseUrl: 'https://SEU-PROJETO.supabase.co',
  supabasePublicKey: 'SUA-CHAVE-PUBLICA',
});
```

Esses valores identificam o backend público. Não use `service_role`, chave secret, senha do banco ou JWT particular no navegador. Configure **Authentication → URL Configuration** para aceitar sua origem local, por exemplo `http://localhost:5500`, e o endereço de produção quando houver.

Com os dois campos vazios, o portal usa demonstração. Se apenas um estiver preenchido, o portal informa o erro de configuração, sem alternar silenciosamente para os dados fictícios.

## 3. Criar usuários e atribuir perfis

O gatilho em `auth.users` cria automaticamente uma linha em `public.perfis`. O cadastro público sempre gera um aluno; metadados enviados pelo cliente não definem o perfil nem o curso.

1. Crie as contas de secretaria e professor em **Authentication → Users → Add user**, com e-mail e senha, confirmando o e-mail conforme o fluxo escolhido. Use contas próprias de teste, não as contas `@demo.local`.
2. No SQL Editor, atribua os papéis por e-mail. Substitua os e-mails do exemplo pelos que você criou:

```sql
update public.perfis set papel = 'secretaria'
where email = 'secretaria@seu-dominio.com';

update public.perfis set papel = 'professor'
where email = 'professor@seu-dominio.com';
```

3. Alunos podem se cadastrar em **Criar conta de aluno** na tela de acesso ou ser criados em Authentication. Se a confirmação de e-mail estiver habilitada, devem confirmar a mensagem antes de entrar.
4. Entre no portal como secretaria. Em **Gestão acadêmica → Pessoas**, atribua o curso ao aluno e, se desejar, preencha seu registro.

Nome, registro e curso são editáveis pela secretaria. Perfil de acesso e e-mail são administrados no Supabase. Perfis com histórico de matrículas ou ofertas não podem mudar de papel. Trocas de curso exigem cancelar as matrículas ativas.

Não há tabela de senhas na aplicação. Contas reais não usam as senhas da demonstração.

## 4. Criar o currículo e testar

1. Em **Períodos**, cadastre o semestre e as datas de início e fim.
2. Selecione esse semestre no seletor superior.
3. Em **Currículo**, adicione pelo menos quatro ofertas: curso, disciplina, professor, período e horário.
4. Entre como aluno desse curso e confirme as matrículas.
5. Verifique os registros em `matriculas` e `notificacoes_cobranca` e consulte as turmas como professor.
6. Após o fim do prazo, entre como secretaria e encerre o período.

Para simular o tempo em uma apresentação, a secretaria pode editar um período ainda não encerrado, colocando início e fim no passado, e então encerrá-lo. Não é permitido reabrir um período encerrado.

## 5. Segurança e transações

| Objeto | Acesso permitido |
| --- | --- |
| Catálogo, períodos e ofertas | Leitura autenticada; manutenção pela secretaria. |
| Perfis | Próprio usuário; professores do catálogo; secretaria; professor também consulta alunos inscritos em suas turmas. |
| Matrículas | Aluno titular, professor da oferta ou secretaria; escrita apenas pelas funções transacionais. |
| Notificações | Leitura pelo aluno titular ou secretaria; escrita pelas transações internas. |
| Perfis de acesso | Atribuição administrativa, fora do cadastro público. |

As RPCs usam `security definer`, caminho de busca fixo e verificação explícita do perfil e de `auth.uid()`. Os auxiliares internos não podem ser chamados pelo cliente. Cada mutação de matrícula bloqueia o período; a confirmação valida todo o plano antes da escrita. A confirmação idêntica é idempotente, sem duplicar notificações.

## Integração com cobranças

O PDF não informa o endpoint ou protocolo financeiro. O protótipo implementa uma **outbox transacional**: a matrícula e seu evento são persistidos juntos, evitando confirmação sem registro de notificação. A entrega externa ainda não está implementada.

Exemplo de evento:

```json
{
  "id": "identificador-unico-do-evento",
  "aluno_id": "identificador-do-aluno",
  "periodo_id": "identificador-do-periodo",
  "evento": "matricula_confirmada",
  "status": "pendente",
  "dados": {
    "creditos": 16,
    "matriculas": [
      { "oferta_id": "identificador-da-oferta", "disciplina": "Banco de Dados", "creditos": 4, "tipo": "obrigatoria" }
    ]
  }
}
```

O exemplo abrevia a lista de matrículas. `dados.creditos` é a soma de todas as inscrições restantes no plano naquele momento; não representa uma soma incremental a cobrar.

O consumidor futuro deverá:

1. Ler eventos pendentes em ordem de criação usando uma credencial de servidor.
2. Enviar cada evento ao destino financeiro, usando `id` como chave de idempotência.
3. Somente após a confirmação do destino, atualizar `status = 'entregue'` e `entregue_em`.
4. Repetir entregas que falharem, preservando os eventos para auditoria. Se houver múltiplos consumidores, implementar reserva de processamento, por exemplo `FOR UPDATE SKIP LOCKED`.

Eventos disponíveis: `matricula_confirmada`, `matricula_cancelada` e `turma_cancelada`. Uma turma cancelada gera uma fotografia corrigida por aluno afetado; inscrições canceladas não entram nos créditos dessa fotografia. Um destino financeiro deve substituir o plano daquele aluno/semestre pela fotografia recebida, em vez de somar todos os eventos.

## Verificação após configurar o projeto

- Confirmar login, logout e confirmação de e-mail com contas reais.
- Verificar se a secretaria consegue manter os cadastros e atribuir curso.
- Confirmar um plano como aluno e observar a persistência após recarregar a página.
- Verificar que um segundo aluno não lê o histórico ou as notificações do primeiro.
- Verificar que o professor consulta apenas os alunos de suas ofertas.
- Validar chamadas pela Data API para confirmar a combinação das concessões com RLS.
- Em um ambiente de teste, validar acessos simultâneos próximos ao limite de vagas.

As verificações locais de SQL não substituem a validação de autenticação e de infraestrutura no projeto hospedado.
