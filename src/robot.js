// Robô Mercado Livre — versão 0.2 (ajustado ao layout real: lista "Compra #..." + "Ver detalhe")
const {chromium}=require('playwright-core');
const fs=require('fs');const path=require('path');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const MESES={janeiro:1,fevereiro:2,'março':3,marco:3,abril:4,maio:5,junho:6,julho:7,agosto:8,setembro:9,outubro:10,novembro:11,dezembro:12};
function atomicJSON(file,obj){fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,JSON.stringify(obj,null,2),'utf8');fs.renameSync(tmp,file)}
function dataBR(dia,mes,ano){const m=MESES[String(mes).toLowerCase()];return m?`${ano}-${String(m).padStart(2,'0')}-${String(dia).padStart(2,'0')}`:null}
function num(v){return v==null?null:Number(String(v).replace(/\./g,'').replace(',','.'))}
function allowed(url){try{const u=new URL(url);return u.protocol==='https:'&&/(^|\.)mercadolivre\.com\.br$/.test(u.hostname)}catch{return false}}

// Lê a lista de compras: cada bloco tem "Compra #NUMERO  16 de dezembro de 2026" e um "Ver detalhe"
async function lerLista(page){
 return page.evaluate(()=>{
  const out=[];const vistos=new Set();
  const alvos=[...document.querySelectorAll('a,button')].filter(e=>/ver detalhe/i.test(e.innerText||''));
  alvos.forEach((el,idx)=>{
   let n=el,txt='';
   for(let i=0;i<10&&n;i++){n=n.parentElement;txt=n?.innerText||'';if(/Compra #\d{8,}/.test(txt))break}
   const todas=[...txt.matchAll(/Compra #(\d{8,})\s*(\d{1,2}) de ([a-zç]+) de (\d{4})/gi)];
   const m=todas[todas.length-1];if(!m||vistos.has(m[1]))return;vistos.add(m[1]);
   const bloco=txt.slice(txt.lastIndexOf('Compra #'+m[1]));
   out.push({numero:m[1],dia:m[2],mes:m[3],ano:m[4],href:el.href||null,idx,resumo:bloco.split('\n').slice(0,6).join(' | ')});
  });
  return out;
 });
}

// Lê a página de detalhe do pedido
async function lerDetalhe(page){
 return page.evaluate(()=>{
  const t=document.body.innerText||'';
  const g=(re)=>{const m=t.match(re);return m?m.slice(1):null};
  const titulo=(document.querySelector('h1')?.innerText||'').trim();
  const status=g(/(Entregue|A caminho|Cancelad[ao]|Devolvid[ao]|Em preparação|Chega[^\n]*|Pronto para[^\n]*)\s*(\d{2}\/\d{2}[^\n]*)?/);
  const total=g(/Total pago\s*(\d+)x\s*R\$\s*([\d.,]+)/i);
  const cartao=g(/(Mastercard|Visa|Elo|American Express|Amex|Hipercard|Mercado Pago)[^\n]*?\*{4}\s*(\d{4})/i);
  const transacao=g(/Detalhes da transação[\s\S]*?#(\d{8,})/i);
  const end=g(/Detalhe da compra\s*\n+([^\n]+)/i);
  const bloco=(t.match(/Detalhes da transação([\s\S]*?)Total pago/i)||[])[1]||'';
  const linhas=bloco.split('\n').map(s=>s.trim()).filter(Boolean);
  const itens=[];let frete=null;
  for(let i=0;i<linhas.length;i++){
   const L=linhas[i];
   if(/^frete/i.test(L)){const r=linhas.slice(i,i+4).join(' ');frete=/grátis/i.test(r)?'Grátis':(r.match(/R\$\s*([\d.,]+)/)||[])[1]||null;continue}
   const v=L.match(/^(.*?)\s*R\$\s*([\d.,]+)$/);
   if(v&&v[1]&&!/^#|poupou|desconto|cupom/i.test(v[1])){
    const un=(linhas[i+1]||'').match(/(\d+)\s*unidade/i);itens.push({descricao:v[1].trim(),valor:v[2],unidades:un?Number(un[1]):1});
   }else if(/R\$/.test(L)&&i>0&&!/frete|poupou|desconto/i.test(linhas[i-1])&&!/^R\$/.test(linhas[i-1])&&itens.length===0){
    const vv=L.match(/R\$\s*([\d.,]+)/);if(vv)itens.push({descricao:linhas[i-1],valor:vv[1],unidades:1});
   }
  }
  const desconto=g(/(?:Cupom|Desconto)[^\n]*?-?\s*R\$\s*([\d.,]+)/i);
  return {titulo,status:status?status[0]:null,statusData:status?status[1]||null:null,parcelas:total?Number(total[0]):null,valorParcela:total?total[1]:null,
   bandeira:cartao?cartao[0]:null,cartaoFinal:cartao?cartao[1]:null,endereco:end?end[0]:null,itens,frete,desconto:desconto?desconto[0]:null,
   numeroTransacao:transacao?transacao[0]:null};
 });
}

async function captureOrders({folder,days,profile,empresa,sigla,log,stopped}){
 const root=path.join(folder,'JustCaptura');
 log('Abrindo Chrome com perfil exclusivo do robô. Faça login manualmente, se necessário.');
 let context;let saved=0,updated=0,failed=0,total=0;
 try{
  context=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:false,viewport:{width:1366,height:900},acceptDownloads:false});
  const page=context.pages()[0]||await context.newPage();
  await page.goto('https://www.mercadolivre.com.br/compras',{waitUntil:'domcontentloaded',timeout:45000});
  log('Aguardando a lista "Minhas compras" (até 3 minutos). Faça login se pedir.');
  let ready=false;
  for(let i=0;i<90&&!stopped();i++){
   if(allowed(page.url())&&await page.getByText(/Compra #\d{8,}/).first().isVisible().catch(()=>false)){ready=true;break}
   await pause(2000);
  }
  if(!ready)throw new Error('Lista de compras não apareceu. Faça login e tente novamente.');
  const cutoff=new Date(Date.now()-days*86400000).toISOString().slice(0,10);
  const pedidos=[];
  for(let p=0;p<20&&!stopped();p++){
   await pause(1500);
   const doc=await lerLista(page);let antigo=false;
   for(const x of doc){const d=dataBR(x.dia,x.mes,x.ano);if(!d)continue;if(d<cutoff){antigo=true;continue}
    if(!pedidos.find(y=>y.numero===x.numero))pedidos.push({...x,dataCompra:d,listaUrl:page.url()})}
   log(`Página ${p+1}: ${doc.length} compras na tela, ${pedidos.length} dentro do período.`);
   if(antigo){log('Chegou em compras mais antigas que o período. Parando a lista.');break}
   const next=page.getByRole('link',{name:/seguinte|próxim/i}).or(page.getByRole('button',{name:/seguinte|próxim/i})).first();
   if(!await next.isVisible().catch(()=>false))break;
   await next.click({timeout:8000}).catch(()=>{});
  }
  total=pedidos.length;
  log(`Total de ${total} compras para abrir.`);
  for(const ped of pedidos){
   if(stopped())break;
   try{
    if(ped.href&&allowed(ped.href)){await page.goto(ped.href,{waitUntil:'domcontentloaded',timeout:45000})}
    else{
     if(page.url()!==ped.listaUrl)await page.goto(ped.listaUrl,{waitUntil:'domcontentloaded',timeout:45000});
     await page.getByText(`Compra #${ped.numero}`).first().waitFor({timeout:20000});
     await page.locator('a,button').filter({hasText:/ver detalhe/i}).nth(ped.idx).click();
    }
    await page.getByText(/Detalhes da transação|Total pago/i).first().waitFor({timeout:30000});
    await pause(1500+Math.random()*2000);
    const d=await lerDetalhe(page);
    await page.addStyleTag({content:'[class*="ads"],[class*="advertising"],[id*="ads"]{visibility:hidden!important}'}).catch(()=>{});
    const mes=ped.dataCompra.slice(0,7);const nome=`${sigla}_MercadoLivre_${ped.numero}`;
    const png=path.join(root,'prints',mes,nome+'.png');fs.mkdirSync(path.dirname(png),{recursive:true});
    await page.screenshot({path:png,fullPage:true,timeout:20000});
    const file=path.join(root,'dados',nome+'.json');
    const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
    const parcelas=d.parcelas||1;const vParc=num(d.valorParcela);
    const data={...(prior||{}),id:ped.numero,empresa,sigla,plataforma:'Mercado Livre',url:page.url(),dataCompra:ped.dataCompra,
     descricao:d.titulo||d.itens[0]?.descricao||ped.resumo,itens:d.itens.map(i=>({...i,valor:num(i.valor)})),frete:d.frete,desconto:num(d.desconto),
     bandeira:d.bandeira,cartaoFinal:d.cartaoFinal,parcelas,valorParcela:vParc,valorTotal:vParc!=null?Math.round(vParc*parcelas*100)/100:null,
     status:d.status,statusData:d.statusData,endereco:d.endereco,print:path.relative(root,png).replace(/\\/g,'/'),
     capturadoEm:prior?.capturadoEm||new Date().toISOString(),atualizadoEm:new Date().toISOString(),
     conferir:!(d.cartaoFinal&&vParc&&d.titulo),lancadoSaipos:prior?.lancadoSaipos||false};
    if(prior&&prior.status!==data.status)data.statusAnterior=prior.status;
    atomicJSON(file,data);prior?updated++:saved++;
    log(`${prior?'Atualizado':'Salvo'}: #${ped.numero} | ${ped.dataCompra} | ${parcelas}x R$ ${d.valorParcela||'?'} | cartão ${d.cartaoFinal||'?'} | ${d.status||'?'}${data.conferir?'  ⚠ CONFERIR':''}`);
   }catch(e){failed++;log(`Falha #${ped.numero}: ${e.message.split('\n')[0]}`)}
  }
  return {saved,updated,failed,candidates:total,stopped:stopped()};
 }finally{if(context)await context.close().catch(()=>{})}
}
module.exports={captureOrders};
