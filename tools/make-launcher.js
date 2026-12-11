/* 產生「龍德幻境.vbs」（UTF-16LE，讓 VBScript 能顯示中文訊息）
   用法：node tools/make-launcher.js */
'use strict';
const fs = require('fs');
const path = require('path');

const vbs = [
  "' 雙擊開啟龍德幻境（桌面版，不會跳出黑色命令視窗）",
  "' 可以在遊戲裡的「連線對戰」直接開設區網主機。",
  'Set fso = CreateObject("Scripting.FileSystemObject")',
  'Set sh = CreateObject("WScript.Shell")',
  'dir = fso.GetParentFolderName(WScript.ScriptFullName)',
  'sh.CurrentDirectory = dir',
  'cands = Array( _',
  '  dir & "\\desktop\\electron\\electron.exe", _',
  '  dir & "\\desktop\\node_modules\\electron\\dist\\electron.exe", _',
  '  fso.GetAbsolutePathName(dir & "\\..\\..\\Code\\vrchat\\app\\node_modules\\electron\\dist\\electron.exe"), _',
  '  sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\\Programs\\electron\\electron.exe")',
  'exe = ""',
  'For Each c In cands',
  '  If exe = "" And fso.FileExists(c) Then exe = c',
  'Next',
  'If exe = "" Then',
  '  r = MsgBox("找不到桌面版需要的 Electron。" & vbCrLf & "（新電腦請執行「安裝桌面版.bat」一次）" & vbCrLf & vbCrLf & "要改用瀏覽器版嗎？（會開一個伺服器視窗）", vbYesNo + vbExclamation, "龍德幻境")',
  '  If r = vbYes Then sh.Run """" & dir & "\\啟動伺服器.bat""", 1, False',
  '  WScript.Quit',
  'End If',
  'sh.Run """" & exe & """ """ & dir & "\\desktop""", 0, False',
  ''
].join('\r\n');

const out = path.join(__dirname, '..', '龍德幻境.vbs');
fs.writeFileSync(out, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(vbs, 'utf16le')]));
console.log('寫入 ' + out);
