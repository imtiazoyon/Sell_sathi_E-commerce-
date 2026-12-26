-- Privacy-preserving telemetry for the one configured AI-enabled Market.
-- Aggregate completion counters only: no request identity, prompts, tokens, errors or customer data.
begin;
create table commerce_lab.controller_ai_usage_day(
 workspace uuid not null references commerce_lab.account_store(workspace),
 day_dhaka date not null,
 day_utc date not null,
 mode text not null check(mode in ('owner','customer_immediate','customer_scheduled')),
 requests bigint not null check(requests between 1 and 1000000000),
 succeeded bigint not null check(succeeded>=0),
 not_saved bigint not null check(not_saved>=0),
 failed bigint not null check(failed>=0),
 without_model bigint not null check(without_model>=0),
 provider_calls bigint not null check(provider_calls>=0),
 provider_returned bigint not null check(provider_returned>=0),
 proposals bigint not null check(proposals>=0),
 drafts bigint not null check(drafts>=0),
 total_elapsed_ms bigint not null check(total_elapsed_ms>=0),
 first_recorded_at timestamptz not null default now(),
 last_recorded_at timestamptz not null default now(),
 primary key(workspace,day_dhaka,day_utc,mode),
 check(day_dhaka between day_utc and day_utc+1),
 check(requests=succeeded+not_saved+failed),
 check(without_model<=requests),
 check(provider_returned<=provider_calls),
 check(provider_calls<=3*requests),
 check(proposals+drafts<=succeeded),
 check(first_recorded_at<=last_recorded_at)
);
create index controller_ai_usage_day_utc_idx on commerce_lab.controller_ai_usage_day(workspace,day_utc);
alter table commerce_lab.controller_ai_usage_day enable row level security;
revoke all on commerce_lab.controller_ai_usage_day from public,anon,authenticated;

-- Only this Worker has the existing independently configured writer secret.
-- A disabled customer AI setting does not disable owner AI usage logging.
create function commerce_lab.controller_ai_usage_record(
 p_secret text,p_mode text,p_outcome text,p_calls integer,p_returned integer,
 p_elapsed_ms integer,p_proposal boolean,p_draft boolean
) returns boolean
language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 if p_secret is null or length(p_secret)<>64 or not exists(
   select 1 from commerce_lab.customer_ai_config c
   where commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)
 ) then raise exception 'AI usage unavailable' using errcode='42501'; end if;
 if p_mode is null or p_mode not in ('owner','customer_immediate','customer_scheduled')
 or p_outcome is null or p_outcome not in ('succeeded','not_saved','failed')
 or p_calls is null or p_calls not between 0 and 3
 or p_returned is null or p_returned not between 0 and p_calls
 or p_elapsed_ms is null or p_elapsed_ms not between 0 and 600000
 or p_proposal is null or p_draft is null
 or (p_proposal and (p_mode<>'owner' or p_outcome<>'succeeded'))
 or (p_draft and (p_mode='owner' or p_outcome<>'succeeded'))
 or (p_outcome='not_saved' and p_mode='owner')
 then raise exception 'Invalid aggregate'; end if;
 select workspace into strict w from commerce_lab.account_store;
 insert into commerce_lab.controller_ai_usage_day as u(
   workspace,day_dhaka,day_utc,mode,requests,succeeded,not_saved,failed,without_model,
   provider_calls,provider_returned,proposals,drafts,total_elapsed_ms)
 values(w,(now() at time zone 'Asia/Dhaka')::date,(now() at time zone 'UTC')::date,p_mode,1,
   (p_outcome='succeeded')::int,(p_outcome='not_saved')::int,(p_outcome='failed')::int,(p_calls=0)::int,
   p_calls,p_returned,p_proposal::int,p_draft::int,p_elapsed_ms)
 on conflict(workspace,day_dhaka,day_utc,mode) do update set
  requests=u.requests+excluded.requests,succeeded=u.succeeded+excluded.succeeded,
  not_saved=u.not_saved+excluded.not_saved,failed=u.failed+excluded.failed,
  without_model=u.without_model+excluded.without_model,
  provider_calls=u.provider_calls+excluded.provider_calls,provider_returned=u.provider_returned+excluded.provider_returned,
  proposals=u.proposals+excluded.proposals,drafts=u.drafts+excluded.drafts,
  total_elapsed_ms=u.total_elapsed_ms+excluded.total_elapsed_ms,last_recorded_at=now();
 return true;
end $$;

create function commerce_lab.controller_ai_usage_report(p_days integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;local_today date:=(now() at time zone 'Asia/Dhaka')::date;
 utc_today date:=(now() at time zone 'UTC')::date;first_at timestamptz;last_at timestamptz;rows_json jsonb;utc_json jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if u is null or r<>'admin' then raise exception 'Market administrator required' using errcode='42501'; end if;
 if p_days is null or p_days not in (7,30) then raise exception 'Invalid reporting range'; end if;
 select min(first_recorded_at),max(last_recorded_at) into first_at,last_at from commerce_lab.controller_ai_usage_day where workspace=w;
 with q as (
  select d.day_dhaka as day,d.mode,sum(d.requests) requests,sum(d.succeeded) succeeded,
   sum(d.not_saved) not_saved,sum(d.failed) failed,sum(d.without_model) without_model,
   sum(d.provider_calls) provider_calls,sum(d.provider_returned) provider_returned,
   sum(d.proposals) proposals,sum(d.drafts) drafts,sum(d.total_elapsed_ms) total_elapsed_ms
  from commerce_lab.controller_ai_usage_day d
  where d.workspace=w and d.day_dhaka between local_today-(p_days-1) and local_today
  group by d.day_dhaka,d.mode
 )
 select coalesce(jsonb_agg(to_jsonb(q) order by q.day desc,q.mode),'[]'::jsonb) into rows_json from q;
 select jsonb_build_object('day',utc_today,'requests',coalesce(sum(requests),0),
    'provider_calls',coalesce(sum(provider_calls),0))
 into utc_json from commerce_lab.controller_ai_usage_day
 where workspace=w and day_utc=utc_today;
 return jsonb_build_object('days',p_days,'from',local_today-(p_days-1),'to',local_today,
  'first_recorded_at',first_at,'last_recorded_at',last_at,'rows',rows_json,'utc_today',utc_json);
end $$;

create function public.controller_ai_usage_record(p_secret text,p_mode text,p_outcome text,p_calls integer,p_returned integer,p_elapsed_ms integer,p_proposal boolean,p_draft boolean)
returns boolean language sql security definer set search_path='' as $$
 select commerce_lab.controller_ai_usage_record(p_secret,p_mode,p_outcome,p_calls,p_returned,p_elapsed_ms,p_proposal,p_draft)
$$;
create function public.controller_ai_usage_report(p_days integer) returns jsonb
language sql stable security invoker set search_path='' as $$select commerce_lab.controller_ai_usage_report(p_days)$$;
revoke all on function commerce_lab.controller_ai_usage_record(text,text,text,integer,integer,integer,boolean,boolean),public.controller_ai_usage_record(text,text,text,integer,integer,integer,boolean,boolean),commerce_lab.controller_ai_usage_report(integer),public.controller_ai_usage_report(integer) from public,anon,authenticated;
-- Anonymous role can call the writer but cannot write without the independent server secret.
grant execute on function public.controller_ai_usage_record(text,text,text,integer,integer,integer,boolean,boolean) to anon;
grant execute on function commerce_lab.controller_ai_usage_report(integer),public.controller_ai_usage_report(integer) to authenticated;
notify pgrst,'reload schema';
commit;
