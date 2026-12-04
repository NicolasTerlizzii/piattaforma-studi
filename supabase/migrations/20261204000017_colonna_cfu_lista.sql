-- Colonna CFU nella Lista degli esami: nel default e nei profili esistenti (dopo "Anno", altrimenti in testa)
alter table public.profiles alter column exam_list_columns set default '{anno,cfu,stato,lezioni,ore}';

update public.profiles
   set exam_list_columns = case
     when array_position(exam_list_columns, 'anno') is not null then
       exam_list_columns[1:array_position(exam_list_columns, 'anno')]
       || '{cfu}'::text[]
       || exam_list_columns[array_position(exam_list_columns, 'anno') + 1:]
     else '{cfu}'::text[] || exam_list_columns
   end
 where not ('cfu' = any(exam_list_columns));
