// Gera a planilha no mesmo formato da Saipos (uma linha por parcela)
const fs=require('fs');const path=require('path');const ExcelJS=require('exceljs');
const br=d=>`${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
function addMes(d,n,dia){const x=new Date(d.getFullYear(),d.getMonth()+n,1);const ult=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();x.setDate(Math.min(dia,ult));return x}
// Cartões: linhas "final;conta;fechamento;vencimento;unidade" ex.: 7541;SANTANDER MATRIZ;18;25;Matriz
function lerCartoes(txt){const m={};String(txt||'').split('\n').forEach(l=>{const[f,c,fe,ve,un]=l.split(';').map(s=>s&&s.trim());if(f)m[f]={conta:c||'',fechamento:Number(fe)||0,vencimento:Number(ve)||0,unidade:un||''}});return m}
function primeiroVenc(compra,c){
 if(!c||!c.fechamento||!c.vencimento)return null;
 let fech=addMes(compra,0,c.fechamento);if(compra>=fech)fech=addMes(compra,1,c.fechamento); // comprou no dia do fechamento ou depois: vai p/ fatura seguinte
 return addMes(fech,c.vencimento<=c.fechamento?1:0,c.vencimento);
}
async function exportarSaipos({root,de,ate,cartoesTxt,arquivo}){
 const cartoes=lerCartoes(cartoesTxt);const dir=path.join(root,'dados');
 const pedidos=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))):[];
 const lista=pedidos.filter(p=>p.dataCompra>=de&&p.dataCompra<=ate&&!/cancelad|devolvid/i.test(p.status||'')).sort((a,b)=>a.dataCompra.localeCompare(b.dataCompra));
 const wb=new ExcelJS.Workbook();const ws=wb.addWorksheet('Saipos');
 ws.addRow(['Vencimento','Emissão','Pagamento','Conta','Método de Pagamento','Categoria','Valor','Pago','Fornecedor','Descrição','Empresa','Unidade do cartão','Pedido','Parcela','Observação']);
 ws.getRow(1).font={bold:true};
 let avisos=0;
 for(const p of lista){
  const c=cartoes[p.cartaoFinal];const compra=new Date(p.dataCompra+'T12:00:00');const v1=primeiroVenc(compra,c);
  const n=p.parcelas||1;const vp=p.valorParcela;
  for(let i=0;i<n;i++){
   const obs=[];if(!c)obs.push('cartão não cadastrado');else{if(!c.fechamento)obs.push('falta dia do fechamento');if(!c.conta)obs.push('falta conta Saipos')}if(vp==null)obs.push('sem valor');if(p.conferir)obs.push('conferir no print');if(obs.length)avisos++;
   const row=ws.addRow([v1?br(addMes(v1,i,c.vencimento)):'',br(compra),'',c?.conta||'',`CARTÃO DE CRÉDITO (${p.cartaoFinal||'????'})`,'',vp!=null?-vp:null,'Não','MERCADO LIVRE',
    String(p.descricao||'').toUpperCase().slice(0,60),p.sigla||'',c?.unidade||'',p.id,`${i+1}/${n}`,obs.join(', ')]);
   row.getCell(7).numFmt='#,##0.00';if(obs.length)row.getCell(15).font={color:{argb:'FFC00000'}};
  }
 }
 ws.columns.forEach((c,i)=>c.width=[12,12,12,20,26,24,12,6,16,50,10,14,20,8,34][i]);
 await wb.xlsx.writeFile(arquivo);return {pedidos:lista.length,avisos};
}
module.exports={exportarSaipos};
