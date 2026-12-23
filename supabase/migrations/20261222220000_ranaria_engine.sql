-- SPEC game-jam/frogger/01-frogger-core: RANARIA gets a real engine. Only the catalog texts change.
-- Fila actual: id = 'ranaria', title = 'RANARIA', category = 'ARCADE', cover = 'cover-rana',
-- accent_color = 'green', sort_order = 8
update public.games
set short_description = 'Cruza la carretera y el río sin convertirte en papilla.',
    long_description  = 'Guía a tu rana a saltos por una carretera repleta de coches y camiones y un río de troncos y nenúfares que se hunden. Llena los cinco nidos de la otra orilla para completar la ronda: cada nivel acelera el tráfico y acorta el tiempo. Tienes 3 vidas y mucho asfalto por delante.'
where id = 'ranaria';
