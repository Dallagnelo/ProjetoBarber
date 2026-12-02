-- Avaliacoes removidas do app (2026-12-02): a barbearia e uma so, nota nao faz sentido.
-- Para de pedir avaliacao quando um atendimento e concluido.
-- As tabelas e funcoes ficam no banco (sem uso), para nao perder dados antigos.
drop trigger if exists appointments_request_review on public.appointments;
drop function if exists private.request_review();
