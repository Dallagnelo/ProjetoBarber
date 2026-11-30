# AppBarber

App de agendamento para barbearia, com área do cliente e painel de admin.

Stack: Next.js (App Router) + Supabase (banco, login e permissões) + Vercel.

## Rodar localmente

```bash
cp .env.example .env.local
npm install
npm run dev
```

Abra http://localhost:3000.

### Banco local completo (opcional)

Com Docker instalado, dá para rodar o Supabase inteiro na sua máquina:

```bash
npx supabase start          # sobe banco, login e e-mails de teste (http://127.0.0.1:54324)
npx supabase db reset       # recria o banco aplicando supabase/migrations
```

Use a URL e a chave que o `supabase start` mostrar no `.env.local`.

### Teste ponta a ponta

Com o app rodando contra o banco local (`npm run build && npm start`) e o Playwright instalado:

```bash
npx supabase db reset && node scripts/e2e.cjs
```

O script cria admin e cliente, cadastra serviços, barbeiros e horários, agenda, cancela,
marca atendimento, cria agendamento de balcão, folga, exporta CSV e salva capturas de tela em `e2e-screens/`.

## Banco de dados

As migrações ficam em `supabase/migrations/`. Papéis de usuário:

- **client**: padrão para quem se cadastra; agenda e cancela os próprios horários.
- **barber**: vê a própria agenda e cadastra folgas.
- **admin**: gerencia serviços, barbeiros, horários, agendamentos e configurações.

Para tornar um usuário admin, rode no SQL Editor do Supabase:

```sql
update public.profiles set role = 'admin' where id = '<id do usuário>';
```

## Telas

- **Cliente** (`/`, `/agendar`, `/meus-agendamentos`, `/perfil`): agendamento em 4 passos
  (vários serviços no mesmo horário, ex.: corte + barba), cancelar, remarcar, repetir o último corte,
  lista de espera do dia e avaliação depois do atendimento. Login com e-mail ou Google.
- **Painel** (`/admin`): agenda do dia por barbeiro, novo agendamento de balcão,
  marcar atendido, falta ou cancelado; clientes e papéis; faturamento com exportação CSV;
  cadastros de serviços, barbeiros, horários de trabalho, folgas e dados da barbearia;
  avaliações (`/admin/avaliacoes`); link e cartaz com QR code para divulgar (`/admin/divulgar`);
  faltas por cliente, com pausa automática do agendamento online (regra em Cadastros > Barbearia).

### Entrar com Google

O botão só aparece quando o Google está ligado no Supabase (Authentication > Sign In / Providers > Google),
com o Client ID e o Secret de um "ID do cliente OAuth" do Google Cloud. No Google Cloud, use como
URI de redirecionamento autorizado: `https://elrputnqrydtamfrmucm.supabase.co/auth/v1/callback`.

## Primeiros passos no painel

1. Cadastros > Barbearia: nome, telefone, endereço e regras.
2. Cadastros > Serviços: crie os serviços com preço e duração.
3. Cadastros > Barbeiros: cadastre cada barbeiro (opcional: ligue à conta dele no app).
4. Cadastros > Horários: defina o expediente de cada barbeiro.

## Plano

1. Escopo do MVP e banco de dados (feito)
2. App do cliente para agendar (feito)
3. Painel de admin (feito)
4. Lembretes: arquivo de agenda com alarme 1h antes para o cliente e lembrete pronto no WhatsApp para a barbearia (feito)
5. Notificações push com lembretes 1 dia e 2h antes (feito)
6. Fase 1 de melhorias: combo de serviços, avaliações, proteção contra faltas, lista de espera, divulgar e login com Google (feito)
7. Próximos: Pix, clube de assinatura, comissões, venda de produtos e WhatsApp automático

Teste da fase 1: depois de `node scripts/e2e.cjs`, rode `node scripts/e2e-fase1.cjs`.
