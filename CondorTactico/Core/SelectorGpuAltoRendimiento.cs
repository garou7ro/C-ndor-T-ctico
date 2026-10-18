// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO 3D
// AUTORES:
//   - RONAL ABELIN LARICO CCASO
//   - CLEVER NANDOR MAMANI HUALLPA
//   - JHON YOSSEP HINOJOSA APAZA
//   - JHON ALEX HUARACALLO SUCARI
//   - HECTOR CARLOS TORRES FLORES
// INSTITUCION: UNIVERSIDAD NACIONAL DE JULIACA (UNAJ)
// VERSION: 5.1.0
// ==============================================================================

using System;
using System.Runtime.InteropServices;

namespace CondorTactico
{
    /// <summary>
    /// Detecta la GPU de mayor rendimiento (la dedicada en portátiles híbridos NVIDIA/AMD + Intel)
    /// mediante DXGI, para indicarle a WebView2 qué adaptador debe usar en WebGL.
    /// Sin esta selección, Chromium suele quedarse con la GPU integrada.
    /// </summary>
    public static class SelectorGpuAltoRendimiento
    {
        public readonly struct AdaptadorGpu
        {
            public AdaptadorGpu(string nombre, ulong memoriaDedicada, uint luidBajo, int luidAlto)
            {
                Nombre = nombre;
                MemoriaDedicada = memoriaDedicada;
                LuidBajo = luidBajo;
                LuidAlto = luidAlto;
            }

            public string Nombre { get; }
            public ulong MemoriaDedicada { get; }
            public uint LuidBajo { get; }
            public int LuidAlto { get; }

            /// <summary>LUID en el formato hexadecimal que acepta Chromium en --use-adapter-luid.</summary>
            public string LuidHex => $"0x{((ulong)(uint)LuidAlto << 32) | LuidBajo:x}";
        }

        /// <summary>
        /// Devuelve el adaptador físico con más memoria de vídeo dedicada, o null si solo hay uno
        /// (en equipos con una sola GPU no hace falta forzar nada).
        /// </summary>
        public static AdaptadorGpu? DetectarGpuDedicada(out int totalAdaptadores)
        {
            totalAdaptadores = 0;
            AdaptadorGpu? mejor = null;
            try
            {
                Guid iidFabrica = typeof(IDXGIFactory1).GUID;
                if (CreateDXGIFactory1(ref iidFabrica, out IDXGIFactory1 fabrica) != 0) return null;
                try
                {
                    for (uint i = 0; fabrica.EnumAdapters1(i, out IDXGIAdapter1 adaptador) == 0; i++)
                    {
                        try
                        {
                            if (adaptador.GetDesc1(out DXGI_ADAPTER_DESC1 desc) != 0) continue;
                            const uint DXGI_ADAPTER_FLAG_SOFTWARE = 2;
                            if ((desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) != 0) continue;
                            totalAdaptadores++;
                            var actual = new AdaptadorGpu(desc.Description, (ulong)desc.DedicatedVideoMemory, desc.AdapterLuid.LowPart, desc.AdapterLuid.HighPart);
                            if (mejor == null || actual.MemoriaDedicada > mejor.Value.MemoriaDedicada) mejor = actual;
                        }
                        finally
                        {
                            Marshal.ReleaseComObject(adaptador);
                        }
                    }
                }
                finally
                {
                    Marshal.ReleaseComObject(fabrica);
                }
            }
            catch
            {
                return null;
            }
            return totalAdaptadores > 1 ? mejor : null;
        }

        /// <summary>
        /// Despierta la GPU dedicada (en portátiles Optimus/Enduro está apagada hasta su primer uso) creando
        /// un dispositivo Direct3D 11 sobre ella en segundo plano, mientras WebView2 todavía se inicializa.
        /// Se mantiene unos segundos para que siga encendida cuando WebGL cree su contexto.
        /// </summary>
        public static void PrecalentarGpuEnSegundoPlano(AdaptadorGpu gpu, int mantenerMs = 6000)
        {
            var hilo = new System.Threading.Thread(() =>
            {
                IntPtr dispositivo = IntPtr.Zero, contexto = IntPtr.Zero;
                try
                {
                    Guid iidFabrica = typeof(IDXGIFactory1).GUID;
                    if (CreateDXGIFactory1(ref iidFabrica, out IDXGIFactory1 fabrica) != 0) return;
                    try
                    {
                        for (uint i = 0; fabrica.EnumAdapters1(i, out IDXGIAdapter1 adaptador) == 0; i++)
                        {
                            try
                            {
                                if (adaptador.GetDesc1(out DXGI_ADAPTER_DESC1 desc) != 0) continue;
                                if (desc.AdapterLuid.LowPart != gpu.LuidBajo || desc.AdapterLuid.HighPart != gpu.LuidAlto) continue;
                                IntPtr pAdaptador = Marshal.GetComInterfaceForObject(adaptador, typeof(IDXGIAdapter1));
                                try
                                {
                                    const int D3D_DRIVER_TYPE_UNKNOWN = 0;
                                    const uint D3D11_SDK_VERSION = 7;
                                    D3D11CreateDevice(pAdaptador, D3D_DRIVER_TYPE_UNKNOWN, IntPtr.Zero, 0, IntPtr.Zero, 0,
                                        D3D11_SDK_VERSION, out dispositivo, out _, out contexto);
                                }
                                finally
                                {
                                    Marshal.Release(pAdaptador);
                                }
                                break;
                            }
                            finally
                            {
                                Marshal.ReleaseComObject(adaptador);
                            }
                        }
                    }
                    finally
                    {
                        Marshal.ReleaseComObject(fabrica);
                    }
                    if (dispositivo != IntPtr.Zero) System.Threading.Thread.Sleep(mantenerMs);
                }
                catch
                {
                    // El precalentamiento es opcional: si falla, WebGL despierta la GPU por su cuenta
                }
                finally
                {
                    if (contexto != IntPtr.Zero) Marshal.Release(contexto);
                    if (dispositivo != IntPtr.Zero) Marshal.Release(dispositivo);
                }
            })
            {
                IsBackground = true,
                Name = "PrecalentamientoGPU"
            };
            hilo.Start();
        }

        [DllImport("d3d11.dll")]
        private static extern int D3D11CreateDevice(IntPtr pAdapter, int driverType, IntPtr software, uint flags,
            IntPtr pFeatureLevels, uint featureLevels, uint sdkVersion, out IntPtr ppDevice, out int pFeatureLevel, out IntPtr ppImmediateContext);

        // --------------------------------------------------------------------------
        // Interop DXGI mínimo (orden de la tabla virtual tal como en dxgi.h)
        // --------------------------------------------------------------------------
        [DllImport("dxgi.dll")]
        private static extern int CreateDXGIFactory1(ref Guid riid, out IDXGIFactory1 fabrica);

        [StructLayout(LayoutKind.Sequential)]
        private struct LUID
        {
            public uint LowPart;
            public int HighPart;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct DXGI_ADAPTER_DESC1
        {
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
            public string Description;
            public uint VendorId;
            public uint DeviceId;
            public uint SubSysId;
            public uint Revision;
            public UIntPtr DedicatedVideoMemory;
            public UIntPtr DedicatedSystemMemory;
            public UIntPtr SharedSystemMemory;
            public LUID AdapterLuid;
            public uint Flags;
        }

        [ComImport, Guid("770aae78-f26f-4dba-a829-253c83d1b387"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IDXGIFactory1
        {
            // IDXGIObject
            void SetPrivateData();
            void SetPrivateDataInterface();
            void GetPrivateData();
            void GetParent();
            // IDXGIFactory
            void EnumAdapters();
            void MakeWindowAssociation();
            void GetWindowAssociation();
            void CreateSwapChain();
            void CreateSoftwareAdapter();
            // IDXGIFactory1
            [PreserveSig] int EnumAdapters1(uint indice, out IDXGIAdapter1 adaptador);
            [PreserveSig] bool IsCurrent();
        }

        [ComImport, Guid("29038f61-3839-4626-91fd-086879011a05"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IDXGIAdapter1
        {
            // IDXGIObject
            void SetPrivateData();
            void SetPrivateDataInterface();
            void GetPrivateData();
            void GetParent();
            // IDXGIAdapter
            void EnumOutputs();
            void GetDesc();
            void CheckInterfaceSupport();
            // IDXGIAdapter1
            [PreserveSig] int GetDesc1(out DXGI_ADAPTER_DESC1 desc);
        }
    }
}
