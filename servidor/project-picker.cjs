'use strict';
const {execFile}=require('node:child_process');
const path=require('node:path');
const command=`
Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = 'Monitoramento - Escolher pasta do projeto'
if ($dialog.PSObject.Properties.Name -contains "UseDescriptionForTitle") { $dialog.UseDescriptionForTitle = $true }
$dialog.ShowNewFolderButton = $false
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.Opacity = 0
$owner.Size = New-Object System.Drawing.Size(1,1)
$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$area = [System.Windows.Forms.Screen]::FromPoint([System.Windows.Forms.Cursor]::Position).WorkingArea
$owner.Location = New-Object System.Drawing.Point(([int]($area.Left+$area.Width/2)),([int]($area.Top+$area.Height/2)))
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class MonitorFolderFocus {
  public delegate bool EnumProc(IntPtr h,IntPtr p);
  [StructLayout(LayoutKind.Sequential)] public struct RECT {public int L,T,R,B;}
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc proc,IntPtr p);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder s,int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out RECT r);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  public static bool Bring(int pid,int x,int y,int width,int height){
    bool found=false;
    EnumWindows((h,unused)=>{
      uint p;GetWindowThreadProcessId(h,out p);
      if(p!=pid||!IsWindowVisible(h))return true;
      var name=new StringBuilder(32);GetClassName(h,name,32);
      if(name.ToString()!="#32770")return true;
      RECT r;if(!GetWindowRect(h,out r))return true;
      found=SetWindowPos(h,new IntPtr(-1),x+Math.Max(0,(width-r.R+r.L)/2),y+Math.Max(0,(height-r.B+r.T)/2),0,0,0x0041);
      SetForegroundWindow(h);return false;
    },IntPtr.Zero);
    return found;
  }
}
"@
$timer=New-Object System.Windows.Forms.Timer
$timer.Interval=125
$timer.Add_Tick({
  if([MonitorFolderFocus]::Bring($PID,$area.Left,$area.Top,$area.Width,$area.Height)){$timer.Stop()}
})
try {
  $owner.Show()
  $timer.Start()
  if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::WriteLine($dialog.SelectedPath)
  }
} finally { $timer.Dispose(); $dialog.Dispose(); $owner.Dispose() }
`;
let pending=false;
async function pickProjectFolder(){
  if(process.platform!=='win32')throw new Error('O seletor nativo está disponível no Windows.');
  if(pending)throw new Error('Já existe um seletor aberto.');
  pending=true;
  const exe=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  try{
    return await new Promise((resolve,reject)=>{
      execFile(exe,['-NoLogo','-NoProfile','-STA','-Command',command],
        {windowsHide:true,timeout:90000,maxBuffer:16384,encoding:'utf8'},
        (error,out)=>error?reject(new Error('Não foi possível concluir a seleção da pasta.')):resolve(out.trim()||null));
    });
  }finally{pending=false;}
}
module.exports={pickProjectFolder};