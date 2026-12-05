'use strict';
const tabs=[['/monitoramento','Monitoramento'],['/sala','Sala']];
function renderNavigation(page){
 const current=page==='/sala'?'/sala':'/monitoramento';
 const links=tabs.map(([url,title])=>'<a href="'+url+'"'+(url===current?' aria-current="page"':'')+'>'+title+'</a>');
 return '<nav class="hail-sections" aria-label="Se\u00e7\u00f5es do Hail">'+links.join('')+'</nav>';
}
const withNavigation=(html,page)=>html.replace('<!-- HAIL_NAV -->',()=>renderNavigation(page));
module.exports={withNavigation,renderNavigation};
