-- Cadastro de clientes: uma linha por conta (e-mail e senha ficam em auth.users)
create table public.clientes (
  id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  criado_em     timestamptz not null default now(),
  nome          text not null check (char_length(btrim(nome)) between 1 and 120),
  telefone      text not null check (telefone ~ '^[0-9]{10,13}$'),
  cpf           text not null unique check (cpf ~ '^[0-9]{11}$'),
  endereco      text not null check (char_length(btrim(endereco)) between 1 and 250),
  aniversario   date not null check (aniversario between date '1900-01-01' and current_date),
  consentimento boolean not null check (consentimento)
);

alter table public.clientes enable row level security;

revoke all on public.clientes from anon, authenticated;

grant select on public.clientes to authenticated;
grant insert (nome, telefone, cpf, endereco, aniversario, consentimento)
  on public.clientes to authenticated;

create policy "cliente le o proprio cadastro"
  on public.clientes for select to authenticated
  using ((select auth.uid()) = id);

create policy "cliente cria o proprio cadastro"
  on public.clientes for insert to authenticated
  with check ((select auth.uid()) = id and consentimento);
