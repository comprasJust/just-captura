const $=id=>document.getElementById(id);let cfg;
function refresh(){document.body.classList.toggle('dark',cfg.theme==='dark');$('role').value=cfg.role;$('theme').value=cfg.theme;$('cloud').value=cfg.cloudFolder;$('days').value=cfg.days;$('cartoes').value=cfg.cartoes||'';$('summary').textContent=`Perfil: ${cfg.role} | Tema: ${cfg.theme==='dark'?'Escuro':'Claro'} | Nuvem: ${cfg.cloudFolder||'não configurada'}`;document.querySelector('[data-view="capturar"]').hidden=cfg.role!=='Comprador'}
window.justAPI.getConfig().then(c=>{cfg=c;refresh()});
$('toggle').onclick=()=>$('sidebar').classList.toggle('closed');
document.querySelectorAll('.nav').forEach(btn=>btn.onclick=()=>{document.querySelectorAll('.nav').forEach(b=>b.classList.remove('active'));btn.classList.add('active');document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!==btn.dataset.view)});
$('browse').onclick=async()=>{const dir=await window.justAPI.chooseFolder();if(dir)$('cloud').value=dir};
$('save').onclick=async()=>{cfg=await window.justAPI.saveConfig({role:$('role').value,theme:$('theme').value,cloudFolder:$('cloud').value,days:Number($('days').value),cartoes:$('cartoes').value});refresh();$('saved').textContent='Configurações salvas neste computador.'};
function log(msg){$('logs').textContent+=msg+'\n';$('logs').scrollTop=$('logs').scrollHeight}
window.justAPI.onLog(log);window.justAPI.onDone(()=>{$('start').disabled=false;$('stop').disabled=true});
$('start').onclick=async()=>{$('logs').textContent='';$('start').disabled=true;$('stop').disabled=false;$('status').textContent='Capturando...';const r=await window.justAPI.start();$('status').textContent=r.ok?`Concluído: ${r.saved} novos, ${r.updated} atualizados, ${r.failed} falhas, de ${r.candidates} compras.`:'Erro: '+r.error;$('start').disabled=false;$('stop').disabled=true};
$('stop').onclick=async()=>{await window.justAPI.stop();log('Parada solicitada. Aguardando pedido atual...')};

(()=>{const h=new Date(),i=new Date(Date.now()-30*864e5),f=d=>d.toISOString().slice(0,10);$('de').value=f(i);$('ate').value=f(h)})();
$('exportar').onclick=async()=>{$('expmsg').textContent='Gerando...';const r=await window.justAPI.exportSaipos({de:$('de').value,ate:$('ate').value});
$('expmsg').textContent=r.ok?`Planilha gerada com ${r.pedidos} pedidos${r.avisos?` — ${r.avisos} linhas para conferir (coluna Observação)`:''}: ${r.arquivo}`:'Erro: '+r.error};
