// ==============================================================================
// EMPAQUETADOR DE RECURSOS CIFRADOS (tarea de MSBuild, se ejecuta al compilar en Release)
// ------------------------------------------------------------------------------
// 1. Minifica el JavaScript (sin comentarios ni sangrías) y el CSS del juego.
// 2. Empaqueta todo wwwroot en un único archivo comprimido.
// 3. Lo cifra con AES-256-CBC y lo firma con HMAC-SHA256 (detecta manipulaciones).
// 4. Genera una clase C# con las claves, distintas en cada compilación y
//    guardadas enmascaradas: nunca aparecen en el código fuente del proyecto.
// El ejecutable incrusta el paquete y lo descifra en memoria al arrancar
// (CondorTactico/Core/RecursosEmpaquetados.cs).
// No necesita herramientas externas: lo compila el propio MSBuild (Visual
// Studio o dotnet build) con RoslynCodeTaskFactory.
// ==============================================================================

using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Build.Framework;
using Microsoft.Build.Utilities;

public class EmpaquetarRecursosCifrados : Task
{
    [Required] public string Origen { get; set; }
    [Required] public string Paquete { get; set; }
    [Required] public string ClaseClave { get; set; }
    /// <summary>Carpeta opcional donde volcar los archivos minificados (para revisarlos).</summary>
    public string Volcado { get; set; }

    public override bool Execute()
    {
        try
        {
            string raiz = Path.GetFullPath(Origen).TrimEnd('\\', '/');
            var archivos = new List<string>(Directory.GetFiles(raiz, "*", SearchOption.AllDirectories));
            archivos.Sort(StringComparer.Ordinal);

            long bytesOriginales = 0, bytesMinificados = 0;
            var plano = new MemoryStream();
            using (var w = new BinaryWriter(plano, Encoding.UTF8, true))
            {
                w.Write(Encoding.ASCII.GetBytes("CTPK"));
                w.Write(archivos.Count);
                foreach (string ruta in archivos)
                {
                    string relativa = ruta.Substring(raiz.Length + 1).Replace('\\', '/');
                    byte[] datos = File.ReadAllBytes(ruta);
                    bytesOriginales += datos.Length;
                    datos = Minificar(relativa, datos);
                    bytesMinificados += datos.Length;

                    if (!string.IsNullOrEmpty(Volcado) && EsTexto(relativa))
                    {
                        string destino = Path.Combine(Volcado, relativa.Replace('/', Path.DirectorySeparatorChar));
                        Directory.CreateDirectory(Path.GetDirectoryName(destino));
                        File.WriteAllBytes(destino, datos);
                    }

                    byte[] nombre = Encoding.UTF8.GetBytes(relativa);
                    w.Write(nombre.Length);
                    w.Write(nombre);
                    w.Write(datos.Length);
                    w.Write(datos);
                }
            }

            byte[] comprimido;
            using (var ms = new MemoryStream())
            {
                using (var gz = new GZipStream(ms, CompressionLevel.Optimal, true))
                {
                    plano.Position = 0;
                    plano.CopyTo(gz);
                }
                comprimido = ms.ToArray();
            }

            byte[] claveCifrado = Aleatorio(32), claveFirma = Aleatorio(32), iv = Aleatorio(16);
            byte[] cifrado;
            using (var aes = Aes.Create())
            {
                aes.KeySize = 256;
                aes.Mode = CipherMode.CBC;
                aes.Padding = PaddingMode.PKCS7;
                aes.Key = claveCifrado;
                aes.IV = iv;
                using (var enc = aes.CreateEncryptor())
                    cifrado = enc.TransformFinalBlock(comprimido, 0, comprimido.Length);
            }

            byte[] firma;
            using (var hmac = new HMACSHA256(claveFirma))
            {
                byte[] firmado = new byte[iv.Length + cifrado.Length];
                Buffer.BlockCopy(iv, 0, firmado, 0, iv.Length);
                Buffer.BlockCopy(cifrado, 0, firmado, iv.Length, cifrado.Length);
                firma = hmac.ComputeHash(firmado);
            }

            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(Paquete)));
            using (var f = new FileStream(Paquete, FileMode.Create, FileAccess.Write))
            {
                f.Write(Encoding.ASCII.GetBytes("CTP1"), 0, 4);
                f.Write(iv, 0, iv.Length);
                f.Write(firma, 0, firma.Length);
                f.Write(cifrado, 0, cifrado.Length);
            }

            File.WriteAllText(ClaseClave, GenerarClaseClave(claveCifrado, claveFirma), Encoding.UTF8);
            Log.LogMessage(MessageImportance.High,
                "Recursos cifrados: {0} archivos, {1:0.0} MB -> {2:0.0} MB minificados -> {3:0.0} MB en el paquete",
                archivos.Count, bytesOriginales / 1048576.0, bytesMinificados / 1048576.0, (cifrado.Length + 52) / 1048576.0);
            return true;
        }
        catch (Exception ex)
        {
            Log.LogErrorFromException(ex, true);
            return false;
        }
    }

    private static byte[] Aleatorio(int n)
    {
        byte[] b = new byte[n];
        using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(b);
        return b;
    }

    // Las claves se guardan mezcladas con una máscara y troceadas: no aparecen como un bloque legible
    private static string GenerarClaseClave(byte[] claveCifrado, byte[] claveFirma)
    {
        byte[] mascara = Aleatorio(64);
        var sb = new StringBuilder();
        sb.AppendLine("// <auto-generated> Generado al compilar por EmpaquetarRecursosCifrados. No editar. </auto-generated>");
        sb.AppendLine("namespace CondorTactico");
        sb.AppendLine("{");
        sb.AppendLine("    internal static class ClaveRecursos");
        sb.AppendLine("    {");
        sb.AppendLine("        private static readonly byte[] _m = { " + Lista(mascara) + " };");
        sb.AppendLine("        private static readonly byte[] _a = { " + Lista(Xor(claveCifrado, mascara, 0)) + " };");
        sb.AppendLine("        private static readonly byte[] _b = { " + Lista(Xor(claveFirma, mascara, 32)) + " };");
        sb.AppendLine("        internal static byte[] Cifrado() { var r = new byte[32]; for (int i = 0; i < 32; i++) r[i] = (byte)(_a[i] ^ _m[i]); return r; }");
        sb.AppendLine("        internal static byte[] Firma() { var r = new byte[32]; for (int i = 0; i < 32; i++) r[i] = (byte)(_b[i] ^ _m[i + 32]); return r; }");
        sb.AppendLine("    }");
        sb.AppendLine("}");
        return sb.ToString();
    }

    private static byte[] Xor(byte[] datos, byte[] mascara, int desde)
    {
        byte[] r = new byte[datos.Length];
        for (int i = 0; i < datos.Length; i++) r[i] = (byte)(datos[i] ^ mascara[desde + i]);
        return r;
    }

    private static string Lista(byte[] b)
    {
        var sb = new StringBuilder();
        for (int i = 0; i < b.Length; i++) { if (i > 0) sb.Append(", "); sb.Append(b[i]); }
        return sb.ToString();
    }

    private static bool EsTexto(string ruta)
    {
        string ext = Path.GetExtension(ruta).ToLowerInvariant();
        return ext == ".js" || ext == ".css" || ext == ".html";
    }

    private static byte[] Minificar(string ruta, byte[] datos)
    {
        string ext = Path.GetExtension(ruta).ToLowerInvariant();
        // Las bibliotecas de terceros (lib/) ya vienen minificadas
        if (ruta.StartsWith("lib/", StringComparison.Ordinal) || ruta.EndsWith(".min.js", StringComparison.Ordinal)) return datos;
        if (ext != ".js" && ext != ".css" && ext != ".html") return datos;
        string texto = new UTF8Encoding(false).GetString(datos);
        if (texto.Length > 0 && texto[0] == '\uFEFF') texto = texto.Substring(1);
        string resultado = ext == ".js" ? MinificadorJs.Minificar(texto)
                         : ext == ".css" ? MinificarCss(texto)
                         : QuitarComentariosHtml(texto);
        return new UTF8Encoding(false).GetBytes(resultado);
    }

    // CSS: sin comentarios y con los espacios mínimos (respeta cadenas y calc())
    private static string MinificarCss(string s)
    {
        var sb = new StringBuilder(s.Length);
        bool espacio = false;
        for (int i = 0; i < s.Length; i++)
        {
            char c = s[i];
            if (c == '/' && i + 1 < s.Length && s[i + 1] == '*')
            {
                int fin = s.IndexOf("*/", i + 2, StringComparison.Ordinal);
                i = fin < 0 ? s.Length : fin + 1;
                espacio = true;
                continue;
            }
            if (c == '"' || c == '\'')
            {
                if (espacio && sb.Length > 0 && !EsSeparadorCss(sb[sb.Length - 1])) sb.Append(' ');
                espacio = false;
                int j = i + 1;
                while (j < s.Length && s[j] != c) { if (s[j] == '\\') j++; j++; }
                sb.Append(s, i, Math.Min(j, s.Length - 1) - i + 1);
                i = j;
                continue;
            }
            if (char.IsWhiteSpace(c)) { espacio = true; continue; }
            if (espacio && sb.Length > 0 && !EsSeparadorCss(sb[sb.Length - 1]) && !EsSeparadorCss(c)) sb.Append(' ');
            espacio = false;
            sb.Append(c);
        }
        return sb.ToString();
    }

    private static bool EsSeparadorCss(char c) => c == '{' || c == '}' || c == ';' || c == ',';

    // HTML: solo se retiran los comentarios (los scripts en línea se dejan intactos)
    private static string QuitarComentariosHtml(string s)
    {
        var sb = new StringBuilder(s.Length);
        int i = 0;
        while (i < s.Length)
        {
            int ini = s.IndexOf("<!--", i, StringComparison.Ordinal);
            int script = s.IndexOf("<script", i, StringComparison.OrdinalIgnoreCase);
            if (ini < 0) { sb.Append(s, i, s.Length - i); break; }
            if (script >= 0 && script < ini)
            {
                int finScript = s.IndexOf("</script>", script, StringComparison.OrdinalIgnoreCase);
                int hasta = finScript < 0 ? s.Length : finScript + 9;
                sb.Append(s, i, hasta - i);
                i = hasta;
                continue;
            }
            sb.Append(s, i, ini - i);
            int fin = s.IndexOf("-->", ini + 4, StringComparison.Ordinal);
            i = fin < 0 ? s.Length : fin + 3;
        }
        return sb.ToString();
    }
}

/// <summary>
/// Minificador de JavaScript conservador: elimina comentarios y sangrías y reduce los espacios
/// al mínimo, pero conserva un salto de línea allí donde el original tenía uno, de modo que la
/// inserción automática de punto y coma (ASI) se comporta exactamente igual que en el original.
/// Entiende cadenas, plantillas con ${...} anidadas y literales de expresión regular.
/// </summary>
public static class MinificadorJs
{
    private static readonly HashSet<string> PalabrasAntesDeRegex = new HashSet<string>(StringComparer.Ordinal)
    {
        "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"
    };

    private enum Tipo { Ninguno, Palabra, Numero, Valor, Cierre, Puntuacion }

    public static string Minificar(string s)
    {
        var sb = new StringBuilder(s.Length);
        var pilaPlantillas = new Stack<int>();
        int llaves = 0;
        bool espacio = false, salto = false;
        Tipo ultimo = Tipo.Ninguno;
        string ultimaPalabra = "";
        int i = 0, n = s.Length;

        void Separador(char siguiente)
        {
            if (sb.Length == 0) { espacio = salto = false; return; }
            char previo = sb[sb.Length - 1];
            if (salto) sb.Append('\n');
            else if (espacio && ((EsIdent(previo) && EsIdent(siguiente)) || (previo == '+' && siguiente == '+') || (previo == '-' && siguiente == '-')
                                 || (previo == '/' && siguiente == '/') || (char.IsDigit(previo) && siguiente == '.')))
                sb.Append(' ');
            espacio = salto = false;
        }

        // Lee el texto de una plantilla desde la posición actual hasta "`" (fin) o "${" (expresión)
        void LeerPlantilla()
        {
            while (i < n)
            {
                char c = s[i];
                if (c == '\\') { sb.Append(c); if (i + 1 < n) sb.Append(s[i + 1]); i += 2; continue; }
                if (c == '`') { sb.Append(c); i++; ultimo = Tipo.Valor; return; }
                if (c == '$' && i + 1 < n && s[i + 1] == '{')
                {
                    sb.Append("${");
                    i += 2;
                    llaves++;
                    pilaPlantillas.Push(llaves);
                    ultimo = Tipo.Puntuacion;
                    return;
                }
                sb.Append(c);
                i++;
            }
        }

        while (i < n)
        {
            char c = s[i];

            if (c == '\n' || c == '\r' || c == '\u2028' || c == '\u2029') { salto = true; i++; continue; }
            if (c == ' ' || c == '\t' || c == '\v' || c == '\f' || c == '\u00A0' || c == '\uFEFF') { espacio = true; i++; continue; }

            if (c == '/' && i + 1 < n && s[i + 1] == '/')
            {
                while (i < n && s[i] != '\n' && s[i] != '\r') i++;
                continue;
            }
            if (c == '/' && i + 1 < n && s[i + 1] == '*')
            {
                int fin = s.IndexOf("*/", i + 2, StringComparison.Ordinal);
                if (fin < 0) fin = n - 2;
                string comentario = s.Substring(i, fin + 2 - i);
                if (comentario.IndexOf('\n') >= 0 || comentario.IndexOf('\r') >= 0) salto = true; else espacio = true;
                i = fin + 2;
                continue;
            }

            if (c == '"' || c == '\'')
            {
                Separador(c);
                int j = i + 1;
                while (j < n && s[j] != c) { if (s[j] == '\\') j++; j++; }
                sb.Append(s, i, Math.Min(j, n - 1) - i + 1);
                i = j + 1;
                ultimo = Tipo.Valor;
                continue;
            }

            if (c == '`')
            {
                Separador(c);
                sb.Append(c);
                i++;
                LeerPlantilla();
                continue;
            }

            if (c == '/')
            {
                bool esRegex = ultimo == Tipo.Ninguno || ultimo == Tipo.Puntuacion
                               || (ultimo == Tipo.Palabra && PalabrasAntesDeRegex.Contains(ultimaPalabra));
                if (esRegex)
                {
                    Separador(c);
                    int j = i + 1;
                    bool enClase = false;
                    while (j < n)
                    {
                        char r = s[j];
                        if (r == '\\') { j += 2; continue; }
                        if (r == '[') enClase = true;
                        else if (r == ']') enClase = false;
                        else if (r == '/' && !enClase) break;
                        else if (r == '\n') break;
                        j++;
                    }
                    j++;
                    while (j < n && EsIdent(s[j])) j++;
                    sb.Append(s, i, Math.Min(j, n) - i);
                    i = j;
                    ultimo = Tipo.Valor;
                    continue;
                }
            }

            if (EsIdent(c))
            {
                Separador(c);
                int j = i;
                while (j < n && EsIdent(s[j])) j++;
                string palabra = s.Substring(i, j - i);
                sb.Append(palabra);
                i = j;
                ultimo = char.IsDigit(palabra[0]) ? Tipo.Numero : Tipo.Palabra;
                ultimaPalabra = palabra;
                continue;
            }

            // Puntuación y operadores
            Separador(c);
            if (c == '{') { llaves++; }
            else if (c == '}')
            {
                if (pilaPlantillas.Count > 0 && pilaPlantillas.Peek() == llaves)
                {
                    // Fin de una expresión ${...}: se continúa leyendo la plantilla
                    pilaPlantillas.Pop();
                    llaves--;
                    sb.Append('}');
                    i++;
                    LeerPlantilla();
                    continue;
                }
                llaves--;
            }
            sb.Append(c);
            i++;
            ultimo = (c == ')' || c == ']') ? Tipo.Cierre : Tipo.Puntuacion;
        }
        return sb.ToString();
    }

    private static bool EsIdent(char c) => char.IsLetterOrDigit(c) || c == '_' || c == '$' || c > 127 && char.IsLetter(c);
}
