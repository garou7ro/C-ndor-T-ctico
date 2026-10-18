using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace CondorTactico
{
    /// <summary>
    /// Recursos del juego (HTML, JS, CSS, modelos, texturas y fuentes) incrustados en el ejecutable,
    /// cifrados con AES-256 y firmados con HMAC-SHA256 al compilar en Release
    /// (tools/Empaquetador/EmpaquetarRecursosCifrados.cs). Se descifran en memoria al arrancar,
    /// en paralelo con la creación de WebView2, y nunca se escriben en disco.
    /// En Debug no existen: el juego lee la carpeta wwwroot como siempre.
    /// </summary>
    internal static class RecursosEmpaquetados
    {
        private const string NombreRecurso = "CondorTactico.recursos.pak";
        private static Task<Dictionary<string, byte[]>?>? _carga;

#if RECURSOS_CIFRADOS
        public static bool Disponibles => true;
#else
        public static bool Disponibles => false;
#endif

        /// <summary>Empieza a descifrar en segundo plano (se llama al iniciar el proceso).</summary>
        public static void IniciarCarga()
        {
            if (Disponibles) _carga ??= Task.Run(Cargar);
        }

        public static Task<Dictionary<string, byte[]>?> ObtenerAsync()
        {
            IniciarCarga();
            return _carga ?? Task.FromResult<Dictionary<string, byte[]>?>(null);
        }

        private static Dictionary<string, byte[]>? Cargar()
        {
#if RECURSOS_CIFRADOS
            using Stream? recurso = Assembly.GetExecutingAssembly().GetManifestResourceStream(NombreRecurso);
            if (recurso == null) return null;
            byte[] paquete = new byte[recurso.Length];
            recurso.ReadExactly(paquete);

            if (paquete.Length < 4 + 16 + 32 || Encoding.ASCII.GetString(paquete, 0, 4) != "CTP1")
                throw new InvalidDataException("Paquete de recursos no válido.");
            ReadOnlySpan<byte> iv = paquete.AsSpan(4, 16);
            ReadOnlySpan<byte> firma = paquete.AsSpan(20, 32);
            ReadOnlySpan<byte> cifrado = paquete.AsSpan(52);

            // Integridad: si alguien modificó el ejecutable, la firma no coincide y no se carga nada
            byte[] firmado = new byte[16 + cifrado.Length];
            iv.CopyTo(firmado);
            cifrado.CopyTo(firmado.AsSpan(16));
            byte[] claveFirma = ClaveRecursos.Firma();
            byte[] calculada = HMACSHA256.HashData(claveFirma, firmado);
            CryptographicOperations.ZeroMemory(claveFirma);
            if (!CryptographicOperations.FixedTimeEquals(calculada, firma))
                throw new CryptographicException("Los recursos del juego están dañados o fueron modificados.");

            byte[] claveCifrado = ClaveRecursos.Cifrado();
            byte[] comprimido;
            using (var aes = Aes.Create())
            {
                aes.Key = claveCifrado;
                comprimido = aes.DecryptCbc(cifrado, iv, PaddingMode.PKCS7);
            }
            CryptographicOperations.ZeroMemory(claveCifrado);

            using var entrada = new GZipStream(new MemoryStream(comprimido), CompressionMode.Decompress);
            using var lector = new BinaryReader(entrada, Encoding.UTF8);
            if (Encoding.ASCII.GetString(lector.ReadBytes(4)) != "CTPK") throw new InvalidDataException("Formato de recursos desconocido.");
            int total = lector.ReadInt32();
            var archivos = new Dictionary<string, byte[]>(total, StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i < total; i++)
            {
                string ruta = Encoding.UTF8.GetString(lector.ReadBytes(lector.ReadInt32()));
                archivos[ruta] = lector.ReadBytes(lector.ReadInt32());
            }
            return archivos;
#else
            return null;
#endif
        }

        public static string TipoMime(string ruta)
        {
            switch (Path.GetExtension(ruta).ToLowerInvariant())
            {
                case ".html": return "text/html; charset=utf-8";
                case ".js": return "text/javascript; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".json": return "application/json";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".webp": return "image/webp";
                case ".svg": return "image/svg+xml";
                case ".glb": return "model/gltf-binary";
                case ".gltf": return "model/gltf+json";
                case ".woff2": return "font/woff2";
                case ".woff": return "font/woff";
                case ".mp3": return "audio/mpeg";
                case ".ogg": return "audio/ogg";
                case ".wav": return "audio/wav";
                default: return "application/octet-stream";
            }
        }
    }
}
