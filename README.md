# Campus · Sistema de Matrículas

<img src="codigo/assets/img/marca.svg" alt="Marca do Campus" width="72">

Portal acadêmico desenvolvido para o **Laboratório 03 de Desenvolvimento de Interfaces Web**, do curso de Engenharia de Software. Alunos organizam suas matrículas, professores consultam suas turmas e a secretaria administra o currículo de cada semestre.

Este README adapta as seções pertinentes do [template fornecido](docs/template_README.md). O enunciado original permanece em [docs](docs/DIW_-_LABORATÓRIO_03_-_Sistema_de_Matrículas.pdf).

## Status do projeto

Primeira versão do protótipo implementada. A demonstração local funciona com dados fictícios. A integração com Supabase está preparada, com autenticação, esquema SQL, políticas de acesso e transações; ainda é necessário criar e configurar o projeto remoto para utilizá-la.

## Índice

- [Funcionalidades principais](#funcionalidades-principais)
- [Modelo de análise e histórias de usuário](#modelo-de-análise-e-histórias-de-usuário)
- [Regras de negócio](#regras-de-negócio)
- [Tecnologias utilizadas](#tecnologias-utilizadas)
- [Arquitetura e modelagem](#arquitetura-e-modelagem)
- [Instalação e execução](#instalação-e-execução)
- [Configuração do Supabase](#configuração-do-supabase)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Demonstração](#demonstração)
- [Testes](#testes)
- [Decisões e limites do protótipo](#decisões-e-limites-do-protótipo)
- [Documentações utilizadas](#documentações-utilizadas)

## Sobre o projeto

O sistema substitui a organização manual de inscrições por um portal com currículo semestral, controle de vagas, acesso por perfil e histórico de matrículas. A oferta de uma disciplina associa o catálogo do curso a um professor e a um período letivo. Ao concluir as inscrições, a secretaria define quais turmas terão alunos suficientes para funcionar.

## Funcionalidades principais

| Perfil | Funcionalidades |
| --- | --- |
| Aluno | Consultar currículo do seu curso, buscar disciplinas e professores, montar plano com 4 primeiras opções e até 2 optativas, confirmar e cancelar inscrições, consultar histórico e eventos de cobrança. |
| Professor | Consultar suas turmas e os nomes, registros e e-mails dos alunos matriculados. |
| Secretaria | Cadastrar, editar e excluir cursos, disciplinas, períodos e ofertas sem vínculos impeditivos; editar dados de alunos e professores; atribuir curso ao aluno; gerar currículo semestral e encerrar o período de matrículas. |
| Todos | Login e logout; consulta das orientações; seleção de semestre; interface adaptada a dispositivos móveis. |

No modo Supabase, o aluno pode criar uma conta na tela inicial. A atribuição de professor ou secretaria é uma operação administrativa no Supabase, nunca uma escolha no cadastro público.

## Modelo de análise e histórias de usuário

![Diagrama de casos de uso](docs/diagramas/casos-de-uso.svg)

Fonte UML: [casos-de-uso.puml](docs/diagramas/casos-de-uso.puml).

| ID | História de usuário | Critérios de aceitação |
| --- | --- | --- |
| HU01 | Como usuário, quero entrar com e-mail e senha para acessar as funções do meu perfil. | Supabase Auth valida as credenciais; a interface usa o perfil persistido; as políticas do banco restringem o acesso. |
| HU02 | Como aluno, quero consultar o currículo do meu curso e semestre para planejar meus estudos. | Listar disciplina, créditos, professor, horário, vagas e situação; permitir busca. |
| HU03 | Como aluno, quero confirmar quatro primeiras opções e até duas optativas para me inscrever no semestre. | Validar prazo, curso, duplicidade, quantidade e capacidade; salvar o plano inteiro na mesma transação. |
| HU04 | Como aluno, quero cancelar uma inscrição durante o prazo para liberar minha vaga. | Somente o titular pode cancelar; preservar histórico; registrar ajuste na fila de cobranças. |
| HU05 | Como aluno, quero consultar minhas matrículas para acompanhar meu plano. | Mostrar inscrições do semestre, classificação e situação; manter a consulta depois do encerramento. |
| HU06 | Como professor, quero consultar os alunos de cada turma sob minha responsabilidade. | Listar apenas as próprias turmas e seus alunos efetivamente matriculados. |
| HU07 | Como secretaria, quero manter cursos e disciplinas para organizar a estrutura acadêmica. | Curso tem nome e créditos; disciplina pertence a um curso; vínculos impedem exclusões inconsistentes. |
| HU08 | Como secretaria, quero manter dados de alunos e professores para atualizar os cadastros. | Editar nome e registro; atribuir curso ao aluno; impedir mudança de curso com inscrições ativas. |
| HU09 | Como secretaria, quero definir o período de matrículas e gerar o currículo semestral. | Informar início e fim; vincular disciplina e professor ao semestre; impedir oferta duplicada no mesmo período. |
| HU10 | Como secretaria, quero encerrar o período para confirmar as turmas viáveis. | Após a data final, ativar turmas com pelo menos 3 alunos e cancelar as demais; impedir reabertura. |
| HU11 | Como responsável pela cobrança, quero receber eventos de matrícula para calcular a cobrança do semestre. | Registrar evento e fotografia dos créditos e inscrições na mesma transação; disponibilizar eventos pendentes para futura entrega ao sistema externo. |
| HU12 | Como aluno, quero criar minha conta para solicitar acesso ao portal. | Criar usuário via Supabase Auth; perfil inicial sempre aluno; confirmar e-mail conforme configuração; secretaria atribui o curso. |

## Regras de negócio

| ID | Regra | Implementação |
| --- | --- | --- |
| RN01 | Curso possui nome, créditos e disciplinas. | `cursos`, `disciplinas` e formulários da secretaria. |
| RN02 | Confirmação exige exatamente 4 primeiras opções e permite de 0 a 2 optativas. | `validarPlano()` e RPC `confirmar_matriculas`. |
| RN03 | Uma disciplina não pode ser repetida no plano; deve pertencer ao curso e período do aluno. | Validação do domínio, chaves e transação PostgreSQL. |
| RN04 | Inscrições e cancelamentos só ocorrem entre início e fim do período aberto. | `PeriodoLetivo.estaAberto()` e validação de horário no banco. |
| RN05 | Uma oferta aceita no máximo 60 matrículas ativas. | Contagem e bloqueio transacional no PostgreSQL. |
| RN06 | No encerramento, turma com menos de 3 alunos é cancelada; as demais ficam ativas. | RPC `encerrar_periodo`. |
| RN07 | Confirmações, cancelamentos e turmas canceladas notificam a cobrança. | Outbox `notificacoes_cobranca`, persistida junto com a alteração. |
| RN08 | Professor consulta apenas alunos de suas turmas; aluno consulta apenas seu histórico. | Políticas RLS, JWT do Supabase e consultas filtradas na interface. |
| RN09 | Cancelamentos preservam o registro e liberam a vaga. | `matriculas.status = 'cancelada'`. |
| RN10 | Período encerrado não pode ser reaberto; oferta com histórico não pode ser alterada. | Triggers PostgreSQL e verificações na interface. |

## Tecnologias utilizadas

- **HTML5, CSS3 e JavaScript**, com módulos ES e classes de domínio.
- **Bootstrap 5.3.8**, com formulários, tabelas, botões e modais.
- **Supabase PostgreSQL**, com relacionamentos, RLS e funções transacionais.
- **Supabase Auth** para autenticação por e-mail e senha.
- **supabase-js 2.120.0** para acesso ao Supabase no navegador.
- **PlantUML** para casos de uso, classes e arquitetura.
- **Node.js 22 ou superior**, opcional para o servidor estático e necessário para os testes.
- **Node Test Runner, PGlite e Playwright**, apenas para verificação.

Bootstrap e supabase-js estão incluídos em `codigo/assets/vendor/`, com suas licenças. A aplicação não depende de instalação de pacotes nem de CDNs para abrir a demonstração.

## Arquitetura e modelagem

![Diagrama de arquitetura](docs/diagramas/arquitetura.svg)

| Camada | Responsabilidade | Arquivos |
| --- | --- | --- |
| Apresentação | Telas, navegação por fragmentos, eventos e formulários. | `index.html`, `assets/css/style.css`, `js/app.js` |
| Domínio | Entidades, calendário e validação do plano. | `js/modelos.js`, `js/regras.js` |
| Serviço | Coordenação das matrículas, contagens e instanciação dos modelos. | `js/servicos.js` |
| Persistência | Implementações de demonstração e Supabase com o mesmo contrato. | `js/repositorio.js`, `js/dados-demo.js`, `js/config.js` |
| Banco e autorização | Tabelas, RLS, gatilhos e funções para matrícula, cancelamento e encerramento. | `docs/supabase/01_schema.sql` |

O navegador oferece validações imediatas; o banco repete as regras para proteger a persistência real. O bloqueio do período serializa confirmações, cancelamentos e encerramento, impedindo que acessos simultâneos ultrapassem a capacidade das turmas. É uma solução simples para o escopo acadêmico; grandes volumes podem exigir bloqueios mais granulares.

![Diagrama de classes](docs/diagramas/classes.svg)

As classes em `modelos.js` correspondem às entidades persistidas. Os três perfis são valores de `Usuario.papel`. As senhas são administradas pelo Supabase Auth e não entram na tabela `perfis`. Os detalhes e fontes editáveis estão em [docs/diagramas](docs/diagramas/README.md).

## Instalação e execução

Na raiz do repositório:

```powershell
node codigo/servidor.mjs
```

Abra **http://localhost:5500**. Para encerrar o servidor, pressione `Ctrl+C`.

Também é possível servir a raiz do repositório com a extensão Live Server do VS Code: o `index.html` da raiz abre automaticamente `codigo/index.html`. A pasta `codigo/` também pode ser servida diretamente. Use um servidor HTTP: abrir `index.html` por duplo clique não carrega corretamente os módulos ES nos navegadores.

### Contas de demonstração

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno@demo.local` | `demo123` |
| Professor | `professor@demo.local` | `demo123` |
| Secretaria | `secretaria@demo.local` | `demo123` |

Os botões na tela de acesso preenchem as credenciais. A demonstração começa com dois cursos, oito disciplinas, dois professores e inscrições fictícias para explorar as turmas. O período começa sete dias antes e termina quatorze dias depois da criação dos dados. O botão **Restaurar dados** reinicia o cenário.

O modo de demonstração persiste no `localStorage` e guarda apenas o identificador do perfil em `sessionStorage`. É uma simulação local, sem autenticação real. Ao configurar o Supabase, as operações passam a usar a sessão do Auth e o banco remoto; os dados fictícios não são migrados automaticamente.

## Configuração do Supabase

1. Crie um projeto Supabase.
2. Execute [01_schema.sql](docs/supabase/01_schema.sql) uma vez no SQL Editor de um projeto novo.
3. Execute [02_dados_iniciais.sql](docs/supabase/02_dados_iniciais.sql) para incluir os cursos e as disciplinas de exemplo.
4. Preencha `supabaseUrl` e `supabasePublicKey` em [config.js](codigo/js/config.js), usando a URL do projeto e a chave pública publishable ou anon.
5. Crie as contas e atribua os perfis administrativos conforme o [guia do Supabase](docs/supabase/README.md).
6. Entre como secretaria, atribua curso aos alunos, crie o período letivo e adicione as ofertas ao currículo.

As chaves públicas são próprias para uso no navegador; as políticas RLS controlam o acesso. A chave `service_role` pertence exclusivamente ao servidor e não deve ser colocada no projeto cliente.

## Estrutura de pastas

A organização criada no repositório foi preservada:

```text
diw3/
├── index.html                    # Entrada da raiz; abre codigo/index.html
├── codigo/
│   ├── index.html
│   ├── servidor.mjs              # Servidor estático opcional
│   ├── assets/
│   │   ├── css/style.css
│   │   ├── img/marca.svg
│   │   └── vendor/                # Bootstrap, supabase-js e licenças
│   └── js/
│       ├── app.js
│       ├── config.js
│       ├── dados-demo.js
│       ├── modelos.js
│       ├── regras.js
│       ├── repositorio.js
│       └── servicos.js
├── docs/
│   ├── DIW_-_LABORATÓRIO_03_-_Sistema_de_Matrículas.pdf
│   ├── template_README.md
│   ├── diagramas/                 # Fontes PlantUML e exportações SVG
│   ├── supabase/                  # SQL e guia de configuração
│   └── testes/                    # Regras, banco e testes de interface
└── README.md
```

## Demonstração

![Visão geral do aluno no modo de demonstração](docs/imagens/painel-aluno.png)

1. Acesse como aluno, abra **Disciplinas disponíveis** e selecione quatro primeiras opções e até duas optativas.
2. Confirme o plano. Confira **Minhas matrículas** e **Cobranças**.
3. Cancele uma inscrição durante o prazo; confira a liberação da vaga e o novo evento de cobrança.
4. Saia e entre como professor para consultar **Minhas turmas** e os alunos inscritos.
5. Entre como secretaria, abra **Gestão acadêmica** e explore os cadastros e o currículo.
6. Para simular o encerramento, edite o período com início e fim no passado. Clique em **Encerrar**: turmas com pelo menos três alunos ficam ativas, as outras são canceladas.

## Testes

As dependências de teste ficam em `docs/testes/` e não são necessárias para executar o portal.

```powershell
npm.cmd install --prefix docs/testes
npm.cmd test --prefix docs/testes
```

O comando executa os testes de domínio e o esquema SQL em PostgreSQL embutido via PGlite, incluindo RLS, permissões, capacidade de 60 vagas, plano atômico, idempotência, cancelamento e encerramento. O contrato mínimo de `auth.users` e `auth.uid()` é simulado para verificar a lógica SQL; isso não testa o serviço de Auth hospedado nem concorrência entre conexões reais.

Para testar a interface com Chromium:

```powershell
cd docs/testes
npx.cmd playwright install chromium
npm.cmd run test:interface
```

Ou, usando Microsoft Edge já instalado no Windows, a partir da raiz:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
npm.cmd run test:interface --prefix docs/testes
```

Os testes de interface cobrem confirmação e persistência de matrículas, cancelamento, notificações, consulta de professor, manutenção de curso, encerramento pela secretaria e navegação em tela móvel. O servidor de testes é iniciado e encerrado automaticamente na porta 5501.

## Decisões e limites do protótipo

- **Optativas:** o enunciado não detalha uma lista de espera nem a promoção automática de alternativas. Nesta versão, optativas são inscrições efetivas e entram no limite de vagas, nos créditos e na fila de cobranças. Essa interpretação está explícita na interface e pode ser revista conforme o feedback da disciplina.
- **Cancelamento:** confirmar o plano exige quatro primeiras opções; cancelar individualmente pode deixar menos de quatro. Uma nova confirmação exige completar novamente as quatro primeiras opções.
- **Encerramento:** a secretaria executa o encerramento depois do prazo. As inscrições e os cancelamentos já ficam bloqueados por data, mesmo antes dessa operação. Não foi configurado um agendador remoto.
- **Cobrança:** as notificações são gravadas na outbox. Não há endereço de sistema financeiro definido no enunciado; portanto, não existe envio externo nem cobrança monetária implementada. O [guia de integração](docs/supabase/README.md#integração-com-cobranças) descreve o contrato para a próxima etapa.
- **Escopo acadêmico:** pré-requisitos, conflitos de horário e valores por crédito não foram definidos no PDF e não são inferidos automaticamente.
- **Validação remota:** login, confirmação de e-mail e Data API do Supabase precisam ser verificados após a criação do projeto; ainda não há credenciais configuradas.
- **Modelos:** esta é a primeira versão produzida. As próximas correções em aula devem atualizar os diagramas e o código juntos; o Git preserva as revisões.
- **Publicação:** a entrega permanece local neste repositório. Não foi criado deploy nem alterado o repositório remoto.

## Documentações utilizadas

- [Bootstrap 5](https://getbootstrap.com/docs/5.3/getting-started/introduction/)
- [supabase-js](https://supabase.com/docs/reference/javascript/introduction)
- [Supabase Auth: cadastro](https://supabase.com/docs/reference/javascript/auth-signup)
- [Supabase: perfis de usuário](https://supabase.com/docs/guides/auth/managing-user-data)
- [Supabase: Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [PlantUML](https://plantuml.com/)

## Contexto acadêmico

Engenharia de Software · Desenvolvimento de Interfaces Web · Laboratório 03 — Sistema de Matrículas. Professor: João Paulo Carneiro Aramuni.
