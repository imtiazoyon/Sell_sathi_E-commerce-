-- Private owner finance pilot: costs are explicitly entered, never fabricated or
-- retrospectively assigned to order lines. All money is sample BDT, not payment.
begin;
create table commerce_lab.product_costs(
 workspace uuid not null, product_id integer not null,
 unit_cost numeric(12,2) check(unit_cost between 0 and 100000000),
 revision integer not null check(revision>0),
 updated_at timestamptz not null default now(),
 updated_by uuid not null,
 primary key(workspace,product_id),
 foreign key(workspace,product_id) references commerce_lab.products(workspace,id)
);
create table commerce_lab.order_cost_snapshots(
 workspace uuid not null, order_id bigint not null, product_id integer not null,
 unit_cost numeric(12,2) not null check(unit_cost between 0 and 100000000),
 captured_at timestamptz not null default now(),
 primary key(workspace,order_id,product_id),
 foreign key(workspace,order_id,product_id) references commerce_lab.order_items(workspace,order_id,product_id) on delete cascade
);
create table commerce_lab.business_expenses(
 workspace uuid not null references commerce_lab.account_store(workspace),
 id uuid not null, expense_date date not null,
 category text not null check(category in ('rent','shipping','marketing','salary','utilities','other')),
 description text not null check(length(description) between 1 and 160),
 amount numeric(12,2) not null check(amount>0 and amount<=100000000),
 created_at timestamptz not null default now(), created_by uuid not null,
 voided_at timestamptz, voided_by uuid,
 primary key(workspace,id),
 check((voided_at is null)=(voided_by is null))
);
create index controller_expenses_date_idx on commerce_lab.business_expenses(workspace,expense_date desc,id);
alter table commerce_lab.product_costs enable row level security;
alter table commerce_lab.order_cost_snapshots enable row level security;
alter table commerce_lab.business_expenses enable row level security;
revoke all on commerce_lab.product_costs,commerce_lab.order_cost_snapshots,commerce_lab.business_expenses from public,anon,authenticated;

-- Checkout and cost edits both serialize on the workspace row. This after-insert
-- trigger captures known unit costs at order placement (including chat checkout)
-- and does not alter order price, quantity, inventory, or public API fields.
create function commerce_lab.capture_order_cost() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 insert into commerce_lab.order_cost_snapshots(workspace,order_id,product_id,unit_cost)
 select new.workspace,new.order_id,new.product_id,c.unit_cost
 from commerce_lab.product_costs c
 where c.workspace=new.workspace and c.product_id=new.product_id and c.unit_cost is not null;
 return new;
end $$;
create trigger controller_capture_order_cost after insert on commerce_lab.order_items
for each row execute function commerce_lab.capture_order_cost();

create function commerce_lab.controller_cost_save(p_product integer,p_revision integer,p_cost numeric) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;old commerce_lab.product_costs%rowtype;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 if p_product is null or p_product<1 or p_revision is null or p_revision<0 or
 (p_cost is not null and (p_cost<0 or p_cost>100000000 or round(p_cost,2)<>p_cost))
 then raise exception 'Invalid purchase cost' using errcode='22023';end if;
 perform 1 from commerce_lab.workspaces where id=w for update;
 if not exists(select 1 from commerce_lab.products where workspace=w and id=p_product and deleted_at is null)
 then raise exception 'Product unavailable' using errcode='42501';end if;
 select * into old from commerce_lab.product_costs where workspace=w and product_id=p_product;
 if found then
  if old.revision<>p_revision then raise exception 'Purchase cost changed; refresh and review' using errcode='40001';end if;
  if old.unit_cost is distinct from p_cost then
   update commerce_lab.product_costs set unit_cost=p_cost,revision=revision+1,updated_at=now(),updated_by=u
    where workspace=w and product_id=p_product;
  end if;
 else
  if p_revision<>0 then raise exception 'Purchase cost changed; refresh and review' using errcode='40001';end if;
  insert into commerce_lab.product_costs(workspace,product_id,unit_cost,revision,updated_by) values(w,p_product,p_cost,1,u);
 end if;
 return (select jsonb_build_object('product_id',product_id,'unit_cost',unit_cost,'revision',revision)
 from commerce_lab.product_costs where workspace=w and product_id=p_product);
end $$;

create function commerce_lab.controller_expense_add(p_key uuid,p_date date,p_category text,p_description text,p_amount numeric) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;old commerce_lab.business_expenses%rowtype;today date:=(now() at time zone 'Asia/Dhaka')::date;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 if p_key is null or p_date is null or p_date>today or p_date<date '2000-01-01' or
 p_category is null or p_category not in ('rent','shipping','marketing','salary','utilities','other') or
 p_description is null or length(btrim(p_description)) not between 1 and 160 or
 p_amount is null or p_amount<=0 or p_amount>100000000 or round(p_amount,2)<>p_amount
 then raise exception 'Invalid expense details' using errcode='22023';end if;
 perform 1 from commerce_lab.workspaces where id=w for update;
 select * into old from commerce_lab.business_expenses where workspace=w and id=p_key;
 if found then
  if old.created_by is distinct from u or old.expense_date<>p_date or old.category<>p_category or
  old.description<>btrim(p_description) or old.amount<>p_amount
  then raise exception 'Expense request key reused' using errcode='22023';end if;
  return jsonb_build_object('id',old.id);
 end if;
 if (select count(*) from commerce_lab.business_expenses where workspace=w)>=5000
 then raise exception 'Expense pilot capacity reached' using errcode='22023';end if;
 insert into commerce_lab.business_expenses(workspace,id,expense_date,category,description,amount,created_by)
 values(w,p_key,p_date,p_category,btrim(p_description),p_amount,u);
 return jsonb_build_object('id',p_key);
end $$;

-- A correction preserves the record and audit fields; no hard delete.
create function commerce_lab.controller_expense_void(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 perform 1 from commerce_lab.workspaces where id=w for update;
 if not exists(select 1 from commerce_lab.business_expenses where workspace=w and id=p_id) then
 raise exception 'Expense unavailable' using errcode='42501';end if;
 update commerce_lab.business_expenses set voided_at=now(),voided_by=u where workspace=w and id=p_id and voided_at is null;
 return jsonb_build_object('id',p_id,'voided',true);
end $$;

-- A period report is the still-paid sales cohort, not a cash-flow statement.
-- Return/refund flows are reported separately; a net profit figure is withheld
-- if historical costs, undated payment records, or unsettled return effects exist.
create function commerce_lab.controller_finance_report(p_days integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
 last_day date:=(now() at time zone 'Asia/Dhaka')::date;first_day date;
 net_sales numeric;fees numeric;known_cogs numeric;expense_sum numeric;
 missing_lines bigint;missing_units bigint;paid_count bigint;undated_count bigint;
 return_count bigint;refund_value numeric;pending_refund_value numeric;expense_count bigint;
 result jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 if p_days is null or p_days not in (7,30,90) then raise exception 'Invalid finance period' using errcode='22023';end if;
 first_day:=last_day-(p_days-1);
 with facts as (
  select o.*,greatest(0,o.total-least(o.total,coalesce(o.discount_amount,0)))::numeric as net_merch,
   (coalesce((select min((x->>'at')::timestamptz) from jsonb_array_elements(o.fulfillment_events) x where x->>'event'='cod_recorded_preview'),
     (select min(a.created_at) from commerce_lab.actions a where a.workspace=w and a.kind='pay' and a.result->>'order_id'=o.id::text)) at time zone 'Asia/Dhaka')::date as pay_day,
   ((select min((x->>'at')::timestamptz) from jsonb_array_elements(o.fulfillment_events) x where x->>'event' in ('return_requested','returned','refund_recorded_preview')) at time zone 'Asia/Dhaka')::date as return_day,
   ((select min((x->>'at')::timestamptz) from jsonb_array_elements(o.fulfillment_events) x where x->>'event'='refund_recorded_preview') at time zone 'Asia/Dhaka')::date as refund_day
  from commerce_lab.orders o where o.workspace=w
 ), paid as (
  select * from facts where paid and status='confirmed' and coalesce(fulfillment_status,'confirmed') not in ('cancelled','returned')
 ), chosen as (select * from paid where pay_day between first_day and last_day),
 costs as (
  select coalesce(sum(c.unit_cost*i.quantity),0) as known_cost,count(*) filter(where c.unit_cost is null) as unknown_lines,
  coalesce(sum(i.quantity) filter(where c.unit_cost is null),0) as unknown_units
  from chosen o join commerce_lab.order_items i on i.workspace=w and i.order_id=o.id
  left join commerce_lab.order_cost_snapshots c on c.workspace=w and c.order_id=i.order_id and c.product_id=i.product_id
 )
 select coalesce((select sum(net_merch) from chosen),0),coalesce((select sum(delivery_fee) from chosen),0),
 costs.known_cost,costs.unknown_lines,costs.unknown_units,
 (select count(*) from chosen),(select count(*) from paid where pay_day is null),
 (select count(*) from facts where fulfillment_status in ('return_requested','returned') and
   (return_day between first_day and last_day or refund_day between first_day and last_day or pay_day between first_day and last_day or refund_status='pending_preview')),
 coalesce((select sum(net_merch+delivery_fee) from facts where refund_status='refunded_preview' and refund_day between first_day and last_day),0),
 coalesce((select sum(net_merch+delivery_fee) from facts where refund_status='pending_preview'),0)
 into net_sales,fees,known_cogs,missing_lines,missing_units,paid_count,undated_count,return_count,refund_value,pending_refund_value
 from costs;
 select coalesce(sum(amount) filter(where voided_at is null),0),count(*) into expense_sum,expense_count
 from commerce_lab.business_expenses where workspace=w and expense_date between first_day and last_day;
 result:=jsonb_build_object('days',p_days,'from',first_day,'to',last_day,
 'net_sales',net_sales,'delivery_fees',fees,'known_cogs',known_cogs,'expenses',expense_sum,
 'missing_cost_lines',missing_lines,'missing_cost_units',missing_units,'paid_orders',paid_count,'undated_paid',undated_count,
 'return_orders',return_count,'refunds_recorded',refund_value,'pending_refunds',pending_refund_value,'expense_count',expense_count,
 'net_result',case when missing_lines=0 and undated_count=0 and return_count=0 then net_sales+fees-known_cogs-expense_sum else null end,
 'products',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'selling_price',p.price,'unit_cost',c.unit_cost,'revision',coalesce(c.revision,0)) order by p.id)
 from commerce_lab.products p left join commerce_lab.product_costs c on c.workspace=w and c.product_id=p.id
 where p.workspace=w and p.deleted_at is null),'[]'::jsonb),
 'expense_rows',coalesce((select jsonb_agg(to_jsonb(e) order by e.expense_date desc,e.created_at desc,e.id)
 from (select id,expense_date,category,description,amount,created_at,(voided_at is not null) as voided
 from commerce_lab.business_expenses where workspace=w and expense_date between first_day and last_day
 order by expense_date desc,created_at desc,id limit 100) e),'[]'::jsonb));
 return result;
end $$;

create function public.controller_cost_save(p_product integer,p_revision integer,p_cost numeric) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.controller_cost_save(p_product,p_revision,p_cost)$$;
create function public.controller_expense_add(p_key uuid,p_date date,p_category text,p_description text,p_amount numeric) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.controller_expense_add(p_key,p_date,p_category,p_description,p_amount)$$;
create function public.controller_expense_void(p_id uuid) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.controller_expense_void(p_id)$$;
create function public.controller_finance_report(p_days integer) returns jsonb
language sql stable security invoker set search_path='' as $$select commerce_lab.controller_finance_report(p_days)$$;
revoke all on function commerce_lab.capture_order_cost(),
 commerce_lab.controller_cost_save(integer,integer,numeric),commerce_lab.controller_expense_add(uuid,date,text,text,numeric),
 commerce_lab.controller_expense_void(uuid),commerce_lab.controller_finance_report(integer),
 public.controller_cost_save(integer,integer,numeric),public.controller_expense_add(uuid,date,text,text,numeric),
 public.controller_expense_void(uuid),public.controller_finance_report(integer) from public,anon,authenticated;
grant execute on function commerce_lab.controller_cost_save(integer,integer,numeric),commerce_lab.controller_expense_add(uuid,date,text,text,numeric),
 commerce_lab.controller_expense_void(uuid),commerce_lab.controller_finance_report(integer),
 public.controller_cost_save(integer,integer,numeric),public.controller_expense_add(uuid,date,text,text,numeric),
 public.controller_expense_void(uuid),public.controller_finance_report(integer) to authenticated;
notify pgrst,'reload schema';
commit;
