'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {renderNavigation,withNavigation}=require('../servidor/hail-navigation.cts');
test('as duas p\u00e1ginas usam a mesma ordem e s\u00f3 uma aba ativa',()=>{
 const sala=renderNavigation('/sala'),painel=renderNavigation('/monitoramento');
 a.match(sala,/<a href="\/monitoramento">Monitoramento<\/a><a href="\/sala" aria-current="page">Sala<\/a>/);
 a.match(painel,/<a href="\/monitoramento" aria-current="page">Monitoramento<\/a><a href="\/sala">Sala<\/a>/);
 a.equal(renderNavigation('/'),painel);
 a.equal(sala.replace(' aria-current="page"',''),painel.replace(' aria-current="page"',''));
});
test('a navega\u00e7\u00e3o ocupa a vaga sem alterar o conte\u00fado da tela',()=>{
 const t='<body><!-- HAIL_NAV --><main>Conteudo</main></body>';
 a.equal(withNavigation(t,'/sala'),'<body>'+renderNavigation('/sala')+'<main>Conteudo</main></body>');
});
