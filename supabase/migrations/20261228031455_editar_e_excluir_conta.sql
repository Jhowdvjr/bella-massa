-- O cliente pode corrigir o próprio cadastro
grant update (nome, telefone, cpf, endereco, aniversario)
  on public.clientes to authenticated;

create policy "cliente altera o proprio cadastro"
  on public.clientes for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- O cliente pode excluir a própria conta (o cadastro é apagado junto, em cascata).
-- security definer é necessário para apagar em auth.users; a função não recebe
-- parâmetros e só alcança a conta de quem está logado.
create function public.excluir_minha_conta()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke execute on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;
