-- Execute depois de 01_schema.sql. Pode executar novamente sem duplicar o catálogo.
begin;
insert into public.cursos(id, nome, creditos) values
('10000000-0000-4000-8000-000000000001', 'Engenharia de Software', 240),
('10000000-0000-4000-8000-000000000002', 'Ciência da Computação', 240)
on conflict do nothing;

insert into public.disciplinas(id, curso_id, codigo, nome, creditos, descricao) values
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'DIW', 'Desenvolvimento de Interfaces Web', 4, 'Interfaces, acessibilidade e aplicações para a web.'),
('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'AED', 'Algoritmos e Estruturas de Dados', 4, 'Resolução de problemas e organização de dados.'),
('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'BD', 'Banco de Dados', 4, 'Modelagem relacional e consultas com SQL.'),
('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'ES', 'Engenharia de Software', 4, 'Processos, requisitos e qualidade de software.'),
('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'IHC', 'Interação Humano-Computador', 2, 'Design centrado nas pessoas e usabilidade.'),
('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 'RC', 'Redes de Computadores', 4, 'Arquitetura de redes e protocolos de comunicação.'),
('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 'SI', 'Segurança da Informação', 2, 'Fundamentos de proteção de dados e sistemas.'),
('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', 'MAT', 'Matemática Discreta', 4, 'Lógica, conjuntos e fundamentos matemáticos.')
on conflict do nothing;
commit;
-- Cadastre períodos e ofertas pela interface da secretaria depois de criar os usuários.
