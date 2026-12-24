alter table public.xm_unit_econ
  add column variable_cost numeric(9,2) not null default 0
  check (variable_cost >= 0 and variable_cost < 10000000);

alter table public.xm_unit_econ
  add column volume_1 numeric(9,2) check (volume_1 > 0 and volume_1 < 10000000),
  add column volume_2 numeric(9,2) check (volume_2 > 0 and volume_2 < 10000000),
  add column volume_3 numeric(9,2) check (volume_3 > 0 and volume_3 < 10000000);
