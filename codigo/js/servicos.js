import {
  Curso,
  Disciplina,
  Matricula,
  NotificacaoCobranca,
  Oferta,
  PeriodoLetivo,
  Usuario,
} from "./modelos.js";

export class SistemaMatriculas {
  constructor(repositorio) {
    this.repositorio = repositorio;
  }
  async carregar() {
    const dados = await this.repositorio.carregar();
    const modelos = {
      cursos: Curso,
      disciplinas: Disciplina,
      matriculas: Matricula,
      notificacoes_cobranca: NotificacaoCobranca,
      ofertas: Oferta,
      periodos: PeriodoLetivo,
      perfis: Usuario,
    };
    Object.entries(modelos).forEach(([tabela, Modelo]) => {
      dados[tabela] = dados[tabela].map((item) => new Modelo(item));
    });
    this.dados = dados;
    return dados;
  }
  inscritos(ofertaId) {
    const oferta = this.dados.ofertas.find((o) => o.id === ofertaId);
    return (
      oferta?.inscritos ??
      this.dados.matriculas.filter(
        (m) => m.oferta_id === ofertaId && m.status === "matriculada",
      ).length
    );
  }
  confirmar(periodoId, escolhas) {
    return this.repositorio.confirmar(
      periodoId,
      Object.keys(escolhas).filter((id) => escolhas[id] === "obrigatoria"),
      Object.keys(escolhas).filter((id) => escolhas[id] === "optativa"),
    );
  }
  cancelar(id) {
    return this.repositorio.cancelar(id);
  }
  encerrar(id) {
    return this.repositorio.encerrar(id);
  }
}
