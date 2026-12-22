alter table public.members
 add column height_cm numeric check (height_cm > 0 and height_cm < 300),
 add column weight_kg numeric check (weight_kg > 0 and weight_kg < 1000),
 add column cup_size text check (cup_size ~ '^[A-Z]{1,3}[+]?$');
notify pgrst,'reload schema';
