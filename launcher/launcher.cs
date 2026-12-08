using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Threading;

class LocalFPLauncher
{
    static bool IsPortOpen(string host, int port)
    {
        try
        {
            using (var client = new TcpClient())
            {
                var result = client.BeginConnect(host, port, null, null);
                bool ok = result.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(250));
                if (!ok) return false;
                client.EndConnect(result);
                return true;
            }
        }
        catch
        {
            return false;
        }
    }

    [STAThread]
    static void Main()
    {
        string baseDir = AppDomain.CurrentDomain.BaseDirectory;
        string serverJs = Path.Combine(baseDir, "server.mjs");

        if (!File.Exists(serverJs))
        {
            return;
        }

        if (!IsPortOpen("127.0.0.1", 18888))
        {
            var psi = new ProcessStartInfo
            {
                FileName = "node.exe",
                Arguments = "\"" + serverJs + "\"",
                WorkingDirectory = baseDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };
            try
            {
                Process.Start(psi);
            }
            catch
            {
                return;
            }

            for (int i = 0; i < 30; i++)
            {
                if (IsPortOpen("127.0.0.1", 18888)) break;
                Thread.Sleep(200);
            }
        }

        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = "http://127.0.0.1:18888",
                UseShellExecute = true
            });
        }
        catch { }
    }
}
