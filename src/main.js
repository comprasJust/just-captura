const {app, BrowserWindow, ipcMain, dialog} = require('electron');
const path = require('path');
const fs = require('fs');
const {captureOrders} = require('./robot');
const {exportarSaipos} = require('./saipos');
let win, running=false, stopRequested=false;
const defaults={role:'Comprador',theme:'light',cloudFolder:'',days:50,cartoes:'7541;;;25;Matriz\n3173;SANTANDER MATRIZ;;25;Matriz\n6667;;;25;ABC\n1519;;;25;Gourmet\n1991;;;25;Pizza'};
const cfgFile=()=>path.join(app.getPath('userData'),'preferences.json');
function readConfig(){try{return {...defaults,...JSON.parse(fs.readFileSync(cfgFile(),'utf8'))}}catch{return {...defaults}}}
function saveConfig(x){const cfg={...readConfig(),...x};fs.mkdirSync(path.dirname(cfgFile()),{recursive:true});fs.writeFileSync(cfgFile(),JSON.stringify(cfg,null,2));return cfg}
function send(channel,data){if(win&&!win.isDestroyed())win.webContents.send(channel,data)}
app.whenReady().then(()=>{
 try{if(app.isPackaged)require('electron-updater').autoUpdater.checkForUpdatesAndNotify()}catch(e){}
 win=new BrowserWindow({width:1250,height:850,show:false,autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false}});
 win.loadFile(path.join(__dirname,'index.html'));win.once('ready-to-show',()=>{win.show();win.maximize()});
 ipcMain.handle('config:get',()=>readConfig());
 ipcMain.handle('config:save',(_,value)=>saveConfig(value));
 ipcMain.handle('folder:choose',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});return r.canceled?null:r.filePaths[0]});
 ipcMain.handle('saipos:export',async(_,{de,ate})=>{
  const cfg=readConfig();if(!cfg.cloudFolder)return {ok:false,error:'Configure a pasta primeiro.'};
  const r=await dialog.showSaveDialog(win,{defaultPath:`Saipos_${de}_a_${ate}.xlsx`,filters:[{name:'Excel',extensions:['xlsx']}]});
  if(r.canceled)return {ok:false,error:'Cancelado.'};
  try{const x=await exportarSaipos({root:path.join(cfg.cloudFolder,'JustCaptura'),de,ate,cartoesTxt:cfg.cartoes,arquivo:r.filePath});return {ok:true,...x,arquivo:r.filePath}}catch(e){return {ok:false,error:e.message}}
 });
 ipcMain.handle('capture:stop',()=>{stopRequested=true;return true});
 ipcMain.handle('capture:start',async()=>{
  if(running)return {ok:false,error:'Já existe uma captura em execução.'};
  const cfg=readConfig();if(cfg.role!=='Comprador')return {ok:false,error:'Perfil Controle não executa capturas.'};
  if(!cfg.cloudFolder)return {ok:false,error:'Selecione a pasta sincronizada do Google Drive.'};
  running=true;stopRequested=false;
  try {const result=await captureOrders({folder:cfg.cloudFolder,days:Math.min(365,Math.max(1,Number(cfg.days)||50)),profile:path.join(app.getPath('userData'),'profiles','chrome-burger'),empresa:'Just Burger Hamburgueria LTDA',sigla:'Burger',log:(m)=>send('capture:log',m),stopped:()=>stopRequested});return {ok:true,...result}}
  catch(e){send('capture:log','ERRO: '+e.message);return {ok:false,error:e.message}}
  finally{running=false;send('capture:done',{})}
 });
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
