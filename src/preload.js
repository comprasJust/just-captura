const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('justAPI',{
 getConfig:()=>ipcRenderer.invoke('config:get'),saveConfig:(c)=>ipcRenderer.invoke('config:save',c),chooseFolder:()=>ipcRenderer.invoke('folder:choose'),
 exportSaipos:(p)=>ipcRenderer.invoke('saipos:export',p),start:()=>ipcRenderer.invoke('capture:start'),stop:()=>ipcRenderer.invoke('capture:stop'),
 onLog:(cb)=>ipcRenderer.on('capture:log',(_,msg)=>cb(msg)),onDone:(cb)=>ipcRenderer.on('capture:done',()=>cb())
});
