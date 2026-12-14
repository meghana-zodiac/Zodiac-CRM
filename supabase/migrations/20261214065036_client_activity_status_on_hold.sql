-- Expand allowed values only. Preserve every existing client and agreement value.
alter table public.client_contracts
  drop constraint client_contracts_activity_status_check,
  add constraint client_contracts_activity_status_check
    check (activity_status in ('Active', 'Non-active', 'On hold'));
