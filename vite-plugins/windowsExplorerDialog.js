/**
 * Windows Vista+ Explorer folder picker (IFileOpenDialog + FOS_PICKFOLDERS).
 * FolderBrowserDialog is the old "Browse For Folder" tree; this is the standard
 * Explorer Select Folder screen used by Open/Save.
 */

export const WINDOWS_NATIVE_DIALOG_MARKER = 'BloodBoundNativeDialog';

const EXPLORER_FOLDER_PICKER_CS = `
using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace BloodBound {
  [ComImport]
  [Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
  class FileOpenDialogCom {}

  [ComImport]
  [Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE")]
  [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItem {
    void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
    void GetParent(out IShellItem ppsi);
    void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
    void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
    void Compare(IShellItem psi, uint hint, out int piOrder);
  }

  [ComImport]
  [Guid("42f85136-db7e-439c-85f1-e4075d135fc8")]
  [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IFileOpenDialog {
    [PreserveSig] int Show(IntPtr parent);
    void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
    void SetFileTypeIndex(uint iFileType);
    void GetFileTypeIndex(out uint piFileType);
    void Advise(IntPtr pfde, out uint pdwCookie);
    void Unadvise(uint dwCookie);
    void SetOptions(uint fos);
    void GetOptions(out uint pfos);
    void SetDefaultFolder(IShellItem psi);
    void SetFolder(IShellItem psi);
    void GetFolder(out IShellItem ppsi);
    void GetCurrentSelection(out IShellItem ppsi);
    void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
    void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
    void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
    void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
    void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
    void GetResult(out IShellItem ppsi);
    void AddPlace(IShellItem psi, int fdap);
    void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
    void Close(int hr);
    void SetClientGuid(ref Guid guid);
    void ClearClientData();
    void SetFilter(IntPtr pFilter);
    void GetResults(out IntPtr ppenum);
    void GetSelectedItems(out IntPtr ppsai);
  }

  public static class WindowsExplorerDialog {
    const uint FOS_PICKFOLDERS = 0x00000020;
    const uint FOS_FORCEFILESYSTEM = 0x00000040;
    const uint FOS_PATHMUSTEXIST = 0x00000800;
    const uint SIGDN_FILESYSPATH = 0x80058000;
    const int SW_RESTORE = 9;
    const uint SWP_SHOWWINDOW = 0x0040;
    const uint SWP_NOSIZE = 0x0001;
    const uint SWP_NOMOVE = 0x0002;
    const uint MONITOR_DEFAULTTONEAREST = 2;
    const uint LSFW_UNLOCK = 2;
    const byte VK_MENU = 0x12;
    const uint KEYEVENTF_KEYUP = 0x0002;
    static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);

    [StructLayout(LayoutKind.Sequential)]
    struct RECT {
      public int Left;
      public int Top;
      public int Right;
      public int Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct MONITORINFO {
      public int cbSize;
      public RECT rcMonitor;
      public RECT rcWork;
      public uint dwFlags;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(
      [MarshalAs(UnmanagedType.LPWStr)] string pszPath,
      IntPtr pbc,
      ref Guid riid,
      out IShellItem ppv);

    [DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

    [DllImport("user32.dll")]
    static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    static extern bool SetWindowPos(
      IntPtr hWnd,
      IntPtr hWndInsertAfter,
      int X,
      int Y,
      int cx,
      int cy,
      uint uFlags);

    [DllImport("user32.dll")]
    static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("kernel32.dll")]
    static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    static extern bool LockSetForegroundWindow(uint uLockCode);

    [DllImport("user32.dll")]
    static extern bool AllowSetForegroundWindow(int dwProcessId);

    [DllImport("user32.dll")]
    static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    public static IntPtr GetForegroundHwnd() {
      return GetForegroundWindow();
    }

    static IntPtr FindFolderDialog(string title) {
      if (string.IsNullOrEmpty(title)) return IntPtr.Zero;
      IntPtr hwnd = FindWindow("#32770", title);
      if (hwnd == IntPtr.Zero) hwnd = FindWindow(null, title);
      return hwnd;
    }

    static volatile bool raiseFolderDialog = false;
    static bool placedFolderDialog = false;
    static int unlockedForegroundTries = 0;
    static IntPtr raiseOwner = IntPtr.Zero;

    static void UnlockForeground() {
      try { LockSetForegroundWindow(LSFW_UNLOCK); } catch { }
      try { AllowSetForegroundWindow(-1); } catch { }
      // A background Vite child has no foreground rights. One Alt tap is enough
      // to let SetForegroundWindow succeed after the Browse click.
      keybd_event(VK_MENU, 0, 0, UIntPtr.Zero);
      keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    }

    static void ForceForeground(IntPtr hwnd) {
      if (unlockedForegroundTries < 5) {
        UnlockForeground();
        unlockedForegroundTries += 1;
      }
      IntPtr fg = GetForegroundWindow();
      uint pid;
      uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out pid) : 0;
      uint targetThread = GetWindowThreadProcessId(hwnd, out pid);
      uint thisThread = GetCurrentThreadId();
      bool attachedFg = fgThread != 0 && fgThread != thisThread && AttachThreadInput(thisThread, fgThread, true);
      bool attachedTarget = targetThread != 0 && targetThread != thisThread && targetThread != fgThread
        && AttachThreadInput(thisThread, targetThread, true);
      ShowWindow(hwnd, SW_RESTORE);
      BringWindowToTop(hwnd);
      SetForegroundWindow(hwnd);
      if (attachedTarget) AttachThreadInput(thisThread, targetThread, false);
      if (attachedFg) AttachThreadInput(thisThread, fgThread, false);
    }

    static void RaiseFolderDialog(string title, IntPtr monitorHint) {
      while (raiseFolderDialog) {
        try {
          if (raiseOwner != IntPtr.Zero) {
            SetWindowPos(raiseOwner, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
          }
          IntPtr hwnd = FindFolderDialog(title);
          if (hwnd != IntPtr.Zero) {
            ShowWindow(hwnd, SW_RESTORE);
            RECT dlgRect;
            GetWindowRect(hwnd, out dlgRect);
            int width = Math.Max(600, dlgRect.Right - dlgRect.Left);
            int height = Math.Max(400, dlgRect.Bottom - dlgRect.Top);
            int x = dlgRect.Left;
            int y = dlgRect.Top;
            uint placeFlags = SWP_SHOWWINDOW;
            if (!placedFolderDialog && monitorHint != IntPtr.Zero) {
              IntPtr mon = MonitorFromWindow(monitorHint, MONITOR_DEFAULTTONEAREST);
              MONITORINFO info = new MONITORINFO();
              info.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
              if (mon != IntPtr.Zero && GetMonitorInfo(mon, ref info)) {
                int workW = info.rcWork.Right - info.rcWork.Left;
                int workH = info.rcWork.Bottom - info.rcWork.Top;
                x = info.rcWork.Left + Math.Max(0, (workW - width) / 2);
                y = info.rcWork.Top + Math.Max(0, (workH - height) / 2);
                placedFolderDialog = true;
              }
            } else {
              placeFlags |= SWP_NOMOVE | SWP_NOSIZE;
            }
            SetWindowPos(hwnd, HWND_TOPMOST, x, y, width, height, placeFlags);
            if (GetForegroundWindow() != hwnd) ForceForeground(hwnd);
          }
        } catch {
          /* keep trying while the dialog is open */
        }
        Thread.Sleep(80);
      }
    }

    public static string PickFolder(string title, string initialDir, IntPtr owner, IntPtr foregroundHint) {
      IFileOpenDialog dlg = (IFileOpenDialog)new FileOpenDialogCom();
      dlg.SetOptions(FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);
      if (!string.IsNullOrEmpty(title)) dlg.SetTitle(title);
      if (!string.IsNullOrEmpty(initialDir)) {
        try {
          string folderPath = initialDir.Replace('/', '\\\\');
          Guid iid = typeof(IShellItem).GUID;
          IShellItem folder;
          SHCreateItemFromParsingName(folderPath, IntPtr.Zero, ref iid, out folder);
          dlg.SetFolder(folder);
        } catch {
          /* keep the dialog's last folder */
        }
      }
      IntPtr hint = foregroundHint != IntPtr.Zero ? foregroundHint : owner;
      placedFolderDialog = false;
      unlockedForegroundTries = 0;
      raiseOwner = owner;
      raiseFolderDialog = true;
      Thread raiser = new Thread(() => RaiseFolderDialog(title ?? "", hint));
      raiser.IsBackground = true;
      raiser.SetApartmentState(ApartmentState.STA);
      raiser.Start();
      int hr = dlg.Show(owner);
      raiseFolderDialog = false;
      raiseOwner = IntPtr.Zero;
      if (hr != 0) return "";
      IShellItem item;
      dlg.GetResult(out item);
      string path;
      item.GetDisplayName(SIGDN_FILESYSPATH, out path);
      return path ?? "";
    }
  }
}
`.trim();

function escapePsSingle(value) {
  return String(value).replace(/'/g, "''");
}

/** Compile the Explorer folder-picker helper. Call before showing the owner form. */
export function windowsExplorerFolderPickCompileScript() {
  return [
    `# ${WINDOWS_NATIVE_DIALOG_MARKER} IFileOpenDialog`,
    "$bbCs = @'",
    EXPLORER_FOLDER_PICKER_CS,
    "'@",
    'Add-Type -TypeDefinition $bbCs -Language CSharp | Out-Null',
  ].join('\n');
}

/**
 * PowerShell that shows the Explorer folder picker and writes the chosen path.
 * @param {{ title?: string, initialDir?: string, ownerHandleExpr?: string, foregroundHandleExpr?: string }} [opts]
 */
export function windowsExplorerFolderPickInvokeScript({
  title = 'Choose where to create the project',
  initialDir = '',
  ownerHandleExpr = '$owner.Handle',
  foregroundHandleExpr = '$bbFg',
} = {}) {
  return [
    `$__bbPath = [BloodBound.WindowsExplorerDialog]::PickFolder('${escapePsSingle(title)}', '${escapePsSingle(initialDir)}', ${ownerHandleExpr}, ${foregroundHandleExpr})`,
    'if ($__bbPath) { [Console]::Out.Write($__bbPath) }',
  ].join('\n');
}

/**
 * Compile + invoke, for tests that inspect the generated PowerShell.
 * @param {{ title?: string, initialDir?: string, ownerHandleExpr?: string, foregroundHandleExpr?: string }} [opts]
 */
export function windowsExplorerFolderPickScript(opts = {}) {
  return [
    windowsExplorerFolderPickCompileScript(),
    '$bbFg = [BloodBound.WindowsExplorerDialog]::GetForegroundHwnd()',
    windowsExplorerFolderPickInvokeScript(opts),
  ].join('\n');
}
