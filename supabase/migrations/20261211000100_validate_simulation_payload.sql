-- Preserve legacy rows. These constraints apply to new inserts and updates.
alter table public.simulations
  add constraint simulations_params_structure check ((
    jsonb_typeof(params) = 'object'
    and params ->> 'crisis' = crisis_type
    and jsonb_typeof(params -> 'cityId') = 'string'
    and jsonb_typeof(params -> 'intensity') = 'number'
    and jsonb_typeof(params -> 'responseDelayH') = 'number'
    and jsonb_typeof(params -> 'windDeg') = 'number'
    and jsonb_typeof(params -> 'seed') = 'number'
    and jsonb_typeof(params #> '{epicenter,lat}') = 'number'
    and jsonb_typeof(params #> '{epicenter,lng}') = 'number'
    and (not (params ? 'budgetM') or jsonb_typeof(params -> 'budgetM') = 'number')
  ) is true) not valid,
  add constraint simulations_decisions_structure check (
    jsonb_typeof(decisions) = 'array'
    and decisions <@ '["comunicacion","evacuacion","rescate","hospitales","albergues","energia","contencion","logistica"]'::jsonb
  ) not valid,
  add constraint simulations_results_structure check ((
    jsonb_typeof(results) = 'object'
    and jsonb_typeof(results #> '{kpis,fallecidos}') = 'number'
    and jsonb_typeof(results #> '{kpis,resiliencia}') = 'number'
  ) is true) not valid;
