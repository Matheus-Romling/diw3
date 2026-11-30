# Modelagem UML

| Modelo | Fonte editável | Diagrama exportado |
| --- | --- | --- |
| Casos de uso | [casos-de-uso.puml](casos-de-uso.puml) | [casos-de-uso.svg](casos-de-uso.svg) |
| Classes | [classes.puml](classes.puml) | [classes.svg](classes.svg) |
| Arquitetura | [arquitetura.puml](arquitetura.puml) | [arquitetura.svg](arquitetura.svg) |

Os arquivos PlantUML são a fonte dos diagramas. A versão 1 representa esta primeira implementação; não foram inventadas versões anteriores nem feedback de aula. Atualize fonte e exportação quando o projeto mudar. O Git mantém o histórico das próximas revisões.

Para exportar com Java e PlantUML disponíveis:

```powershell
java -jar C:/caminho/plantuml.jar -charset UTF-8 -tsvg docs/diagramas/*.puml
```

Foi utilizado o layout Smetana, dispensando a instalação do Graphviz.

## Decisões da primeira versão

- Os três perfis são representados pelo atributo `Usuario.papel`, conforme a tabela `perfis`; não existem subclasses vazias sem correspondência no código.
- `Disciplina` representa o catálogo do curso; `Oferta` vincula disciplina, professor e período. Isso permite currículos diferentes em semestres distintos.
- `Matricula` preserva a situação da inscrição e sua classificação como primeira opção ou optativa. Cancelamentos não apagam o histórico.
- O limite de 60 refere-se às matrículas ativas; o histórico pode conter mais registros cancelados.
- Os repositórios possuem o mesmo contrato por duck typing. `SistemaMatriculas` instancia as classes ao carregar os registros e coordena as operações.
- As verificações no navegador ajudam a interação; as funções PostgreSQL e as políticas RLS protegem os dados reais.
- O sistema financeiro é externo. O protótipo registra notificações transacionalmente; a entrega por um consumidor é indicada como integração futura.
