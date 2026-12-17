-- DELIAVE EXPERIENCE — cardápio real da Deliave Meat House / Steak House.
-- Fonte: PDF público "CARDÁPIO_Deliave Meat House.pdf" (Google Drive indicado na
-- ficha pública do restaurante em restaurantguru.com.br/Deliave-Barreiras/menu),
-- com os horários e a identidade confirmados no link oficial da bio
-- (cloudbio.com.br/deliave-steak-house). Preços e itens transcritos do material
-- público da própria empresa; revise os valores pelo painel antes de publicar.
--
-- Esta migration é destinada a uma instalação nova: limpa o catálogo estrutural
-- inicial e grava as 14 categorias e os 115 produtos reais.

delete from public.deliave_combo_opcoes;
delete from public.deliave_combo_grupos;
delete from public.deliave_combo_itens;
delete from public.deliave_combos;
delete from public.deliave_produtos;
delete from public.deliave_categorias;

insert into public.deliave_categorias (nome, descricao, ordem, ativo, destaque, permite_ponto_carne)
values
  ('Fresquinhas', 'Saladas e entradas frescas da casa.', 0, true, true, false),
  ('Começando', 'Para abrir o apetite e dividir na mesa.', 1, true, true, false),
  ('Pescados', 'Peixes e frutos do mar na brasa.', 2, true, false, false),
  ('Steak', 'Cortes preparados na parrilla. Escolha o ponto ideal do seu steak.', 3, true, true, true),
  ('BBQ & Defumados', 'Defumados da casa, especiais do fim de semana.', 4, true, true, false),
  ('Para Acompanhar', 'Acompanhamentos e guarnições da casa.', 5, true, false, false),
  ('Sandubas', 'Burgers e sanduíches artesanais.', 6, true, false, false),
  ('Molhos & Adicionais', 'Molhos artesanais, torradas e adicionais.', 7, true, false, false),
  ('Finalizando', 'Sobremesas para fechar a refeição.', 8, true, false, false),
  ('Cervejas & Chopp', 'Cervejas e chopp gelados.', 9, true, false, false),
  ('Destilados', 'Doses de destilados.', 10, true, false, false),
  ('Drinks & Cocktails', 'Coquetéis autorais e drinks da casa.', 11, true, true, false),
  ('Vinhos & Espumantes', 'Carta de vinhos e espumantes.', 12, true, false, false),
  ('Bebidas', 'Águas, refrigerantes, energéticos e sucos.', 13, true, false, false);

insert into public.deliave_produtos (categoria_id, nome, descricao, preco, disponivel, destaque, ativo, ordem)
select c.id, v.nome, v.descricao, v.preco, true, v.destaque, true, v.ordem
from (values
  ('Fresquinhas', 'Waldorf Tostada', 'Alface americana tostada na brasa, servida com maçãs grelhadas, castanha caramelizada, queijo gorgonzola e nosso molho especial.', 35.00::numeric, true, 0),
  ('Fresquinhas', 'Potato Salad', 'A tradicional salada de batata americana: batata cozida, aioli, bacon e cebola roxa.', 20.00::numeric, false, 1),
  ('Fresquinhas', 'Carpaccio à Nossa Moda', 'Carpaccio coberto por uma telha, lascas de parmesão, aioli de avocado e brotos.', 46.00::numeric, false, 2),
  ('Fresquinhas', 'Coleslaw', 'Tradicional salada de repolho americana.', 20.00::numeric, false, 3),
  ('Fresquinhas', 'Mix de Folhas Verdes com Vinagrete Cítrico', 'Folhas verdes fresquinhas regadas com nosso vinagrete cítrico.', 16.00::numeric, false, 4),
  ('Começando', 'Onion Rings com Aioli de Ervas', 'Anéis de cebola empanados e fritos, servidos com nosso aioli de ervas frescas.', 24.00::numeric, false, 5),
  ('Começando', 'Batata Frita, Creme de Queijo e Brisket Desfiado', 'Batata palito frita, creme de queijo, nosso brisket desfiado por cima e chuva de bacon.', 42.00::numeric, true, 6),
  ('Começando', 'Tapioca Crocante, Emulsão de Wasabi e Camarão Grelhado', 'Pedacinhos de tapioca bem crocantes, uma deliciosa maionese de wasabi e camarão grelhado em nossa Parrilla.', 46.00::numeric, false, 7),
  ('Começando', 'Trio de Mini Burgers Defumados', 'Três mini burgers: com cheddar, BBQ e bacon; com cebola caramelizada e gorgonzola; com pickles e requeijão de corte.', 49.00::numeric, true, 8),
  ('Começando', 'Tostada do Parrilleiro', '6 fatias de pão artesanal, cobertas com aioli, fatias fininhas de angus grelhado, salsa verde e cebola crispy.', 39.00::numeric, false, 9),
  ('Começando', 'Burrata da Casa', 'Burrata servida sobre cama de vinagrete defumado e farofa crocante, acompanhada de torradinhas.', 69.00::numeric, true, 10),
  ('Começando', 'Trio de Linguiças', 'Linguiça de Costela Angus, Linguiça Cuiabana e Linguiça de Cordeiro, servidas com salsa verde e farinha da casa.', 42.00::numeric, false, 11),
  ('Pescados', 'Salmão', 'Salmão defumado com lenha frutífera, com roti de cebola.', 62.00::numeric, false, 12),
  ('Pescados', 'Camarão na Brasa', 'Dois espetinhos de camarão na brasa, bacon caramelizado, aioli de ervas e uma telha de pão artesanal.', 49.00::numeric, false, 13),
  ('Steak', 'Ancho 300g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 85.00::numeric, false, 14),
  ('Steak', 'Chorizo 300g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 75.00::numeric, false, 15),
  ('Steak', 'Tomahawk 1,2kg', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 259.00::numeric, true, 16),
  ('Steak', 'Picanha Angus Steak 400g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 129.00::numeric, true, 17),
  ('Steak', 'Cowboy Steak 300g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 79.00::numeric, false, 18),
  ('Steak', 'Flat Iron 300g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 95.00::numeric, false, 19),
  ('Steak', 'Bombom de Alcatra 300g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 89.00::numeric, false, 20),
  ('Steak', 'Short Rib 500g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 129.00::numeric, true, 21),
  ('Steak', 'Carré de Cordeiro 600g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 260.00::numeric, false, 22),
  ('Steak', 'Capitão Cordeiro 300g', 'Escolha o ponto ideal do seu steak. Corte preparado na parrilla.', 69.00::numeric, false, 23),
  ('BBQ & Defumados', 'Brisket', 'Defumado da casa. Especial do fim de semana.', 69.00::numeric, true, 24),
  ('BBQ & Defumados', 'Cupim', 'Defumado da casa. Especial do fim de semana.', 84.00::numeric, false, 25),
  ('BBQ & Defumados', 'Costelinha Suína', 'Defumado da casa. Especial do fim de semana.', 69.00::numeric, false, 26),
  ('BBQ & Defumados', 'Galetinho', 'Defumado da casa. Especial do fim de semana.', 64.00::numeric, false, 27),
  ('Para Acompanhar', 'Arroz da Casa', 'A nossa versão do tradicional arroz biro-biro: cupim defumado no lugar do bacon, finalizado com cebola crispy.', 29.00::numeric, false, 28),
  ('Para Acompanhar', 'Arroz Caldoso da Chef', 'Delicioso arroz caldoso de costela suína, finalizado com ovo frito e mix de ervas, um clássico de nossa chef Paula Labaki.', 35.00::numeric, false, 29),
  ('Para Acompanhar', 'Arroz Branco', null, 14.00::numeric, false, 30),
  ('Para Acompanhar', 'Purê de Batata com Toques de Gengibre', 'Purê bem lisinho de batata, com um leve sabor de gengibre, deliciosamente fresco.', 20.00::numeric, false, 31),
  ('Para Acompanhar', 'Chapinha de Legumes Tostados com Salsa Verde', 'Uma chapinha com um mix de legumes da estação grelhados na nossa Parrilla, finalizado com nossa salsa verde e servida com telha de pão artesanal.', 29.00::numeric, false, 32),
  ('Para Acompanhar', 'Cogumelos na Brasa com Abóbora Rústica', 'Deliciosos cogumelos grelhados na brasa e servidos com purê rústico de abóbora, finalizado com crocante de parmesão.', 40.00::numeric, false, 33),
  ('Para Acompanhar', 'Batata Frita Tradicional', 'Nossa batata frita bem crocante por fora e macia por dentro, servida com nosso aioli defumado.', 26.00::numeric, true, 34),
  ('Sandubas', 'Burger do Açougueiro', 'Pão brioche, nosso Burger da casa e queijo cheddar.', 44.00::numeric, false, 35),
  ('Sandubas', 'Burger Defumado', 'Pão brioche, nosso Burger defumado em lenha frutífera, BBQ da casa, nosso creme de queijo e finalizado com pó de bacon.', 48.00::numeric, true, 36),
  ('Sandubas', 'Pulled Pork', 'Pão brioche, pulled pork, BBQ e coleslaw.', 42.00::numeric, false, 37),
  ('Molhos & Adicionais', 'Torradas', null, 6.00::numeric, false, 38),
  ('Molhos & Adicionais', 'Farofa da Casa', null, 4.00::numeric, false, 39),
  ('Molhos & Adicionais', 'BBQ da Casa', null, 5.00::numeric, false, 40),
  ('Molhos & Adicionais', 'Vinagrete Defumado', null, 5.00::numeric, false, 41),
  ('Molhos & Adicionais', 'Roti de Cebola', null, 5.00::numeric, false, 42),
  ('Molhos & Adicionais', 'Molho Mostarda', null, 5.00::numeric, false, 43),
  ('Molhos & Adicionais', 'Molho de Queijo', null, 9.00::numeric, false, 44),
  ('Molhos & Adicionais', 'Salsa Verde', null, 5.00::numeric, false, 45),
  ('Molhos & Adicionais', 'Coleslaw (Porção)', null, 7.00::numeric, false, 46),
  ('Finalizando', 'Tropical', 'Creme de manga gelado, crocante de coco e telha de suspiro.', 20.00::numeric, false, 47),
  ('Finalizando', 'Moleca', 'Brigadeiro de bourbon servido com pipoca caramelizada.', 20.00::numeric, false, 48),
  ('Finalizando', 'Brownie', 'Brownie de chocolate, coberto com morango. Acompanha sorvete de creme.', 34.00::numeric, true, 49),
  ('Finalizando', 'Panqueca Doce de Leite', 'Tradicional panqueca recheada com doce de leite premium, finalizada no ferro de Parrilla. Acompanha sorvete de creme.', 32.00::numeric, false, 50),
  ('Cervejas & Chopp', 'Budweiser Long Neck', null, 14.00::numeric, false, 51),
  ('Cervejas & Chopp', 'Heineken Long Neck', null, 15.00::numeric, false, 52),
  ('Cervejas & Chopp', 'Corona Long Neck', null, 16.00::numeric, false, 53),
  ('Cervejas & Chopp', 'Stella Artois Long Neck', null, 16.00::numeric, false, 54),
  ('Cervejas & Chopp', 'Heineken 600ml', null, 22.00::numeric, false, 55),
  ('Cervejas & Chopp', 'Colorado 600ml', null, 19.00::numeric, false, 56),
  ('Cervejas & Chopp', 'Original 600ml', null, 16.00::numeric, false, 57),
  ('Cervejas & Chopp', 'Amstel 600ml', null, 14.00::numeric, false, 58),
  ('Cervejas & Chopp', 'Chopp Heineken 350ml', null, 15.00::numeric, false, 59),
  ('Destilados', 'Whisky Chivas Regal (Dose)', null, 26.00::numeric, false, 60),
  ('Destilados', 'Whisky Jack Daniel''s (Dose)', null, 26.00::numeric, false, 61),
  ('Destilados', 'Whisky Black Label (Dose)', null, 26.00::numeric, false, 62),
  ('Destilados', 'Whisky Old Parr (Dose)', null, 26.00::numeric, false, 63),
  ('Destilados', 'Tequila Jose Cuervo Gold (Dose)', null, 24.00::numeric, false, 64),
  ('Destilados', 'Bitter Campari (Dose)', null, 16.00::numeric, false, 65),
  ('Destilados', 'Cachaça Caracuípe Ouro (Dose)', null, 12.00::numeric, false, 66),
  ('Drinks & Cocktails', 'Ice Tea Gin', 'Base alcoólica de London Dry Gin, suco fresco de limão, syrup artesanal de hortelã com erva doce, água tônica e picolé — consulte com o garçom sabores disponíveis.', 32.00::numeric, false, 67),
  ('Drinks & Cocktails', 'Smoked Beam', 'Base alcoólica de Jim Beam Bourbon, suco fresco de limão taiti, syrup artesanal de rapadura com cítricos, leve toque do bitter Campari. Acompanha um marshmallow chamuscado. Finalizado com defumação de canela em cúpula de vidro.', 42.00::numeric, true, 68),
  ('Drinks & Cocktails', 'Mystic Cocktail', 'Base alcoólica de London Dry Gin, suco fresco de limão, syrup artesanal de mel silvestre com especiarias da Amazônia e Licor 43. Finalizado com licor mágico de beterraba com ervas.', 46.00::numeric, false, 69),
  ('Drinks & Cocktails', 'Tropicalian', 'Base alcoólica de Gin Beefeater Pink, syrup artesanal de frutas tropicais, suco fresco de limão taiti, aperitivo e proteína em pó.', 34.00::numeric, false, 70),
  ('Drinks & Cocktails', 'Brazilian Mule', 'Base alcoólica de vodka importada, suco fresco de limão taiti e syrup artesanal de rapadura. Finalizado com a espuma artesanal de hibisco.', 32.00::numeric, false, 71),
  ('Drinks & Cocktails', 'Bee Honey', 'Base alcoólica de vodka importada, suco fresco de limão taiti, syrup artesanal de mel com especiarias e Licor 43.', 42.00::numeric, false, 72),
  ('Drinks & Cocktails', 'Clover Club', 'Base alcoólica de London Dry Gin, suco fresco de limão taiti, syrup de framboesa e proteína em pó.', 28.00::numeric, false, 73),
  ('Drinks & Cocktails', 'Kentuck Sour', 'Base alcoólica de Jim Beam Bourbon, suco de limão taiti, syrup artesanal de frutas tropicais, guarnecido de laranja caramelada levemente chamuscada.', 32.00::numeric, false, 74),
  ('Drinks & Cocktails', 'Ron Tônic', 'Base alcoólica de Ron Carta Blanca, suco fresco de limão taiti, syrup artesanal de mel com especiarias, aperitivo Aperol finalizado com água tônica e alecrim.', 26.00::numeric, false, 75),
  ('Drinks & Cocktails', 'Berry Fritzz', 'Base alcoólica de frisante branco, licor de ervas com beterraba e syrup de framboesa.', 29.00::numeric, false, 76),
  ('Drinks & Cocktails', 'Cozumel', 'A base de chopp premium lager, suco fresco de limão taiti e borda de sal.', 28.00::numeric, false, 77),
  ('Drinks & Cocktails', 'Elixir', 'Base alcoólica de Absolut Extrato, syrup artesanal de hortelã com erva doce, folhas frescas de manjericão e suco fresco de limão.', 26.00::numeric, false, 78),
  ('Drinks & Cocktails', 'Jacob in Brazil', 'Base alcoólica de Jim Beam Bourbon, suco fresco de limão taiti, syrup artesanal de frutas tropicais e finalizado com água tônica.', 34.00::numeric, false, 79),
  ('Drinks & Cocktails', 'Cocoa Negroni', 'Uma incrível releitura do Negroni com infusão de grãos de café selecionados e cacau. Finalizado no barril de Carvalho francês, guarnecido de chocolate do cerrado 65% cacau.', 36.00::numeric, false, 80),
  ('Drinks & Cocktails', 'Gin Tônica', 'Uma mistura leve e refrescante de London Dry Gin, suco fresco de limão, alecrim, laranja fresca e finalizado com água tônica.', 29.00::numeric, false, 81),
  ('Drinks & Cocktails', 'Amazon', 'Base alcoólica de Frisante Rosé, suco fresco de laranja, syrup de hortelã com erva doce.', 29.00::numeric, false, 82),
  ('Drinks & Cocktails', 'Blend N Fire', 'Base alcoólica London Dry Gin, aperitivo Aperol, syrup de framboesa, preparado em canecas de cobre com a arte do fogo.', 42.00::numeric, false, 83),
  ('Drinks & Cocktails', 'Deli Fresh Mint', 'Base de água gasosa composta, syrup artesanal de hortelã com erva doce e suco fresco de limão taiti.', 16.00::numeric, false, 84),
  ('Drinks & Cocktails', 'Deli Fresh Rapadura', 'Base de água gasosa, syrup artesanal de rapadura e suco fresco de limão taiti.', 16.00::numeric, false, 85),
  ('Drinks & Cocktails', 'Deli Fresh Tropical', 'Base de água gasosa, syrup artesanal de frutas amarelas tropicais e suco de limão.', 16.00::numeric, false, 86),
  ('Drinks & Cocktails', 'Cocktail Lamora', 'Delicioso cocktail com suco de laranja e morango macerado.', 20.00::numeric, false, 87),
  ('Vinhos & Espumantes', 'Bossa N5 Espumante Prosecco', 'Aromas de frutas cítricas e brancas (abacaxi e pera), com notas florais.', 99.00::numeric, false, 88),
  ('Vinhos & Espumantes', 'Bossa N3 Espumante Rosé', 'Um espumante irresistível, com aromas de frutas vermelhas frescas (morango), com notas florais e de pão.', 99.00::numeric, false, 89),
  ('Vinhos & Espumantes', 'Lírica Brut Espumante', 'Um premiado e delicioso espumante elaborado com corte clássico de Chardonnay e Pinot Noir.', 199.00::numeric, false, 90),
  ('Vinhos & Espumantes', 'Las Moras Sauvignon Blanc 2021', 'Aromas cítricos e leve toque vegetal que lembra aspargos. Em boca mostra acidez agradável, corpo leve e final muito macio.', 120.00::numeric, false, 91),
  ('Vinhos & Espumantes', 'Terranoble Chardonnay Estate 2021', 'Fácil de gostar, tem fruta madura no nariz, lembrando abacaxi e pera, além de suaves notas cítricas e toques herbáceos.', 139.00::numeric, false, 92),
  ('Vinhos & Espumantes', 'Tamara Branco Falua 2020', 'Nariz bem marcado por fruta madura em especial, abacaxi e manga combinado com floral (rosa).', 140.00::numeric, false, 93),
  ('Vinhos & Espumantes', 'Claude Val Rosé Paul Mas 2021', 'Focado nas pequenas frutas vermelhas maduras, sob contornos florais.', 199.00::numeric, false, 94),
  ('Vinhos & Espumantes', 'Intis Malbec Las Moras 2021', 'Os aromas estão focados na ameixa e cereja fresca levemente contornada por especiarias. Macio, fresco, ótimo balanço.', 129.00::numeric, false, 95),
  ('Vinhos & Espumantes', 'Las Moras Syrah 2021', 'Exibe grande pureza nas notas de morangos frescos entremeadas por toques florais e de especiarias.', 149.00::numeric, false, 96),
  ('Vinhos & Espumantes', 'La Linda Malbec Luigi Bosca 2021', 'Frutado, suculento, com textura macia, elegante e com agradável frescor.', 179.00::numeric, false, 97),
  ('Vinhos & Espumantes', 'Las Moras Barrel Select 2019 Tempranillo', 'Aroma de frutas vermelhas maduras, especiarias doces, chocolate e discreto tostado. Sabor amplo, ótimo frescor e taninos acetinados.', 210.00::numeric, false, 98),
  ('Vinhos & Espumantes', 'Amalaya de Colomé 2021', 'Intenso e rico olfato de maçã madura, fruta exótica (lichia, fruta-do-conde), gengibre e floral (madressilva).', 239.00::numeric, false, 99),
  ('Vinhos & Espumantes', 'Terranoble Cab. Sauvignon Reserva 2019', null, 169.00::numeric, false, 100),
  ('Vinhos & Espumantes', 'Terranoble Estate Cab. Sauvignon 2021', 'Vinhos de cor vermelho rubi brilhante com intensos aromas de frutas vermelhas, chocolate e notas de tabaco.', 169.00::numeric, false, 101),
  ('Vinhos & Espumantes', 'Terranoble Carménère Estate 2021', 'Vinho de cor vermelho púrpura intenso com aromas de frutas negras, ervas e chocolate amargo.', 169.00::numeric, false, 102),
  ('Vinhos & Espumantes', 'Artero Tempranillo Bodegas Muñoz 2020', 'Aromas de romã madura, groselhas e amoras, sobre notas de ervas e folhagem úmida.', 219.00::numeric, false, 103),
  ('Vinhos & Espumantes', 'Borgo Selene Nero d''Avola 2019', 'Perfumado no nariz, com frutos silvestres, ameixa e morango.', 249.00::numeric, false, 104),
  ('Vinhos & Espumantes', 'Paul Mas Syrah 2020', 'Frutos escuros maduros (cassis, amora), pimenta preta moída, alcaçuz e carne defumada.', 249.00::numeric, false, 105),
  ('Bebidas', 'Água com Gás 500ml', null, 7.00::numeric, false, 106),
  ('Bebidas', 'Água sem Gás 500ml', null, 6.00::numeric, false, 107),
  ('Bebidas', 'Água Tônica 350ml', null, 7.00::numeric, false, 108),
  ('Bebidas', 'Água de Coco 200ml', null, 8.00::numeric, false, 109),
  ('Bebidas', 'Coca-Cola Lata 350ml', null, 7.00::numeric, false, 110),
  ('Bebidas', 'Guaraná Antarctica Lata 350ml', null, 7.00::numeric, false, 111),
  ('Bebidas', 'Energético Red Bull 250ml', null, 15.00::numeric, false, 112),
  ('Bebidas', 'Suco de Abacaxi Copo 380ml', null, 9.00::numeric, false, 113),
  ('Bebidas', 'Suco de Laranja Copo 380ml', null, 9.00::numeric, false, 114)
) as v(categoria, nome, descricao, preco, destaque, ordem)
join public.deliave_categorias c on c.nome = v.categoria;

update public.deliave_banners
set titulo = 'DELIAVE EXPERIENCE',
    subtitulo = 'Steakhouse • Parrilla • American BBQ'
where true;

notify pgrst, 'reload schema';
