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

## Plano

1. Escopo do MVP e banco de dados (feito)
2. App do cliente para agendar
3. Painel de admin
4. Extras (lembretes, pagamentos) e publicação na Vercel
