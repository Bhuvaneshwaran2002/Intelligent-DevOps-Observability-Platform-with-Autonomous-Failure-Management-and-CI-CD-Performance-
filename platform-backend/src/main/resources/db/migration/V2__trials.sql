alter table experiment_results add column incident bigint references incidents;
alter table experiment_results add column attempted boolean not null default false;
alter table experiment_results add column revision text;
alter table experiment_results add column fingerprint text;
alter table experiment_results add column reverted timestamptz;
alter table experiment_results add column recovery_source text;
create unique index pending_revision on experiment_results(service) where fingerprint is not null and reverted is null;
create index actions_by_service on recovery_actions(service,created desc);
