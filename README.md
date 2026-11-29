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

- **Cliente** (`/`, `/agendar`, `/meus-agendamentos`, `/perfil`): agendamento em 4 passos,
  cancelar, remarcar e repetir o último corte.
- **Painel** (`/admin`): agenda do dia por barbeiro, novo agendamento de balcão,
  marcar atendido, falta ou cancelado; clientes e papéis; faturamento com exportação CSV;
  cadastros de serviços, barbeiros, horários de trabalho, folgas e dados da barbearia.

## Primeiros passos no painel

1. Cadastros > Barbearia: nome, telefone, endereço e regras.
2. Cadastros > Serviços: crie os serviços com preço e duração.
3. Cadastros > Barbeiros: cadastre cada barbeiro (opcional: ligue à conta dele no app).
4. Cadastros > Horários: defina o expediente de cada barbeiro.

## Plano

1. Escopo do MVP e banco de dados (feito)
2. App do cliente para agendar (feito)
3. Painel de admin (feito)
4. Extras (lembretes por WhatsApp, pagamentos)
