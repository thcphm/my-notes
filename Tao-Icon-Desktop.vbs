Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")

AppDir = FSO.GetParentFolderName(WScript.ScriptFullName)
DesktopDir = WshShell.SpecialFolders("Desktop")
ShortcutPath = FSO.BuildPath(DesktopDir, "MY NOTES.lnk")

Set Shortcut = WshShell.CreateShortcut(ShortcutPath)
Shortcut.TargetPath = FSO.BuildPath(AppDir, "Mo-MY-NOTES.bat")
Shortcut.WorkingDirectory = AppDir
Shortcut.WindowStyle = 7
Shortcut.Description = "MY NOTES - Ghi chu ca nhan"
Shortcut.IconLocation = FSO.BuildPath(AppDir, "my-notes.ico") & ",0"
Shortcut.Save

MsgBox "Da tao icon MY NOTES ngoai Desktop thanh cong! Tu nay ban chi can bam dup vao icon MY NOTES de mo app.", 64, "MY NOTES"
