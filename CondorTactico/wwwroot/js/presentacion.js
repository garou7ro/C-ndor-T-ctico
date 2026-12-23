// Navegación del centro de operaciones. El foco conserva la selección al volver.
(() => {
    'use strict';
    const menu = document.getElementById('capa-menu-principal');
    const elementos = [...menu.querySelectorAll('[data-menu-item]')];
    const contexto = document.getElementById('menu-contexto');
    let seleccionado = elementos[0];
    function seleccionar(boton) {
        if (!elementos.includes(boton)) return;
        if (boton !== seleccionado && window.Motor3D) window.Motor3D.sonarEfecto('navegar');
        elementos.forEach(b => b.classList.toggle('seleccionada', b === boton));
        seleccionado = boton;
        contexto.textContent = boton.dataset.menuDescripcion;
    }
    elementos.forEach(b => {
        b.addEventListener('pointermove', () => { if(seleccionado!==b) seleccionar(b); });
        b.addEventListener('focus', () => seleccionar(b));
    });
    document.addEventListener('keydown', e => {
        if (menu.classList.contains('oculta') || !document.getElementById('contenedor-modal').classList.contains('oculta') || !document.getElementById('galeria-flota').classList.contains('oculta') || !document.getElementById('pantalla-carga').classList.contains('oculta')) return;
        if (e.target.closest('input,textarea,select,summary,.menu-mas-panel,.cabecera-acciones,.menu-secundario')) return;
        if (['ArrowUp','ArrowDown','Home','End'].includes(e.code)) {
            e.preventDefault();
            const i = elementos.indexOf(seleccionado);
            const siguiente = e.code === 'Home' ? 0 : e.code === 'End' ? elementos.length - 1 : (i + (e.code === 'ArrowUp' ? -1 : 1) + elementos.length) % elementos.length;
            elementos[siguiente].focus();
        } else if (e.code === 'Enter' && !e.target.closest('button,a,summary')) {
            e.preventDefault(); seleccionado.click();
        }
    });
})();
