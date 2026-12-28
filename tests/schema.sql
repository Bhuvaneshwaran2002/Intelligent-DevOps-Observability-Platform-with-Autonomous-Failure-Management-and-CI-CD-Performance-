begin;
insert into users(name,password) values ('trial','non-login');
insert into products(name,stock,price) values ('trial',1,2500);
insert into orders(customer,product,status) values (1,1,'PENDING');
insert into payments(customer,order_id,amount,status) values (1,1,2500,'PAID');
insert into incidents(service,state) values ('order-service','DETECTED');
insert into experiment_results(service,kind,status) values ('order-service','ERROR','RUNNING');
do $$
begin
 if (select count(*) from recovery_policies where stopped and mode='DRY_RUN')<>5 then raise exception 'unsafe defaults'; end if;
 begin
  insert into incidents(service,state) values ('order-service','DETECTED');
  raise exception 'duplicate incident accepted';
 exception when unique_violation then null; end;
 begin
  update products set stock=-1;
  raise exception 'negative inventory accepted';
 exception when check_violation then null; end;
 begin
  insert into experiment_results(service,kind,status) values ('order-service','ERROR','RUNNING');
  raise exception 'duplicate simulation accepted';
 exception when unique_violation then null; end;
end $$;
rollback;
