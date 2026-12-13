// MarkText 格式工具栏 · 安装器
// 编译：csc /target:winexe /optimize+ /out:MarkTextToolbarSetup.exe /r:System.Windows.Forms.dll /r:System.Drawing.dll Setup.cs
// 目标框架：.NET Framework 4.8（Windows 10/11 系统自带），代码保持 C# 5 语法以保证用系统自带 csc.exe 可编译。

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MarkTextToolbar
{
    internal static class Program
    {
        internal static readonly bool Zh = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";

        internal static string T(string zh, string en)
        {
            return Zh ? zh : en;
        }

        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
        }
    }

    internal sealed class SetupForm : Form
    {
        private readonly Label _pathLabel;
        private readonly Label _statusLabel;
        private readonly Button _installButton;
        private readonly Button _uninstallButton;
        private readonly CheckBox _assocBox;
        private readonly TextBox _log;
        private readonly LinkLabel _githubLink;
        private string _appDir;
        private bool _suppressAssoc;

        private const string GithubUrl = "https://github.com/iGenomed/marktext-format-toolbar";

        internal SetupForm()
        {
            Text = Program.T("MarkText 格式工具栏 · 安装工具", "MarkText Formatting Toolbar · Setup");
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = true;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(520, 540);
            Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Regular, GraphicsUnit.Point);
            try
            {
                Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch (Exception)
            {
            }

            var title = new Label();
            title.Text = Program.T("MarkText 格式工具栏", "MarkText Formatting Toolbar");
            title.Font = new Font(Font.FontFamily, 13F, FontStyle.Bold);
            title.SetBounds(20, 16, 460, 26);
            Controls.Add(title);

            var subtitle = new Label();
            subtitle.Text = Program.T("在编辑区上方增加一行常用格式按钮，可随时还原。", "Adds a formatting button bar above the editor. Fully reversible.");
            subtitle.ForeColor = SystemColors.GrayText;
            subtitle.SetBounds(20, 44, 470, 20);
            Controls.Add(subtitle);

            var pathCaption = new Label();
            pathCaption.Text = Program.T("MarkText 安装位置", "MarkText location");
            pathCaption.SetBounds(20, 78, 200, 18);
            Controls.Add(pathCaption);

            _pathLabel = new Label();
            _pathLabel.SetBounds(20, 98, 390, 20);
            _pathLabel.AutoEllipsis = true;
            _pathLabel.Text = Program.T("未检测到", "Not found");
            Controls.Add(_pathLabel);

            var browse = new Button();
            browse.Text = Program.T("浏览…", "Browse…");
            browse.SetBounds(418, 96, 80, 24);
            browse.Click += BrowseClick;
            Controls.Add(browse);

            _statusLabel = new Label();
            _statusLabel.SetBounds(20, 126, 470, 20);
            _statusLabel.ForeColor = SystemColors.GrayText;
            _statusLabel.Text = "";
            Controls.Add(_statusLabel);

            _installButton = new Button();
            _installButton.Text = Program.T("安装工具栏", "Install");
            _installButton.SetBounds(20, 156, 232, 38);
            _installButton.Click += InstallClick;
            Controls.Add(_installButton);

            _uninstallButton = new Button();
            _uninstallButton.Text = Program.T("卸载还原", "Uninstall");
            _uninstallButton.SetBounds(266, 156, 232, 38);
            _uninstallButton.Click += UninstallClick;
            Controls.Add(_uninstallButton);

            _assocBox = new CheckBox();
            _assocBox.Text = Program.T("将 .md 文件关联到本程序（仅当前用户）", "Associate .md files with this app (current user only)");
            _assocBox.SetBounds(22, 206, 470, 22);
            _assocBox.CheckedChanged += AssocChanged;
            Controls.Add(_assocBox);

            var logCaption = new Label();
            logCaption.Text = Program.T("日志", "Log");
            logCaption.SetBounds(20, 236, 100, 18);
            Controls.Add(logCaption);

            _log = new TextBox();
            _log.SetBounds(20, 256, 480, 210);
            _log.Multiline = true;
            _log.ReadOnly = true;
            _log.ScrollBars = ScrollBars.Vertical;
            _log.BackColor = SystemColors.Window;
            _log.Font = new Font("Consolas", 8.5F, FontStyle.Regular, GraphicsUnit.Point);
            Controls.Add(_log);

            var author = new Label();
            author.Text = Program.T("作者：iGenomed  ·  恒", "Author: iGenomed  ·  Heng");
            author.SetBounds(20, 480, 250, 20);
            author.ForeColor = SystemColors.GrayText;
            Controls.Add(author);

            _githubLink = new LinkLabel();
            _githubLink.Text = "GitHub";
            _githubLink.SetBounds(430, 480, 70, 20);
            _githubLink.LinkClicked += delegate { OpenUrl(GithubUrl); };
            Controls.Add(_githubLink);

            var hint = new Label();
            hint.Text = Program.T("安装前请先退出 MarkText。", "Close MarkText before installing.");
            hint.SetBounds(20, 504, 470, 20);
            hint.ForeColor = SystemColors.GrayText;
            Controls.Add(hint);

            Load += delegate { Detect(); };
        }

        private void OpenUrl(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch (Exception ex)
            {
                AppendLog("ERR " + ex.Message);
            }
        }

        private void BrowseClick(object sender, EventArgs e)
        {
            using (var dialog = new FolderBrowserDialog())
            {
                dialog.Description = Program.T("选择 MarkText 安装目录（含 marktext.exe）", "Select the MarkText folder containing marktext.exe");
                if (dialog.ShowDialog(this) == DialogResult.OK)
                {
                    ApplyAppDir(dialog.SelectedPath);
                }
            }
        }

        private void Detect()
        {
            string dir = Locator.Find();
            if (dir != null)
            {
                ApplyAppDir(dir);
            }
            else
            {
                _appDir = null;
                _pathLabel.Text = Program.T("未检测到，请手动选择", "Not detected, please browse");
                _statusLabel.Text = "";
                _installButton.Enabled = false;
                _uninstallButton.Enabled = false;
            }
        }

        private void ApplyAppDir(string dir)
        {
            if (string.IsNullOrEmpty(dir) || !File.Exists(Path.Combine(dir, "marktext.exe")))
            {
                _appDir = null;
                _pathLabel.Text = Program.T("目录无效（未找到 marktext.exe）", "Invalid folder (marktext.exe not found)");
                _installButton.Enabled = false;
                _uninstallButton.Enabled = false;
                return;
            }
            _appDir = dir;
            _pathLabel.Text = dir;
            RefreshState();
        }

        private string MarkerPath()
        {
            return Path.Combine(Path.Combine(_appDir, "resources"), ".mt-format-toolbar.json");
        }

        private void RefreshState()
        {
            if (_appDir == null) return;
            bool patched = File.Exists(MarkerPath());
            string version = Locator.ReadVersion(_appDir);
            _statusLabel.Text = string.Format(
                Program.T("版本 {0}　·　{1}", "Version {0}  ·  {1}"),
                version,
                patched ? Program.T("已安装工具栏补丁", "toolbar installed") : Program.T("原版（未安装）", "vanilla"));
            _statusLabel.ForeColor = patched ? Color.FromArgb(0, 120, 60) : SystemColors.GrayText;
            _installButton.Enabled = true;
            _uninstallButton.Enabled = patched;
            _suppressAssoc = true;
            _assocBox.Checked = Association.IsAssociated();
            _suppressAssoc = false;
        }

        private void AppendLog(string line)
        {
            if (_log.IsDisposed) return;
            _log.AppendText(line + Environment.NewLine);
            _log.SelectionStart = _log.TextLength;
            _log.ScrollToCaret();
        }

        private bool EnsureNotRunning()
        {
            Process[] running = Process.GetProcessesByName("marktext");
            if (running.Length == 0) return true;
            MessageBox.Show(this,
                Program.T("请先退出 MarkText 再继续。", "Please close MarkText and try again."),
                Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return false;
        }

        private void RunPatch(string action)
        {
            if (_appDir == null) return;
            if (!EnsureNotRunning()) return;

            string baseDir = Path.GetDirectoryName(Application.ExecutablePath);
            string script = Path.Combine(baseDir, "patch.js");
            string payload = Path.Combine(baseDir, "payload");
            if (!File.Exists(script))
            {
                AppendLog("ERR " + Program.T("缺少 patch.js", "patch.js is missing"));
                return;
            }

            string args = "\"" + script + "\" " + action + " --app \"" + _appDir + "\"";
            if (action == "install") args += " --payload \"" + payload + "\"";

            SetBusy(true);
            AppendLog("> " + action);

            var worker = new Thread(delegate ()
            {
                int code = -1;
                try
                {
                    var psi = new ProcessStartInfo();
                    psi.FileName = Path.Combine(_appDir, "marktext.exe");
                    psi.Arguments = args;
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    psi.RedirectStandardOutput = true;
                    psi.RedirectStandardError = true;
                    psi.StandardOutputEncoding = Encoding.UTF8;
                    psi.StandardErrorEncoding = Encoding.UTF8;
                    psi.WorkingDirectory = baseDir;
                    psi.EnvironmentVariables["ELECTRON_RUN_AS_NODE"] = "1";
                    psi.EnvironmentVariables["ELECTRON_NO_ASAR"] = "1";

                    using (var process = new Process())
                    {
                        process.StartInfo = psi;
                        process.OutputDataReceived += delegate (object s, DataReceivedEventArgs e)
                        {
                            if (e.Data == null) return;
                            string line = e.Data;
                            if (line.StartsWith("[DONE]")) return;
                            BeginInvoke((MethodInvoker)delegate { AppendLog(line); });
                        };
                        process.ErrorDataReceived += delegate (object s, DataReceivedEventArgs e)
                        {
                            if (e.Data == null) return;
                            BeginInvoke((MethodInvoker)delegate { AppendLog("ERR " + e.Data); });
                        };
                        process.Start();
                        process.BeginOutputReadLine();
                        process.BeginErrorReadLine();
                        process.WaitForExit();
                        code = process.ExitCode;
                    }
                }
                catch (Exception ex)
                {
                    BeginInvoke((MethodInvoker)delegate { AppendLog("ERR " + ex.Message); });
                }

                BeginInvoke((MethodInvoker)delegate
                {
                    SetBusy(false);
                    RefreshState();
                    if (code == 0)
                    {
                        AppendLog(Program.T("完成。", "Done."));
                    }
                    else
                    {
                        AppendLog(Program.T("失败，请查看上方日志。", "Failed, see the log above."));
                    }
                });
            });
            worker.IsBackground = true;
            worker.Start();
        }

        private void SetBusy(bool busy)
        {
            _installButton.Enabled = !busy;
            _uninstallButton.Enabled = !busy;
            Cursor = busy ? Cursors.WaitCursor : Cursors.Default;
        }

        private void InstallClick(object sender, EventArgs e)
        {
            RunPatch("install");
        }

        private void UninstallClick(object sender, EventArgs e)
        {
            if (MessageBox.Show(this,
                    Program.T("将还原为原版 MarkText，工具栏会被移除。继续？", "This restores the original MarkText. Continue?"),
                    Text, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK)
            {
                return;
            }
            RunPatch("uninstall");
        }

        private void AssocChanged(object sender, EventArgs e)
        {
            if (_suppressAssoc) return;
            if (_appDir == null) return;
            try
            {
                if (_assocBox.Checked)
                {
                    Association.Set(Path.Combine(_appDir, "marktext.exe"));
                    AppendLog(Program.T("已关联 .md 文件", "Associated .md files"));
                }
                else
                {
                    Association.Restore();
                    AppendLog(Program.T("已取消 .md 关联", "Removed .md association"));
                }
            }
            catch (Exception ex)
            {
                AppendLog("ERR " + ex.Message);
            }
        }
    }

    internal static class Locator
    {
        private static readonly string[] UninstallRoots = new string[]
        {
            @"Software\Microsoft\Windows\CurrentVersion\Uninstall",
            @"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
        };

        internal static string Find()
        {
            foreach (RegistryKey root in new RegistryKey[] { Registry.CurrentUser, Registry.LocalMachine })
            {
                foreach (string sub in UninstallRoots)
                {
                    string found = SearchUninstall(root, sub);
                    if (found != null) return found;
                }
            }
            string[] guesses = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\marktext"),
                @"C:\Program Files\marktext",
                @"C:\Program Files (x86)\marktext",
                @"D:\Program Files\marktext",
                @"D:\Program Files (x86)\marktext"
            };
            foreach (string guess in guesses)
            {
                if (File.Exists(Path.Combine(guess, "marktext.exe"))) return guess;
            }
            return null;
        }

        private static string SearchUninstall(RegistryKey root, string sub)
        {
            try
            {
                using (RegistryKey key = root.OpenSubKey(sub))
                {
                    if (key == null) return null;
                    foreach (string name in key.GetSubKeyNames())
                    {
                        using (RegistryKey item = key.OpenSubKey(name))
                        {
                            if (item == null) continue;
                            string display = item.GetValue("DisplayName") as string;
                            if (display == null || display.IndexOf("MarkText", StringComparison.OrdinalIgnoreCase) < 0) continue;
                            string icon = item.GetValue("DisplayIcon") as string;
                            if (!string.IsNullOrEmpty(icon))
                            {
                                int comma = icon.LastIndexOf(',');
                                if (comma > 0) icon = icon.Substring(0, comma);
                                icon = icon.Trim('"');
                                string dir = Path.GetDirectoryName(icon);
                                if (dir != null && File.Exists(Path.Combine(dir, "marktext.exe"))) return dir;
                            }
                        }
                    }
                }
            }
            catch (Exception)
            {
            }
            return null;
        }

        internal static string ReadVersion(string appDir)
        {
            try
            {
                FileVersionInfo info = FileVersionInfo.GetVersionInfo(Path.Combine(appDir, "marktext.exe"));
                if (!string.IsNullOrEmpty(info.FileVersion)) return info.FileVersion.Trim();
            }
            catch (Exception)
            {
            }
            return "?";
        }
    }

    internal static class Association
    {
        private const string ProgId = "MarkText.Document";
        private const string BackupKey = @"Software\MarkTextFormatToolbar";
        private const string ExtKey = @"Software\Classes\.md";
        private const string ProgIdKey = @"Software\Classes\MarkText.Document";

        internal static bool IsAssociated()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(ProgIdKey + @"\shell\open\command"))
                {
                    if (key == null) return false;
                    string value = key.GetValue(null) as string;
                    return value != null && value.IndexOf("marktext.exe", StringComparison.OrdinalIgnoreCase) >= 0;
                }
            }
            catch (Exception)
            {
                return false;
            }
        }

        internal static void Set(string exePath)
        {
            string command = "\"" + exePath + "\" \"%1\"";
            using (RegistryKey ext = Registry.CurrentUser.CreateSubKey(ExtKey))
            {
                if (ext.GetValue(null) == null)
                {
                    ext.SetValue(null, ProgId);
                }
                ext.SetValue("Content Type", "text/markdown");
            }
            using (RegistryKey cmd = Registry.CurrentUser.CreateSubKey(ProgIdKey + @"\shell\open\command"))
            {
                string previous = cmd.GetValue(null) as string;
                if (previous != null && previous.IndexOf(exePath, StringComparison.OrdinalIgnoreCase) < 0)
                {
                    using (RegistryKey backup = Registry.CurrentUser.CreateSubKey(BackupKey))
                    {
                        backup.SetValue("previousCommand", previous);
                    }
                }
                cmd.SetValue(null, command);
            }
            using (RegistryKey icon = Registry.CurrentUser.CreateSubKey(ProgIdKey + @"\DefaultIcon"))
            {
                icon.SetValue(null, "\"" + exePath + "\",0");
            }
        }

        internal static void Restore()
        {
            try
            {
                using (RegistryKey backup = Registry.CurrentUser.OpenSubKey(BackupKey))
                {
                    if (backup != null)
                    {
                        string previous = backup.GetValue("previousCommand") as string;
                        if (!string.IsNullOrEmpty(previous))
                        {
                            using (RegistryKey cmd = Registry.CurrentUser.CreateSubKey(ProgIdKey + @"\shell\open\command"))
                            {
                                cmd.SetValue(null, previous);
                            }
                        }
                        Registry.CurrentUser.DeleteSubKeyTree(BackupKey, false);
                    }
                }
            }
            catch (Exception)
            {
            }
        }
    }
}
