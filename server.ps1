# 高併發零依賴 .NET C# 本地靜態 HTTP 伺服器（免管理員權限、毫秒級併發載入 700+ WebP/PNG 精靈）
param(
  [int]$Port = 8088
)

$RootDir = [System.IO.Path]::GetFullPath($PSScriptRoot)

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading.Tasks;

public class GameStaticServer {
    private static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" },
        { ".css",  "text/css; charset=utf-8" },
        { ".js",   "text/javascript; charset=utf-8" },
        { ".json", "application/json; charset=utf-8" },
        { ".webp", "image/webp" },
        { ".png",  "image/png" },
        { ".jpg",  "image/jpeg" },
        { ".svg",  "image/svg+xml" }
    };

    public static void Run(int port, string rootDir) {
        var listener = new TcpListener(IPAddress.Loopback, port);
        listener.Start(128);
        Console.WriteLine("GameStaticServer listening on http://localhost:" + port + " (root: " + rootDir + ")");
        Console.Out.Flush();
        while (true) {
            var client = listener.AcceptTcpClient();
            Task.Run(() => HandleClient(client, rootDir));
        }
    }

    private static void HandleClient(TcpClient client, string rootDir) {
        try {
            using (client)
            using (var stream = client.GetStream()) {
                stream.ReadTimeout = 4000;
                stream.WriteTimeout = 5000;
                using (var reader = new StreamReader(stream, Encoding.ASCII, false, 1024, true)) {
                    var reqLine = reader.ReadLine();
                    if (string.IsNullOrEmpty(reqLine)) return;
                    while (!string.IsNullOrEmpty(reader.ReadLine())) { }

                    var parts = reqLine.Split(' ');
                    var rawUrl = parts.Length >= 2 ? parts[1] : "/";
                    var qIdx = rawUrl.IndexOf('?');
                    if (qIdx >= 0) rawUrl = rawUrl.Substring(0, qIdx);
                    var cleanUrl = Uri.UnescapeDataString(rawUrl);
                    if (cleanUrl == "/") cleanUrl = "/index.html";

                    var relWin = cleanUrl.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                    var fullPath = Path.GetFullPath(Path.Combine(rootDir, relWin));

                    if (!fullPath.StartsWith(rootDir, StringComparison.OrdinalIgnoreCase)) {
                        WriteResponse(stream, "403 Forbidden", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Forbidden"));
                        return;
                    }
                    if (!File.Exists(fullPath)) {
                        WriteResponse(stream, "404 Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Not Found: " + cleanUrl));
                        return;
                    }

                    var ext = Path.GetExtension(fullPath);
                    string mime;
                    if (!Mime.TryGetValue(ext, out mime)) mime = "application/octet-stream";
                    var body = File.ReadAllBytes(fullPath);
                    WriteResponse(stream, "200 OK", mime, body);
                }
            }
        } catch {
        }
    }

    private static void WriteResponse(NetworkStream stream, string status, string mime, byte[] body) {
        var hdr = "HTTP/1.1 " + status + "\r\nContent-Type: " + mime + "\r\nContent-Length: " + body.Length + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
        var hdrBytes = Encoding.ASCII.GetBytes(hdr);
        stream.Write(hdrBytes, 0, hdrBytes.Length);
        stream.Write(body, 0, body.Length);
        stream.Flush();
    }
}
"@

[GameStaticServer]::Run($Port, $RootDir)
