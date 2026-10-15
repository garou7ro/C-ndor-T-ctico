// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO (SIMULADOR DE COMBATE AÉREO 2D)
// AUTOR: garou7ro
// VERSION: 3.1.0
// ==============================================================================

using System.Windows.Forms;

namespace CondorTactico
{
    /// <summary>
    /// Panel de lienzo táctico con DoubleBuffering nativo activado para renderizado GDI+ a 60 FPS sin parpadeo (flickering).
    /// </summary>
    public sealed class LienzoTactico : PictureBox
    {
        public LienzoTactico()
        {
            this.DoubleBuffered = true;
            this.SetStyle(
                ControlStyles.OptimizedDoubleBuffer |
                ControlStyles.AllPaintingInWmPaint |
                ControlStyles.UserPaint |
                ControlStyles.Selectable,
                true);
            this.TabStop = true;
            this.UpdateStyles();
        }

        protected override bool IsInputKey(Keys keyData)
        {
            switch (keyData & Keys.KeyCode)
            {
                case Keys.Left:
                case Keys.Right:
                case Keys.Up:
                case Keys.Down:
                case Keys.W:
                case Keys.A:
                case Keys.S:
                case Keys.D:
                case Keys.Space:
                case Keys.Enter:
                case Keys.Tab:
                    return true;
                default:
                    return base.IsInputKey(keyData);
            }
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            this.Focus();
        }
    }
}


