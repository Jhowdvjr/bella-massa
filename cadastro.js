const aviso = document.getElementById("aviso");
const formConta = document.getElementById("form-conta");
const formCadastro = document.getElementById("form-cadastro");
const dadosCliente = document.getElementById("dados");
const sair = document.getElementById("sair");
const formSenha = document.getElementById("form-senha");
const esqueci = document.getElementById("esqueci");
const editar = document.getElementById("editar");
const cancelar = document.getElementById("cancelar");
const excluir = document.getElementById("excluir");
const tituloFicha = document.getElementById("titulo-ficha");
const linhaConsentimento = document.getElementById("linha-consentimento");

// Cadastro já salvo do cliente logado, se houver
let clienteAtual = null;

// O mesmo formulário serve para criar e para editar
function prepararFicha(editando) {
  formCadastro.reset();
  cpf.setCustomValidity("");
  tituloFicha.textContent = editando ? "Altere o que precisar e salve." : "Falta pouco: complete seu cadastro.";
  // O consentimento já foi dado quando o cadastro foi criado
  linhaConsentimento.hidden = editando;
  formCadastro.elements.consentimento.required = !editando;
  cancelar.hidden = !editando;
}

// O link do e-mail volta para esta página com estas informações no endereço.
// Precisam ser lidas antes de o Supabase limpá-las.
const retorno = new URLSearchParams(location.hash.slice(1));
let recuperando = retorno.get("type") === "recovery";

const banco = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// O aniversário não pode ser uma data futura
const hoje = new Date();
formCadastro.elements.aniversario.max = [
  hoje.getFullYear(),
  String(hoje.getMonth() + 1).padStart(2, "0"),
  String(hoje.getDate()).padStart(2, "0")
].join("-");

// Confere os dois dígitos verificadores do CPF
function cpfValido(valor) {
  const n = valor.replace(/\D/g, "");
  if (n.length !== 11 || /^(\d)\1{10}$/.test(n)) return false;
  return [9, 10].every((tamanho) => {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += n[i] * (tamanho + 1 - i);
    return (soma * 10) % 11 % 10 === Number(n[tamanho]);
  });
}

const cpf = formCadastro.elements.cpf;
cpf.addEventListener("input", () => {
  cpf.setCustomValidity(cpfValido(cpf.value) ? "" : "CPF inválido");
});

// Mostra a parte certa da página: entrar, completar cadastro ou meus dados
async function atualizar() {
  formConta.hidden = formCadastro.hidden = formSenha.hidden = dadosCliente.hidden = sair.hidden = editar.hidden = excluir.hidden = true;
  clienteAtual = null;

  const { data: { session } } = await banco.auth.getSession();
  if (!session) {
    formConta.hidden = false;
    return;
  }
  sair.hidden = false;
  if (recuperando) {
    formSenha.hidden = false;
    return;
  }

  excluir.hidden = false;

  const { data: cliente, error } = await banco.from("clientes").select().maybeSingle();
  if (error) {
    aviso.textContent = "Não foi possível carregar seus dados. Tente de novo.";
    return;
  }
  if (!cliente) {
    prepararFicha(false);
    formCadastro.hidden = false;
    return;
  }

  clienteAtual = cliente;
  editar.hidden = false;
  dadosCliente.replaceChildren();
  [
    ["Nome", cliente.nome],
    ["E-mail", session.user.email],
    ["Telefone", cliente.telefone],
    ["CPF", cliente.cpf],
    ["Endereço", cliente.endereco],
    ["Aniversário", cliente.aniversario.split("-").reverse().join("/")]
  ].forEach(([rotulo, valor]) => {
    const linha = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = rotulo;
    dd.textContent = valor;
    linha.append(dt, dd);
    dadosCliente.append(linha);
  });
  dadosCliente.hidden = false;
}

const errosConta = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme seu e-mail antes de entrar.",
  user_already_exists: "Este e-mail já tem conta. Use Entrar.",
  weak_password: "Escolha uma senha mais forte.",
  over_email_send_rate_limit: "Muitas tentativas. Espere um pouco."
};

formConta.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const criar = evento.submitter?.value === "criar";
  const credenciais = {
    email: formConta.elements.email.value.trim(),
    password: formConta.elements.senha.value
  };
  aviso.textContent = "Aguarde...";
  const { data, error } = criar
    ? await banco.auth.signUp(credenciais)
    : await banco.auth.signInWithPassword(credenciais);

  if (error) {
    aviso.textContent = errosConta[error.code] || "Não foi possível continuar. Tente de novo.";
    return;
  }
  formConta.reset();
  aviso.textContent = data.session ? "" : "Enviamos um link de confirmação para o seu e-mail.";
  atualizar();
});

formCadastro.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const campos = formCadastro.elements;
  aviso.textContent = "Salvando...";
  const ficha = {
    nome: campos.nome.value.trim(),
    telefone: campos.telefone.value.replace(/\D/g, ""),
    cpf: campos.cpf.value.replace(/\D/g, ""),
    endereco: campos.endereco.value.trim(),
    aniversario: campos.aniversario.value
  };
  const editando = clienteAtual !== null;
  const { error } = editando
    ? await banco.from("clientes").update(ficha).eq("id", clienteAtual.id).select("id").single()
    : await banco.from("clientes").insert({ ...ficha, consentimento: campos.consentimento.checked });

  if (error) {
    aviso.textContent = error.code === "23505"
      ? "Não foi possível cadastrar este CPF. Fale com a pizzaria."
      : "Não foi possível salvar. Confira os dados e tente de novo.";
    return;
  }
  formCadastro.reset();
  aviso.textContent = editando ? "Cadastro atualizado!" : "Cadastro salvo!";
  atualizar();
});

esqueci.addEventListener("click", async () => {
  const email = formConta.elements.email;
  if (!email.value || !email.checkValidity()) {
    aviso.textContent = "Digite seu e-mail e clique de novo em Esqueci minha senha.";
    email.focus();
    return;
  }
  esqueci.disabled = true;
  aviso.textContent = "Aguarde...";
  const { error } = await banco.auth.resetPasswordForEmail(email.value.trim(), {
    redirectTo: location.origin + location.pathname
  });
  esqueci.disabled = false;
  // A mesma resposta para qualquer e-mail, para não revelar quem tem conta
  aviso.textContent = error
    ? errosConta[error.code] || "Não foi possível enviar. Tente mais tarde."
    : "Se este e-mail tiver conta, você receberá um link para criar uma nova senha.";
});

formSenha.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  aviso.textContent = "Salvando...";
  const { error } = await banco.auth.updateUser({ password: formSenha.elements.senha.value });
  if (error) {
    aviso.textContent = error.code === "same_password"
      ? "A nova senha precisa ser diferente da anterior."
      : errosConta[error.code] || "Não foi possível salvar. Peça um novo link.";
    return;
  }
  recuperando = false;
  formSenha.reset();
  aviso.textContent = "Senha alterada!";
  atualizar();
});

editar.addEventListener("click", () => {
  prepararFicha(true);
  const campos = formCadastro.elements;
  ["nome", "telefone", "cpf", "endereco", "aniversario"].forEach((nome) => {
    campos[nome].value = clienteAtual[nome];
  });
  dadosCliente.hidden = editar.hidden = true;
  formCadastro.hidden = false;
  aviso.textContent = "";
  campos.nome.focus();
});

cancelar.addEventListener("click", () => {
  aviso.textContent = "";
  atualizar();
});

excluir.addEventListener("click", async () => {
  if (!confirm("Excluir sua conta? Seu cadastro e seu e-mail serão apagados. Não dá para desfazer.")) return;
  excluir.disabled = true;
  aviso.textContent = "Excluindo...";
  const { error } = await banco.rpc("excluir_minha_conta");
  excluir.disabled = false;
  if (error) {
    aviso.textContent = "Não foi possível excluir. Tente de novo.";
    return;
  }
  // A conta não existe mais: basta limpar o acesso guardado neste navegador
  await banco.auth.signOut({ scope: "local" });
  aviso.textContent = "Sua conta foi excluída.";
  atualizar();
});

sair.addEventListener("click", async () => {
  await banco.auth.signOut();
  recuperando = false;
  aviso.textContent = "";
  atualizar();
});

if (retorno.has("error_code")) {
  aviso.textContent = "Este link expirou ou já foi usado. Peça um novo.";
}

atualizar();
