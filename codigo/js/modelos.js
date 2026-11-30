export class Usuario {
  constructor(dados) {
    Object.assign(this, dados);
  }
  podeGerenciar() {
    return this.papel === "secretaria";
  }
}

export class Curso {
  constructor(dados) {
    Object.assign(this, dados);
  }
}

export class Disciplina {
  constructor(dados) {
    Object.assign(this, dados);
  }
}

export class PeriodoLetivo {
  constructor(dados) {
    Object.assign(this, dados);
  }
  estaAberto(agora = new Date()) {
    return (
      this.status === "aberto" &&
      agora >= new Date(this.inicio) &&
      agora <= new Date(this.fim)
    );
  }
}

export class Oferta {
  constructor(dados) {
    Object.assign(this, dados);
  }
  vagasDisponiveis(inscritos) {
    return Math.max(0, 60 - inscritos);
  }
}

export class Matricula {
  constructor(dados) {
    Object.assign(this, dados);
  }
}

export class NotificacaoCobranca {
  constructor(dados) {
    Object.assign(this, dados);
  }
}

export const TIPOS = { obrigatoria: "1ª opção", optativa: "Optativa" };
export const PAPEIS = {
  aluno: "Aluno",
  professor: "Professor",
  secretaria: "Secretaria",
};
